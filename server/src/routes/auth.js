// Screens: Login, Register
const router = require('express').Router();
const { query } = require('../db');
const { signToken, requireLogin } = require('../auth');

// ---- login rate limit ------------------------------------------------
// After 5 wrong passwords for the same username from the same address,
// further attempts are refused for 15 minutes. Kept in memory, so it
// resets when the server restarts (enough for this app).
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map();   // "ip|username" -> { count, first }

function attemptKey(req) {
  return `${req.ip}|${String(req.body?.username || '').toLowerCase()}`;
}
function isLocked(key) {
  const f = failures.get(key);
  if (!f) return false;
  if (Date.now() - f.first > WINDOW_MS) {
    failures.delete(key);
    return false;
  }
  return f.count >= MAX_FAILURES;
}
function recordFailure(key) {
  const f = failures.get(key);
  if (!f || Date.now() - f.first > WINDOW_MS) failures.set(key, { count: 1, first: Date.now() });
  else f.count += 1;
}

// LOGIN  (READ)  - the password check happens inside the database
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Enter your username and password' });
  const key = attemptKey(req);
  if (isLocked(key)) {
    return res.status(429).json({ error: 'Too many wrong passwords. Please wait 15 minutes and try again.' });
  }
  const { rows } = await query(
    `SELECT user_id, username, email, role, institution
     FROM fn_authenticate($1, $2)`,
    [username, password],
    { secret: [1] }   // never send the password back in the SQL log
  );
  if (rows.length === 0) {
    recordFailure(key);
    return res.status(401).json({ error: 'Wrong username or password' });
  }
  failures.delete(key);
  res.ok({ token: signToken(rows[0]), user: rows[0] });
});

// REGISTER  (CREATE)  - self sign-up always creates a student account;
// only an admin can create researchers/admins (Users screen). The database
// enforces this too (trigger trg_access_app_user).
router.post('/register', async (req, res) => {
  const { username, email, password, institution } = req.body;
  const { rows } = await query(
    `SELECT fn_register_user($1, $2, $3, 'student', $4) AS user_id`,
    [username, email, password, institution || null],
    { secret: [2] }
  );
  const user = { user_id: rows[0].user_id, username, email, role: 'student', institution };
  res.ok({ token: signToken(user), user }, 201);
});

// The current user, with the role as it is in the database right now
router.get('/me', requireLogin, (req, res) => res.ok(req.user));

module.exports = router;
