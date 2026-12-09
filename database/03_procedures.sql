-- =====================================================================
-- File 03: STORED PROCEDURES
--
-- A PROCEDURE is run with CALL. It does not return a value the way a
-- function does, but INOUT parameters hand results back to the caller.
--
-- Why procedures here?
--   Adding a star means inserting into TWO tables (celestial_body, then
--   star). If the second insert fails, the first must be undone too.
--   Wrapping both inserts in one procedure means the app makes ONE call,
--   and because a CALL runs as a single statement inside the caller's
--   transaction, either both rows are saved or neither is (ATOMICITY).
--
-- Each procedure also re-checks the business rules (role, ownership),
-- so the rules hold even if someone bypasses the web app
-- (defence in depth: the API checks, and the database checks again).
-- =====================================================================

-- ---------------------------------------------------------------------
-- sp_set_actor: records which app user is acting in this transaction.
-- The access triggers (04_triggers.sql, section 7) read this value, so
-- every row a procedure writes is checked against the same user the
-- procedure was called for. The API also sets it at the start of each
-- write transaction (server/src/db.js).
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_set_actor(p_user_id INT)
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM set_config('app.user_id', COALESCE(p_user_id::TEXT, ''), true);
END;
$$;

-- ---------------------------------------------------------------------
-- Helper used by all "add body" procedures: role check (Rule 2)
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_assert_can_edit(p_user_id INT)
LANGUAGE plpgsql
AS $$
BEGIN
    CALL sp_set_actor(p_user_id);
    IF NOT fn_can_edit_catalog(p_user_id) THEN
        RAISE EXCEPTION 'Only admins and researchers can modify the catalogue'
            USING ERRCODE = 'insufficient_privilege';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------
