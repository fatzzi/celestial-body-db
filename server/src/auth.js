// =====================================================================
// Authentication and role checks
//
// After login the server gives the browser a signed token (JWT) that
// contains the user's id, username and role (the role inside the token is
// not trusted later: see requireLogin). The browser sends it back
// on every request in the "Authorization: Bearer <token>" header.
// The signature means the browser cannot change its own role.
// =====================================================================
const jwt = require('jsonwebtoken');
const { pool } = require('./db');

function signToken(user) {
  return jwt.sign(
    { user_id: user.user_id, username: user.username, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
}

// Middleware: rejects the request unless a valid token is present.
// The token only proves WHO the user is. Their role is read from the
// database on every request, so a role change or a deleted account takes
// effect at once instead of when the token expires. (This lookup is not
// shown in the SQL panel, to keep the panel about the screen itself.)
async function requireLogin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Your session has expired, please log in again' });
  }
  const { rows } = await pool.query(
    'SELECT user_id, username, email, role, institution FROM app_user WHERE user_id = $1',
    [payload.user_id]
  );
  if (rows.length === 0) return res.status(401).json({ error: 'This account no longer exists' });
  req.user = rows[0];
  next();
}

// Middleware factory: only the listed roles may continue (Rule 2).
// The database checks the same rules again inside the procedures.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Only ${roles.join(' or ')} users can do this` });
    }
    next();
  };
}

const canEditCatalog = requireRole('admin', 'researcher');
const adminOnly = requireRole('admin');

module.exports = { signToken, requireLogin, requireRole, canEditCatalog, adminOnly };
