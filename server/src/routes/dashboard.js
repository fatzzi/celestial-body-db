// Screen: Dashboard  (READ only)
const router = require('express').Router();
const { query } = require('../db');

router.get('/', async (req, res) => {
  // Aggregate with GROUP BY and FILTER: active vs total bodies per type
  const byType = await query(`
    SELECT body_type,
           COUNT(*) FILTER (WHERE is_active) AS active,
           COUNT(*)                          AS total
    FROM   celestial_body
    GROUP  BY body_type
    ORDER  BY body_type`);

  // Several scalar subqueries in one round trip
  const totals = await query(
    `SELECT (SELECT COUNT(*) FROM observation)                    AS observations,
            (SELECT COUNT(*) FROM facility)                       AS facilities,
            (SELECT COUNT(*) FROM project WHERE owner_id = $1)    AS my_projects,
            (SELECT COUNT(*) FROM observation WHERE user_id = $1) AS my_observations`,
    [req.user.user_id]
  );

  const recent = await query(`
    SELECT observation_id, observed_at, body_id, body_name, body_type,
           facility_name, observer, wavelength_band
    FROM   v_observation_log
    ORDER  BY observed_at DESC
    LIMIT  5`);

  res.ok({ byType: byType.rows, totals: totals.rows[0], recent: recent.rows });
});

module.exports = router;
