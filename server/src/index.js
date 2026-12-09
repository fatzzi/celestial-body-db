// =====================================================================
// Celestial Body Database API (Express + PostgreSQL)
//
// Request flow:
//   React page -> fetch('/api/...') -> Express route -> SQL via pg -> PostgreSQL
//   PostgreSQL rows -> JSON { data, sql } -> React page
// "sql" lists every statement the request ran, for the SQL panel in the UI.
// =====================================================================
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const express = require('express');
const cors = require('cors');
const { requestContext, pool } = require('./db');
const { requireLogin } = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());

// Give every request its own empty SQL log, and a helper to reply with it.
app.use((req, res, next) => {
  const sqlLog = [];
  res.locals.sqlLog = sqlLog;
  res.ok =(data, status = 200) => res.status(status).json({ data, sql: sqlLog });
  requestContext.run(sqlLog, next);
});

// ---- routes ---------------------------------------------------------
app.use('/api/auth', require('./routes/auth'));            // public: login / register
app.use('/api', requireLogin);                               // everything below needs a token
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/bodies', require('./routes/bodies'));
app.use('/api/facilities', require('./routes/facilities'));
app.use('/api/observations', require('./routes/observations'));
app.use('/api/projects', require('./routes/projects'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/users', require('./routes/users'));
app.use('/api/activity', require('./routes/activity'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---- error handler --------------------------------------------------
// Turns PostgreSQL error codes into friendly messages. The database is
// the final judge of every rule; this just explains its decision.
const PG_ERRORS = {
  '23505': [409, 'That value already exists'],                  // unique_violation
  '23503': [409, 'This record is linked to other records'],      // foreign_key_violation
  '23514': [400, 'A value is outside the allowed range'],        // check_violation
  '23502': [400, 'A required field is missing'],                 // not_null_violation
  '22P02': [400, 'A value has the wrong format'],                // invalid_text_representation
  '22003': [400, 'A number is too large'],                       // numeric_value_out_of_range
  '22001': [400, 'A text value is too long'],                    // string_data_right_truncation
  '22007': [400, 'A date or time has the wrong format'],         // invalid_datetime_format
  '22008': [400, 'A date or time is out of range'],              // datetime_field_overflow
  '22023': [400, 'A value is not valid'],                        // invalid_parameter_value
  '42501': [403, null],                                          // insufficient_privilege
  P0001:   [400, null],                                          // RAISE EXCEPTION in our triggers/procedures
};

const FRIENDLY_CONSTRAINTS = {
  uq_body_name: 'A celestial body with this name already exists',
  uq_project_owner_title: 'You already have a project with this title',
  app_user_username_key: 'This username is taken',
  app_user_email_key: 'An account with this email already exists',
  facility_name_key: 'A facility with this name already exists',
  observation_facility_id_fkey: 'This facility has observations, so it cannot be deleted',
  observation_user_id_fkey: 'This user has recorded observations, so they cannot be deleted',
  chk_planet_ecc: 'Eccentricity must be at least 0 and less than 1',
  chk_user_email: 'Please enter a valid email address',
};

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // A body that is not valid JSON (thrown by express.json())
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request body is not valid JSON' });
  }
  // Errors our own route code throws with an HTTP status, e.g. 404
  if (err.status && err.status < 500 && !err.code) {
    return res.status(err.status).json({ error: err.message, sql: res.locals.sqlLog });
  }
  const known = PG_ERRORS[err.code];
  if (!known) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }
  const [status, fallback] = known;
  let message = FRIENDLY_CONSTRAINTS[err.constraint] || fallback || err.message;
  if (err.code === '23514' && !FRIENDLY_CONSTRAINTS[err.constraint]) {
    message = `${fallback} (rule ${err.constraint})`;
  }
  res.status(status).json({ error: message, code: err.code, constraint: err.constraint, sql: res.locals.sqlLog });
});

module.exports = app;   // used by scripts/test-api.js

// Start the server only when this file is run directly (npm start),
// not when a test script loads the app.
if (require.main === module) {
  const PORT = Number(process.env.PORT) || 4000;
  pool
    .query('SELECT 1')
    .then(() => app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`)))
    .catch((err) => {
      console.error('Cannot reach PostgreSQL. Is it running? (npm run db:start)\n', err.message || err.code);
      process.exit(1);
    });
}
