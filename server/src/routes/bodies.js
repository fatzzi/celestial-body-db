// Screens: Catalogue (list), Body Detail, Add/Edit Body
const router = require('express').Router();
const { query, transaction } = require('../db');
const { canEditCatalog, adminOnly } = require('../auth');

const TYPES = ['star', 'exoplanet', 'black_hole', 'galaxy'];
const num = (v) => (v === '' || v === undefined || v === null ? null : Number(v));
const int = (v) => (v === '' || v === undefined || v === null ? null : parseInt(v, 10));
const str = (v) => (v === '' || v === undefined || v === null ? null : String(v).trim());

// ---------------------------------------------------------------------
// GET /api/bodies   Catalogue list  (READ)
// Optional filters are written as "($1::text IS NULL OR column = $1)",
// so ONE parameterised query handles every combination of filters.
// COUNT(*) OVER () is a WINDOW FUNCTION: it adds the total number of
// matching rows to every row, so we can paginate without a 2nd query.
// ---------------------------------------------------------------------
router.get('/', async (req, res) => {
  const type = TYPES.includes(req.query.type) ? req.query.type : null;
  const search = str(req.query.q);
  const status = req.query.status || 'active';           // active | inactive | all
  const page = Math.max(1, int(req.query.page) || 1);
  const pageSize = 25;

  const { rows } = await query(
    `SELECT body_id, name, body_type, is_active, summary, galaxy_name, observation_count,
            COUNT(*) OVER () AS total_rows
     FROM   v_body_overview
     WHERE  ($1::text IS NULL OR body_type = $1)
       AND  ($2::text IS NULL OR lower(name) LIKE '%' || lower($2) || '%')
       AND  ($3 = 'all' OR is_active = ($3 = 'active'))
     ORDER  BY name
     LIMIT  $4 OFFSET $5`,
    [type, search, status, pageSize, (page - 1) * pageSize]
  );
  res.ok({ rows, total: rows[0]?.total_rows ?? 0, page, pageSize });
});

// ---------------------------------------------------------------------
// GET /api/bodies/options?type=star   Dropdown lists for forms (READ)
// ---------------------------------------------------------------------
router.get('/options', async (req, res) => {
  const type = TYPES.includes(req.query.type) ? req.query.type : null;
  const { rows } = await query(
    `SELECT body_id, name, body_type
     FROM   celestial_body
     WHERE  is_active AND ($1::text IS NULL OR body_type = $1)
     ORDER  BY name`,
    [type]
  );
  res.ok(rows);
});

// ---------------------------------------------------------------------
// GET /api/bodies/:id   Body Detail  (READ)
// First find the type, then read the matching detail view.
// ---------------------------------------------------------------------
const DETAIL_VIEW = {
  star: 'v_star_details',
  exoplanet: 'v_exoplanet_details',
  black_hole: 'v_black_hole_details',
  galaxy: 'v_galaxy_details',
};

