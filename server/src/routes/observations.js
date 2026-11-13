// Screen: Observations  (CRUD; create = admin/researcher, edit/delete = owner or admin)
const router = require('express').Router();
const { query, transaction } = require('../db');
const { canEditCatalog } = require('../auth');

const int = (v) => (v === '' || v == null ? null : parseInt(v, 10));

// READ with optional filters (same "($n IS NULL OR ...)" pattern as the catalogue)
router.get('/', async (req, res) => {
  const mine = req.query.mine === 'true' ? req.user.user_id : null;
  const { rows } = await query(
    `SELECT observation_id, observed_at, wavelength_band, notes,
            body_id, body_name, body_type, facility_id, facility_name, user_id, observer
     FROM   v_observation_log
     WHERE  ($1::int  IS NULL OR body_id = $1)
       AND  ($2::int  IS NULL OR facility_id = $2)
       AND  ($3::text IS NULL OR wavelength_band = $3)
       AND  ($4::int  IS NULL OR user_id = $4)
     ORDER  BY observed_at DESC`,
    [int(req.query.body_id), int(req.query.facility_id), req.query.band || null, mine]
  );
  res.ok(rows);
});

// CREATE through the stored procedure (role check + trigger validation)
router.post('/', canEditCatalog, async (req, res) => {
  const b = req.body;
  const id = await transaction(req.user.user_id, async (tx) =>
    (await tx(
      `CALL sp_record_observation($1, $2, $3, $4, $5, $6, NULL)`,
      [req.user.user_id, int(b.body_id), int(b.facility_id), b.observed_at || null,
       b.wavelength_band || null, b.notes || null]
    )).rows[0].p_observation_id
  );
  res.ok({ observation_id: id }, 201);
});

// UPDATE: the WHERE clause itself enforces "only your own, unless admin".
// If it matches 0 rows, the user was not allowed (or the row is gone).
router.put('/:id', canEditCatalog, async (req, res) => {
  const b = req.body;
  const isAdmin = req.user.role === 'admin';
  const result = await transaction(req.user.user_id, (tx) =>
    tx(
      `UPDATE observation
       SET    body_id = $1, facility_id = $2, observed_at = $3, wavelength_band = $4, notes = $5
       WHERE  observation_id = $6 AND (user_id = $7 OR $8)`,
      [int(b.body_id), int(b.facility_id), b.observed_at, b.wavelength_band, b.notes || null,
       int(req.params.id), req.user.user_id, isAdmin]
    )
  );
  if (result.rowCount === 0) return res.status(403).json({ error: 'You can only edit your own observations' });
  res.ok({ observation_id: Number(req.params.id) });
});

// DELETE: same ownership rule in the WHERE clause
router.delete('/:id', canEditCatalog, async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const result = await transaction(req.user.user_id, (tx) =>
    tx(
      `DELETE FROM observation WHERE observation_id = $1 AND (user_id = $2 OR $3)`,
      [int(req.params.id), req.user.user_id, isAdmin]
    )
  );
  if (result.rowCount === 0) return res.status(403).json({ error: 'You can only delete your own observations' });
  res.ok({ deleted: true });
});

module.exports = router;
