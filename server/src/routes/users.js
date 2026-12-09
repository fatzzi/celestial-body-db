// Screen: Users  (admin only, full CRUD)
const router = require('express').Router();
const { query, transaction } = require('../db');
const { adminOnly } = require('../auth');

router.use(adminOnly);

// READ: users with activity counts (correlated scalar subqueries)
router.get('/', async (req, res) => {
  const { rows } = await query(`
    SELECT u.user_id, u.username, u.email, u.role, u.institution, u.created_at,
           (SELECT COUNT(*) FROM observation o WHERE o.user_id  = u.user_id) AS observations,
           (SELECT COUNT(*) FROM project p     WHERE p.owner_id = u.user_id) AS projects
    FROM   app_user u
    ORDER  BY u.role, u.username`);
  res.ok(rows);
});

// CREATE any role (password hashed inside fn_register_user)
router.post('/', async (req, res) => {
  const b = req.body;
  const row = await transaction(req.user.user_id, async (tx) =>
    (await tx(`SELECT fn_register_user($1, $2, $3, $4, $5) AS user_id`,
      [b.username, b.email, b.password, b.role, b.institution || null],
      { secret: [2] })).rows[0]
  );
  res.ok(row, 201);
});

// UPDATE role (the CHECK constraint rejects anything but the three roles;
// the trigger trg_keep_one_admin stops the last admin being demoted)
router.patch('/:id/role', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id === req.user.user_id) return res.status(400).json({ error: 'You cannot change your own role' });
  await transaction(req.user.user_id, (tx) =>
    tx(`UPDATE app_user SET role = $1 WHERE user_id = $2`, [req.body.role, id])
  );
  res.ok({ user_id: id, role: req.body.role });
});

// DELETE: their projects are removed (CASCADE); blocked if they have observations (RESTRICT)
// or if they are the last admin (trg_keep_one_admin)
router.delete('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id === req.user.user_id) return res.status(400).json({ error: 'You cannot delete your own account' });
  await transaction(req.user.user_id, (tx) => tx(`DELETE FROM app_user WHERE user_id = $1`, [id]));
  res.ok({ deleted: true });
});

module.exports = router;