router.get('/:id', async (req, res) => {
  const id = int(req.params.id);
  const base = await query(
    `SELECT body_id, name, body_type, is_active, created_at FROM celestial_body WHERE body_id = $1`,
    [id]
  );
  if (base.rows.length === 0) return res.status(404).json({ error: 'Body not found' });
  const body = base.rows[0];

  // view name comes from our own fixed list above, never from user input
  const detail = await query(`SELECT * FROM ${DETAIL_VIEW[body.body_type]} WHERE body_id = $1`, [id]);

  const related = {};
  if (body.body_type === 'star') {
    related.planets = (await query(
      `SELECT body_id, name, discovery_year, orbital_period, planet_radius, planet_mass, size_class
       FROM   v_exoplanet_details
       WHERE  host_star_id = $1
       ORDER  BY semi_major_axis NULLS LAST`,
      [id]
    )).rows;
  }
  if (body.body_type === 'exoplanet') {
    // siblings: other planets around the same star (self-join through host_star_id)
    related.siblings = (await query(
      `SELECT e2.body_id, b2.name
       FROM   exoplanet e1
       JOIN   exoplanet e2      ON e2.host_star_id = e1.host_star_id AND e2.body_id <> e1.body_id
       JOIN   celestial_body b2 ON b2.body_id = e2.body_id
       WHERE  e1.body_id = $1
       ORDER  BY b2.name`,
      [id]
    )).rows;
  }
  if (body.body_type === 'galaxy') {
    // UNION ALL combines stars and black holes into one member list
    related.members = (await query(
      `SELECT b.body_id, b.name, 'star' AS body_type
       FROM   star s JOIN celestial_body b ON b.body_id = s.body_id
       WHERE  s.galaxy_id = $1
       UNION ALL
       SELECT b.body_id, b.name, 'black_hole'
       FROM   black_hole h JOIN celestial_body b ON b.body_id = h.body_id
       WHERE  h.galaxy_id = $1
       ORDER  BY body_type, name
       LIMIT  200`,
      [id]
    )).rows;
  }

  related.observations = (await query(
    `SELECT observation_id, observed_at, facility_name, observer, wavelength_band, notes, user_id
     FROM   v_observation_log
     WHERE  body_id = $1
     ORDER  BY observed_at DESC`,
    [id]
  )).rows;

  related.projects = (await query(
    `SELECT p.project_id, p.title, p.owner_name, p.status, pb.added_on
     FROM   project_body pb
     JOIN   v_project_summary p ON p.project_id = pb.project_id
     WHERE  pb.body_id = $1
     ORDER  BY p.title`,
    [id]
  )).rows;

  res.ok({ ...body, ...detail.rows[0], related });
});

// ---------------------------------------------------------------------
// POST /api/bodies   Add Body  (CREATE)
// One CALL to a stored procedure inserts the supertype AND subtype rows.
// ---------------------------------------------------------------------
router.post('/', canEditCatalog, async (req, res) => {
  const b = req.body;
  const u = req.user.user_id;
  const name = str(b.name);
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const newId = await transaction(u, async (tx) => {
    let result;
    switch (b.body_type) {
      case 'star':
        result = await tx(
          `CALL sp_add_star($1, $2, $3, $4, $5, $6, $7, $8, NULL)`,
          [u, name, int(b.galaxy_id), str(b.spectral_type), num(b.effective_temp),
           num(b.stellar_mass), num(b.stellar_radius), num(b.distance_pc)]
        );
        break;
      case 'exoplanet':
        result = await tx(
          `CALL sp_add_exoplanet($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NULL)`,
          [u, name, int(b.host_star_id), int(b.discovered_by_facility_id), str(b.discovery_method),
           int(b.discovery_year), num(b.orbital_period), num(b.semi_major_axis), num(b.eccentricity),
           num(b.planet_radius), num(b.planet_mass)]
        );
        break;
      case 'black_hole':
        result = await tx(
          `CALL sp_add_black_hole($1, $2, $3, $4, $5, NULL)`,
          [u, name, int(b.galaxy_id), num(b.mass_solar), num(b.spin)]
        );
        break;
      case 'galaxy':
        result = await tx(
          `CALL sp_add_galaxy($1, $2, $3, $4, $5, $6, $7, NULL)`,
          [u, name, str(b.morphology), num(b.redshift), num(b.distance_mpc),
           num(b.diameter_kpc), num(b.apparent_magnitude)]
        );
        break;
      default:
        throw Object.assign(new Error('Unknown body type'), { code: 'P0001' });
    }
    return result.rows[0].p_body_id;   // the procedure's INOUT parameter
  });

  res.ok({ body_id: newId }, 201);
});

