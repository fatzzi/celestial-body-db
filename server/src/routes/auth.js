// Screens: Login, Register
const router = require('express').Router();
const { query } = require('../db');
const { signToken, requireLogin } = require('../auth');

// LOGIN  (READ)  - the password check happens inside the database
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const { rows } = await query(
    `SELECT user_id, username, email, role, institution
     FROM fn_authenticate($1, $2)`,
    [username, password]
  );
  if (rows.length === 0) return res.status(401).json({ error: 'Wrong username or password' });
  res.ok({ token: signToken(rows[0]), user: rows[0] });
});

// REGISTER  (CREATE)  - self sign-up always creates a student account;
// only an admin can create researchers/admins (Users screen).
router.post('/register', async (req, res) => {
  const { username, email, password, institution } = req.body;
  const { rows } = await query(
    `SELECT fn_register_user($1, $2, $3, 'student', $4) AS user_id`,
    [username, email, password, institution || null]
  );
  const user = { user_id: rows[0].user_id, username, email, role: 'student', institution };
  res.ok({ token: signToken(user), user }, 201);
});

router.get('/me', requireLogin, (req, res) => res.ok(req.user));

module.exports = router;
