// Screen: Reports  (READ only)
// Each report is an analytical query chosen to show a different SQL concept.
// The concept and a one-line explanation travel with the result to the UI.
const router = require('express').Router();
const { query } = require('../db');

const REPORTS = [
  {
    key: 'discoveries_by_year',
    title: 'Exoplanet discoveries per year, by method',
    concept: 'GROUP BY + aggregate FILTER (a pivot table)',
    explanation:
      'Groups planets by discovery year and counts each method in its own column using COUNT(*) FILTER (WHERE ...).',
    sql: `
SELECT discovery_year,
       COUNT(*) AS total,
       COUNT(*) FILTER (WHERE discovery_method = 'Radial Velocity') AS radial_velocity,
       COUNT(*) FILTER (WHERE discovery_method = 'Transit') AS transit,
       COUNT(*) FILTER (WHERE discovery_method NOT IN ('Radial Velocity', 'Transit')) AS other
FROM   exoplanet
WHERE  discovery_year IS NOT NULL
GROUP  BY discovery_year
ORDER  BY discovery_year`,
  },
  {
    key: 'multi_planet_systems',
    title: 'Stars hosting three or more planets',
    concept: 'JOIN + GROUP BY + HAVING',
    explanation:
      'HAVING filters groups after aggregation (WHERE cannot use COUNT). STRING_AGG lists the planets of each star.',
    sql: `
SELECT b.name                                    AS star,
       s.spectral_type,
       COUNT(*)                                  AS planets,
       STRING_AGG(pb.name, ', ' ORDER BY e.semi_major_axis NULLS LAST) AS planet_names
FROM   exoplanet e
JOIN   star s            ON s.body_id  = e.host_star_id
JOIN   celestial_body b  ON b.body_id  = s.body_id
JOIN   celestial_body pb ON pb.body_id = e.body_id
GROUP  BY b.name, s.spectral_type
HAVING COUNT(*) >= 3
ORDER  BY planets DESC, star`,
  },
  {
    key: 'facility_ranking',
    title: 'Discovery facilities ranked',
    concept: 'Window function RANK() OVER (ORDER BY ...)',
    explanation:
      'RANK() gives each facility its position without collapsing rows; ties share a rank. LEFT JOIN keeps facilities with 0 discoveries out via HAVING.',
    sql: `
SELECT RANK() OVER (ORDER BY COUNT(e.body_id) DESC) AS rank,
       f.name,
       f.facility_type,
       COUNT(e.body_id)                            AS discoveries,
       MIN(e.discovery_year)                       AS first_discovery,
       MAX(e.discovery_year)                       AS latest_discovery
FROM   facility f
LEFT JOIN exoplanet e ON e.discovered_by_facility_id = f.facility_id
GROUP  BY f.facility_id, f.name, f.facility_type
HAVING COUNT(e.body_id) > 0
ORDER  BY rank, f.name`,
  },
  {
    key: 'habitable_zone',
    title: 'Planets in their star’s habitable zone',
    concept: 'Common Table Expression (WITH) + calculated columns',
    explanation:
      'The CTE computes each star’s luminosity L = R²(T/5772)⁴ and its habitable zone (√(L/1.1) to √(L/0.53) AU); the main query keeps planets orbiting inside it.',
    sql: `
WITH star_zone AS (
    SELECT s.body_id,
           power(s.stellar_radius, 2) * power(s.effective_temp / 5772.0, 4) AS luminosity
    FROM   star s
    WHERE  s.stellar_radius IS NOT NULL AND s.effective_temp IS NOT NULL
)
SELECT pb.name                                    AS planet,
       sb.name                                    AS star,
       round(e.semi_major_axis, 3)                AS orbit_au,
       round(sqrt(z.luminosity / 1.1), 3)         AS zone_inner_au,
       round(sqrt(z.luminosity / 0.53), 3)        AS zone_outer_au,
       round(e.planet_radius, 2)                  AS radius_earths
FROM   exoplanet e
JOIN   star_zone z       ON z.body_id  = e.host_star_id
JOIN   celestial_body pb ON pb.body_id = e.body_id
JOIN   celestial_body sb ON sb.body_id = e.host_star_id
WHERE  e.semi_major_axis BETWEEN sqrt(z.luminosity / 1.1) AND sqrt(z.luminosity / 0.53)
ORDER  BY e.planet_radius NULLS LAST`,
  },
  {
    key: 'largest_in_system',
    title: 'The largest planet in each multi-planet system',
    concept: 'Correlated subquery',
    explanation:
      'For each planet, the inner query finds the maximum radius among planets of the SAME star (it refers to the outer row e.host_star_id).',
    sql: `
SELECT sb.name AS star, pb.name AS largest_planet, round(e.planet_radius, 2) AS radius_earths
FROM   exoplanet e
JOIN   celestial_body pb ON pb.body_id = e.body_id
JOIN   celestial_body sb ON sb.body_id = e.host_star_id
WHERE  e.planet_radius = (SELECT MAX(e2.planet_radius)
                          FROM   exoplanet e2
                          WHERE  e2.host_star_id = e.host_star_id)
  AND  (SELECT COUNT(*) FROM exoplanet e3 WHERE e3.host_star_id = e.host_star_id) > 1
ORDER  BY e.planet_radius DESC`,
  },
  {
    key: 'size_classes',
    title: 'Planet size classes and average mass',
    concept: 'Aggregates over a VIEW (AVG, COUNT, percentage)',
    explanation:
      'Groups the view v_exoplanet_details by its computed size_class. SUM(COUNT(*)) OVER () gives the grand total for the percentage.',
    sql: `
SELECT size_class,
       COUNT(*)                                          AS planets,
       round(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS percent,
       round(AVG(planet_mass), 1)                        AS avg_mass_earths
FROM   v_exoplanet_details
GROUP  BY size_class
ORDER  BY planets DESC`,
  },
  {
    key: 'never_observed',
    title: 'Galaxies and black holes nobody has observed yet',
    concept: 'NOT EXISTS (anti-join)',
    explanation:
      'Keeps bodies for which no matching row exists in OBSERVATION: useful to plan new observations.',
    sql: `
SELECT b.name, b.body_type
FROM   celestial_body b
WHERE  b.body_type IN ('galaxy', 'black_hole')
  AND  b.is_active
  AND  NOT EXISTS (SELECT 1 FROM observation o WHERE o.body_id = b.body_id)
ORDER  BY b.body_type, b.name`,
  },
  {
    key: 'observer_activity',
    title: 'Observations per researcher and wavelength band',
    concept: 'Multi-column GROUP BY with ROLLUP (subtotals)',
    explanation:
      'ROLLUP adds a subtotal row per observer (band shown as "all bands") and a grand total row.',
    sql: `
SELECT COALESCE(u.username, 'ALL OBSERVERS') AS observer,
       COALESCE(o.wavelength_band, 'all bands') AS band,
       COUNT(*)                                 AS observations
FROM   observation o
JOIN   app_user u ON u.user_id = o.user_id
GROUP  BY ROLLUP (u.username, o.wavelength_band)
ORDER  BY u.username NULLS LAST, o.wavelength_band NULLS LAST`,
  },
];

router.get('/', async (req, res) => {
  const results = [];
  for (const r of REPORTS) {
    const { rows } = await query(r.sql);
    results.push({ key: r.key, title: r.title, concept: r.concept, explanation: r.explanation, sql: r.sql.trim(), rows });
  }
  res.ok(results);
});

module.exports = router;
