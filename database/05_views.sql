-- =====================================================================
-- File 05: VIEWS
--
-- A VIEW is a saved SELECT that behaves like a read-only table. The app
-- queries views instead of repeating long JOINs everywhere.
--
-- Concepts shown here:
--   * INNER JOIN vs LEFT JOIN (keep rows even when the match is missing)
--   * Aggregates with GROUP BY, COUNT(DISTINCT ...)
--   * Derived attributes computed with functions (3NF-friendly)
--   * Scalar subqueries and CASE expressions
-- =====================================================================

-- ---------------------------------------------------------------------
-- v_body_overview: one row per body with a short summary line and the
-- number of observations. Powers the Catalogue screen.
-- LEFT JOINs to all four subtypes: only one of them will match per body.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_body_overview AS
SELECT
    b.body_id,
    b.name,
    b.body_type,
    b.is_active,
    b.created_at,
    CASE b.body_type
        WHEN 'star'       THEN COALESCE(s.spectral_type, 'unknown') || ' star, '
                               || COALESCE(round(s.distance_pc, 2)::TEXT, '?') || ' pc'
        WHEN 'exoplanet'  THEN 'orbits ' || hb.name
                               || COALESCE(', found ' || e.discovery_year, '')
        WHEN 'black_hole' THEN fn_bh_class(bh.mass_solar) || ', '
                               || to_char(bh.mass_solar, 'FM9.99EEEE') || ' solar masses'
        WHEN 'galaxy'     THEN replace(g.morphology, '_', ' ')
                               || COALESCE(', ' || round(g.distance_mpc, 2) || ' Mpc', '')
    END AS summary,
    COALESCE(gb.name, gb2.name) AS galaxy_name,
    (SELECT COUNT(*) FROM observation o WHERE o.body_id = b.body_id) AS observation_count
FROM celestial_body b
LEFT JOIN star       s   ON s.body_id  = b.body_id
LEFT JOIN exoplanet  e   ON e.body_id  = b.body_id
LEFT JOIN celestial_body hb ON hb.body_id = e.host_star_id
LEFT JOIN black_hole bh  ON bh.body_id = b.body_id
LEFT JOIN galaxy     g   ON g.body_id  = b.body_id
LEFT JOIN celestial_body gb  ON gb.body_id  = s.galaxy_id
LEFT JOIN celestial_body gb2 ON gb2.body_id = bh.galaxy_id;

-- ---------------------------------------------------------------------
-- v_star_details: stars with their galaxy and how many planets they host.
-- GROUP BY + COUNT over a LEFT JOIN gives 0 for stars with no planets.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_star_details AS
SELECT
    b.body_id, b.name, b.is_active,
    s.galaxy_id, g.name AS galaxy_name,
    s.spectral_type, s.effective_temp, s.stellar_mass, s.stellar_radius, s.distance_pc,
    round(s.distance_pc * 3.26156, 2) AS distance_ly,      -- parsecs -> light years
    COUNT(e.body_id) AS planet_count
FROM star s
JOIN celestial_body b      ON b.body_id = s.body_id
LEFT JOIN celestial_body g ON g.body_id = s.galaxy_id
LEFT JOIN exoplanet e      ON e.host_star_id = s.body_id
GROUP BY b.body_id, b.name, b.is_active, s.galaxy_id, g.name,
         s.spectral_type, s.effective_temp, s.stellar_mass, s.stellar_radius, s.distance_pc;

-- ---------------------------------------------------------------------
-- v_exoplanet_details: planet + host star + discovery facility.
-- INNER JOIN to the host star (every planet has one, Rule 5),
-- LEFT JOIN to the facility (optional, Rule 7).
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_exoplanet_details AS
SELECT
    b.body_id, b.name, b.is_active,
    e.host_star_id, hb.name AS host_star_name, s.spectral_type AS host_spectral_type,
    s.distance_pc,
    e.discovered_by_facility_id, f.name AS facility_name,
    e.discovery_method, e.discovery_year,
    e.orbital_period, e.semi_major_axis, e.eccentricity,
    e.planet_radius, e.planet_mass,
    -- simple size class from radius (Earth radii)
    CASE
        WHEN e.planet_radius IS NULL THEN 'unknown'
        WHEN e.planet_radius < 1.25  THEN 'Earth-sized'
        WHEN e.planet_radius < 2     THEN 'Super-Earth'
        WHEN e.planet_radius < 6     THEN 'Neptune-like'
        ELSE                              'Gas giant'
    END AS size_class
FROM exoplanet e
JOIN celestial_body b      ON b.body_id  = e.body_id
JOIN star s                ON s.body_id  = e.host_star_id
JOIN celestial_body hb     ON hb.body_id = e.host_star_id
LEFT JOIN facility f       ON f.facility_id = e.discovered_by_facility_id;

-- ---------------------------------------------------------------------
-- v_black_hole_details: derived class and event-horizon radius.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_black_hole_details AS
SELECT
    b.body_id, b.name, b.is_active,
    bh.galaxy_id, g.name AS galaxy_name,
    bh.mass_solar, bh.spin,
    fn_bh_class(bh.mass_solar)                AS bh_class,
    fn_schwarzschild_radius_km(bh.mass_solar) AS event_horizon_radius_km
FROM black_hole bh
JOIN celestial_body b      ON b.body_id = bh.body_id
LEFT JOIN celestial_body g ON g.body_id = bh.galaxy_id;

-- ---------------------------------------------------------------------
-- v_galaxy_details: galaxy with counts of member stars and black holes
-- (scalar subqueries, one per count).
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_galaxy_details AS
SELECT
    b.body_id, b.name, b.is_active,
    g.morphology, g.redshift, g.distance_mpc, g.diameter_kpc, g.apparent_magnitude,
    (SELECT COUNT(*) FROM star s       WHERE s.galaxy_id  = g.body_id) AS star_count,
    (SELECT COUNT(*) FROM black_hole h WHERE h.galaxy_id  = g.body_id) AS black_hole_count
FROM galaxy g
JOIN celestial_body b ON b.body_id = g.body_id;

-- ---------------------------------------------------------------------
-- v_observation_log: observations with readable names instead of ids.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_observation_log AS
SELECT
    o.observation_id, o.observed_at, o.wavelength_band, o.notes,
    o.body_id, b.name AS body_name, b.body_type,
    o.facility_id, f.name AS facility_name,
    o.user_id, u.username AS observer
FROM observation o
JOIN celestial_body b ON b.body_id     = o.body_id
JOIN facility f       ON f.facility_id = o.facility_id
JOIN app_user u       ON u.user_id     = o.user_id;

-- ---------------------------------------------------------------------
-- v_project_summary: project with owner name and body count.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_project_summary AS
SELECT
    p.project_id, p.title, p.description, p.status, p.start_date,
    p.owner_id, u.username AS owner_name,
    COUNT(pb.body_id) AS body_count
FROM project p
JOIN app_user u           ON u.user_id     = p.owner_id
LEFT JOIN project_body pb ON pb.project_id = p.project_id
GROUP BY p.project_id, u.username;   -- p.* columns allowed: project_id is p's primary key

-- ---------------------------------------------------------------------
-- v_facility_stats: what each facility has discovered and observed.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_facility_stats AS
SELECT
    f.facility_id, f.name, f.facility_type, f.country, f.operational_since,
    (SELECT COUNT(*) FROM exoplanet e   WHERE e.discovered_by_facility_id = f.facility_id) AS discoveries,
    (SELECT COUNT(*) FROM observation o WHERE o.facility_id = f.facility_id)               AS observations
FROM facility f;
