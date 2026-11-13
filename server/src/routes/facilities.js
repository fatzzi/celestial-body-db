// Screen: Facilities  (full CRUD; changes are admin only)
const router = require('express').Router();
const { query, transaction } = require('../db');
const { adminOnly } = require('../auth');

const fields = (b) => [
  String(b.name || '').trim() || null,
  b.facility_type || null,
  b.country ? String(b.country).trim() : null,
  b.operational_since === '' || b.operational_since == null ? null : parseInt(b.operational_since, 10),
];

// READ: facilities with discovery/observation counts (view v_facility_stats)
router.get('/', async (req, res) => {
  const { rows } = await query(`
    SELECT facility_id, name, facility_type, country, operational_since, discoveries, observations
    FROM   v_facility_stats
    ORDER  BY name`);
  res.ok(rows);
});

// CREATE
router.post('/', adminOnly, async (req, res) => {
  const row = await transaction(req.user.user_id, async (tx) =>
    (await tx(
      `INSERT INTO facility (name, facility_type, country, operational_since)
       VALUES ($1, $2, $3, $4)
       RETURNING facility_id`,
      fields(req.body)
    )).rows[0]
  );
  res.ok(row, 201);
});

// UPDATE
router.put('/:id', adminOnly, async (req, res) => {
  await transaction(req.user.user_id, (tx) =>
    tx(
      `UPDATE facility
       SET    name = $1, facility_type = $2, country = $3, operational_since = $4
       WHERE  facility_id = $5`,
      [...fields(req.body), parseInt(req.params.id, 10)]
    )
  );
  res.ok({ facility_id: Number(req.params.id) });
});

// DELETE: blocked by ON DELETE RESTRICT if observations reference it;
// exoplanets it discovered get discovered_by_facility_id = NULL (SET NULL).
router.delete('/:id', adminOnly, async (req, res) => {
  await transaction(req.user.user_id, (tx) =>
    tx(`DELETE FROM facility WHERE facility_id = $1`, [parseInt(req.params.id, 10)])
  );
  res.ok({ deleted: true });
});

module.exports = router;