// ---------------------------------------------------------------------
// PUT /api/bodies/:id   Edit Body  (UPDATE)
// Two UPDATEs (supertype name + subtype attributes) in ONE TRANSACTION:
// if the second fails a CHECK, the first is rolled back too.
// ---------------------------------------------------------------------
router.put('/:id', canEditCatalog, async (req, res) => {
  const id = int(req.params.id);
  const b = req.body;

  await transaction(req.user.user_id, async (tx) => {
    const found = await tx(`SELECT body_type FROM celestial_body WHERE body_id = $1 FOR UPDATE`, [id]);
    if (found.rows.length === 0) throw Object.assign(new Error('Body not found'), { code: 'P0001' });

    await tx(`UPDATE celestial_body SET name = $1 WHERE body_id = $2`, [str(b.name), id]);

    switch (found.rows[0].body_type) {
      case 'star':
        await tx(
          `UPDATE star
           SET    galaxy_id = $1, spectral_type = $2, effective_temp = $3,
                  stellar_mass = $4, stellar_radius = $5, distance_pc = $6
           WHERE  body_id = $7`,
          [int(b.galaxy_id), str(b.spectral_type), num(b.effective_temp),
           num(b.stellar_mass), num(b.stellar_radius), num(b.distance_pc), id]
        );
        break;
      case 'exoplanet':
        await tx(
          `UPDATE exoplanet
           SET    host_star_id = $1, discovered_by_facility_id = $2, discovery_method = $3,
                  discovery_year = $4, orbital_period = $5, semi_major_axis = $6,
                  eccentricity = $7, planet_radius = $8, planet_mass = $9
           WHERE  body_id = $10`,
          [int(b.host_star_id), int(b.discovered_by_facility_id), str(b.discovery_method),
           int(b.discovery_year), num(b.orbital_period), num(b.semi_major_axis),
           num(b.eccentricity), num(b.planet_radius), num(b.planet_mass), id]
        );
        break;
      case 'black_hole':
        await tx(
          `UPDATE black_hole SET galaxy_id = $1, mass_solar = $2, spin = $3 WHERE body_id = $4`,
          [int(b.galaxy_id), num(b.mass_solar), num(b.spin), id]
        );
        break;
      case 'galaxy':
        await tx(
          `UPDATE galaxy
           SET    morphology = $1, redshift = $2, distance_mpc = $3,
                  diameter_kpc = $4, apparent_magnitude = $5
           WHERE  body_id = $6`,
          [str(b.morphology), num(b.redshift), num(b.distance_mpc),
           num(b.diameter_kpc), num(b.apparent_magnitude), id]
        );
        break;
    }
  });

  res.ok({ body_id: id });
});

// ---------------------------------------------------------------------
// DELETE /api/bodies/:id   (DELETE, or soft delete via trigger)
// The BEFORE DELETE trigger may cancel the delete and set is_active =
// FALSE instead. We detect that with rowCount (0 = trigger cancelled).
// ---------------------------------------------------------------------
router.delete('/:id', canEditCatalog, async (req, res) => {
  const id = int(req.params.id);
  const outcome = await transaction(req.user.user_id, async (tx) => {
    const del = await tx(`DELETE FROM celestial_body WHERE body_id = $1`, [id]);
    if (del.rowCount === 1) return 'deleted';
    const still = await tx(`SELECT is_active FROM celestial_body WHERE body_id = $1`, [id]);
    return still.rows.length ? 'deactivated' : 'not_found';
  });
  if (outcome === 'not_found') return res.status(404).json({ error: 'Body not found' });
  res.ok({
    outcome,
    message:
      outcome === 'deleted'
        ? 'The body was permanently deleted.'
        : 'This body is a galaxy, hosts planets, or has observations, so it was marked inactive instead of deleted (Rule 11).',
  });
});

// PATCH /api/bodies/:id/restore   reactivate a soft-deleted body (UPDATE, admin)
router.patch('/:id/restore', adminOnly, async (req, res) => {
  const id = int(req.params.id);
  await transaction(req.user.user_id, (tx) =>
    tx(`UPDATE celestial_body SET is_active = TRUE WHERE body_id = $1`, [id])
  );
  res.ok({ body_id: id, is_active: true });
});

module.exports = router;