-- sp_add_galaxy
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_add_galaxy(
    p_user_id            INT,
    p_name               VARCHAR,
    p_morphology         VARCHAR,
    p_redshift           NUMERIC,
    p_distance_mpc       NUMERIC,
    p_diameter_kpc       NUMERIC,
    p_apparent_magnitude NUMERIC,
    INOUT p_body_id      INT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    CALL sp_assert_can_edit(p_user_id);

    INSERT INTO celestial_body (name, body_type)
    VALUES (p_name, 'galaxy')
    RETURNING body_id INTO p_body_id;

    INSERT INTO galaxy (body_id, morphology, redshift, distance_mpc, diameter_kpc, apparent_magnitude)
    VALUES (p_body_id, p_morphology, p_redshift, p_distance_mpc, p_diameter_kpc, p_apparent_magnitude);
END;
$$;

-- ---------------------------------------------------------------------
-- sp_add_star
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_add_star(
    p_user_id         INT,
    p_name            VARCHAR,
    p_galaxy_id       INT,
    p_spectral_type   VARCHAR,
    p_effective_temp  NUMERIC,
    p_stellar_mass    NUMERIC,
    p_stellar_radius  NUMERIC,
    p_distance_pc     NUMERIC,
    INOUT p_body_id   INT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    CALL sp_assert_can_edit(p_user_id);

    INSERT INTO celestial_body (name, body_type)
    VALUES (p_name, 'star')
    RETURNING body_id INTO p_body_id;

    INSERT INTO star (body_id, galaxy_id, spectral_type, effective_temp,
                      stellar_mass, stellar_radius, distance_pc)
    VALUES (p_body_id, p_galaxy_id, p_spectral_type, p_effective_temp,
            p_stellar_mass, p_stellar_radius, p_distance_pc);
END;
$$;

-- ---------------------------------------------------------------------
-- sp_add_exoplanet
-- Extra rule: a new planet cannot be attached to an inactive star.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_add_exoplanet(
    p_user_id          INT,
    p_name             VARCHAR,
    p_host_star_id     INT,
    p_facility_id      INT,
    p_discovery_method VARCHAR,
    p_discovery_year   INT,
    p_orbital_period   NUMERIC,
    p_semi_major_axis  NUMERIC,
    p_eccentricity     NUMERIC,
    p_planet_radius    NUMERIC,
    p_planet_mass      NUMERIC,
    INOUT p_body_id    INT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    CALL sp_assert_can_edit(p_user_id);

    IF NOT EXISTS (
        SELECT 1 FROM star s JOIN celestial_body b ON b.body_id = s.body_id
        WHERE s.body_id = p_host_star_id AND b.is_active
    ) THEN
        RAISE EXCEPTION 'Host star % does not exist or is inactive', p_host_star_id;
    END IF;

    INSERT INTO celestial_body (name, body_type)
    VALUES (p_name, 'exoplanet')
    RETURNING body_id INTO p_body_id;

    INSERT INTO exoplanet (body_id, host_star_id, discovered_by_facility_id, discovery_method,
                           discovery_year, orbital_period, semi_major_axis, eccentricity,
                           planet_radius, planet_mass)
    VALUES (p_body_id, p_host_star_id, p_facility_id, p_discovery_method,
            p_discovery_year, p_orbital_period, p_semi_major_axis, p_eccentricity,
            p_planet_radius, p_planet_mass);
END;
$$;

-- ---------------------------------------------------------------------
-- sp_add_black_hole
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_add_black_hole(
    p_user_id      INT,
    p_name         VARCHAR,
    p_galaxy_id    INT,
    p_mass_solar   NUMERIC,
    p_spin         NUMERIC,
    INOUT p_body_id INT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    CALL sp_assert_can_edit(p_user_id);

    INSERT INTO celestial_body (name, body_type)
    VALUES (p_name, 'black_hole')
    RETURNING body_id INTO p_body_id;

    INSERT INTO black_hole (body_id, galaxy_id, mass_solar, spin)
    VALUES (p_body_id, p_galaxy_id, p_mass_solar, p_spin);
END;
$$;

-- ---------------------------------------------------------------------
-- sp_record_observation   (Rules 2 and 10)
-- The trigger trg_observation_validate adds the date/active checks.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_record_observation(
    p_user_id          INT,
    p_body_id          INT,
    p_facility_id      INT,
    p_observed_at      TIMESTAMPTZ,
    p_wavelength_band  VARCHAR,
    p_notes            TEXT,
    INOUT p_observation_id INT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    CALL sp_assert_can_edit(p_user_id);

    INSERT INTO observation (body_id, facility_id, user_id, observed_at, wavelength_band, notes)
    VALUES (p_body_id, p_facility_id, p_user_id, p_observed_at, p_wavelength_band, p_notes)
    RETURNING observation_id INTO p_observation_id;
END;
$$;

-- ---------------------------------------------------------------------
-- sp_add_body_to_project   (Rules 12 and 13)
-- Only the project's owner or an admin may add bodies; inactive bodies
-- cannot be added; adding the same body twice gives a clear message.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_add_body_to_project(
    p_user_id    INT,
    p_project_id INT,
    p_body_id    INT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_owner_id INT;
    v_role     VARCHAR;
BEGIN
    CALL sp_set_actor(p_user_id);

    SELECT owner_id INTO v_owner_id FROM project WHERE project_id = p_project_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Project % does not exist', p_project_id;
    END IF;

    SELECT role INTO v_role FROM app_user WHERE user_id = p_user_id;
    IF v_owner_id <> p_user_id AND v_role IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'Only the project owner or an admin can change this project'
            USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM celestial_body WHERE body_id = p_body_id AND is_active) THEN
        RAISE EXCEPTION 'Body % does not exist or is inactive', p_body_id;
    END IF;

    IF EXISTS (SELECT 1 FROM project_body WHERE project_id = p_project_id AND body_id = p_body_id) THEN
        RAISE EXCEPTION 'This body is already in the project';
    END IF;

    INSERT INTO project_body (project_id, body_id) VALUES (p_project_id, p_body_id);
END;
$$;
