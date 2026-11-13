// Screens: Projects (list), Project Detail  (full CRUD for every role on their own projects)
const router = require('express').Router();
const { query, transaction } = require('../db');

const int = (v) => (v === '' || v == null ? null : parseInt(v, 10));
const isAdmin = (req) => req.user.role === 'admin';

// READ: my projects (admins see everyone's)
router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT project_id, title, description, status, start_date, owner_id, owner_name, body_count
     FROM   v_project_summary
     WHERE  owner_id = $1 OR $2
     ORDER  BY start_date DESC, title`,
    [req.user.user_id, isAdmin(req)]
  );
  res.ok(rows);
});

// READ one project and its bodies (junction table joined to the overview view)
router.get('/:id', async (req, res) => {
  const id = int(req.params.id);
  const p = await query(
    `SELECT project_id, title, description, status, start_date, owner_id, owner_name, body_count
     FROM   v_project_summary
     WHERE  project_id = $1 AND (owner_id = $2 OR $3)`,
    [id, req.user.user_id, isAdmin(req)]
  );
  if (p.rows.length === 0) return res.status(404).json({ error: 'Project not found' });

  const bodies = await query(
    `SELECT v.body_id, v.name, v.body_type, v.summary, v.is_active, pb.added_on
     FROM   project_body pb
     JOIN   v_body_overview v ON v.body_id = pb.body_id
     WHERE  pb.project_id = $1
     ORDER  BY v.body_type, v.name`,
    [id]
  );
  res.ok({ ...p.rows[0], bodies: bodies.rows });
});

// CREATE: the owner is always the logged-in user (Rule 12)
router.post('/', async (req, res) => {
  const b = req.body;
  const row = await transaction(req.user.user_id, async (tx) =>
    (await tx(
      `INSERT INTO project (owner_id, title, description, status, start_date)
       VALUES ($1, $2, $3, COALESCE($4, 'planning'), COALESCE($5::date, CURRENT_DATE))
       RETURNING project_id`,
      [req.user.user_id, (b.title || '').trim() || null, b.description || null, b.status || null, b.start_date || null]
    )).rows[0]
  );
  res.ok(row, 201);
});

// UPDATE: only owner or admin (Rule 13), enforced in the WHERE clause
router.put('/:id', async (req, res) => {
  const b = req.body;
  const r = await transaction(req.user.user_id, (tx) =>
    tx(
      `UPDATE project
       SET    title = $1, description = $2, status = $3, start_date = $4
       WHERE  project_id = $5 AND (owner_id = $6 OR $7)`,
      [(b.title || '').trim() || null, b.description || null, b.status, b.start_date,
       int(req.params.id), req.user.user_id, isAdmin(req)]
    )
  );
  if (r.rowCount === 0) return res.status(403).json({ error: 'Only the owner or an admin can edit this project' });
  res.ok({ project_id: Number(req.params.id) });
});

// DELETE: project_body rows go with it (ON DELETE CASCADE)
router.delete('/:id', async (req, res) => {
  const r = await transaction(req.user.user_id, (tx) =>
    tx(`DELETE FROM project WHERE project_id = $1 AND (owner_id = $2 OR $3)`,
       [int(req.params.id), req.user.user_id, isAdmin(req)])
  );
  if (r.rowCount === 0) return res.status(403).json({ error: 'Only the owner or an admin can delete this project' });
  res.ok({ deleted: true });
});

// CREATE a project_body link through the stored procedure (ownership, active, duplicate checks)
router.post('/:id/bodies', async (req, res) => {
  await transaction(req.user.user_id, (tx) =>
    tx(`CALL sp_add_body_to_project($1, $2, $3)`,
       [req.user.user_id, int(req.params.id), int(req.body.body_id)])
  );
  res.ok({ added: true }, 201);
});

// DELETE a project_body link. DELETE ... USING joins to project to check ownership.
router.delete('/:id/bodies/:bodyId', async (req, res) => {
  const r = await transaction(req.user.user_id, (tx) =>
    tx(
      `DELETE FROM project_body pb
       USING  project p
       WHERE  p.project_id = pb.project_id
         AND  pb.project_id = $1 AND pb.body_id = $2
         AND  (p.owner_id = $3 OR $4)`,
      [int(req.params.id), int(req.params.bodyId), req.user.user_id, isAdmin(req)]
    )
  );
  if (r.rowCount === 0) return res.status(403).json({ error: 'Only the owner or an admin can change this project' });
  res.ok({ removed: true });
});

module.exports = router;
