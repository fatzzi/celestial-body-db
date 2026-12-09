// =====================================================================
// Database connection layer
//
// * A connection POOL keeps a few open connections to PostgreSQL and
//   lends one to each query, which is much faster than connecting per
//   request.
// * Every query uses PARAMETERS ($1, $2, ...). Values are sent to the
//   database separately from the SQL text, so user input can never be
//   run as SQL (this is what prevents SQL injection).
// * Every query that runs while handling a request is recorded, so the
//   front end can show "the SQL behind this screen".
// =====================================================================
const { Pool } = require('pg');
const { AsyncLocalStorage } = require('node:async_hooks');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,         // the limited role celestial_app, not the superuser
  password: process.env.DB_PASSWORD,
  max: 10,
});

// If PostgreSQL closes an idle pooled connection (database reset with
// db:setup, PostgreSQL restarted, WSL went to sleep), pg emits an 'error'
// event. Without this handler Node treats it as unhandled and the whole
// API crashes. The pool already throws the dead connection away and opens
// a fresh one on the next query, so we only log it.
pool.on('error', (err) => {
  console.warn(`[db] idle connection closed by PostgreSQL (${err.code || err.message}); it will be replaced`);
});

// NUMERIC columns come back as strings by default (to avoid losing
// precision); for this app plain JS numbers are fine.
require('pg').types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
// COUNT(*) returns BIGINT (type 20), also returned as a string by default.
require('pg').types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
// DATE (type 1082): keep as 'YYYY-MM-DD' text so it is not shifted by time zones.
require('pg').types.setTypeParser(1082, (v) => v);

// Per-request storage for the list of SQL statements that were run.
const requestContext = new AsyncLocalStorage();

// opts.secret lists parameter positions (0-based) that must never be
// shown, e.g. passwords: the SQL panel sends this log to the browser.
function record(sql, params, opts = {}) {
  const store = requestContext.getStore();
  if (store) {
    const secret = new Set(opts.secret || []);
    store.push({
      sql: sql.replace(/^\s*\n/, '').replace(/\s+$/, ''),
      params: params && params.length ? params.map((p, i) => (secret.has(i) ? '********' : p)) : undefined,
    });
  }
}

// Run one query on any free pooled connection.
async function query(sql, params = [], opts) {
  record(sql, params, opts);
  return pool.query(sql, params);
}

// Run several queries as ONE TRANSACTION on a single connection:
//   BEGIN -> your queries -> COMMIT, or ROLLBACK if anything throws.
// set_config('app.user_id', ..., true) tells the audit trigger who is
// acting; "true" means the setting lasts only until this transaction ends.
async function transaction(userId, work) {
  const client = await pool.connect();
  const tx = async (sql, params = [], opts) => {
    record(sql, params, opts);
    return client.query(sql, params);
  };
  try {
    await tx('BEGIN');
    await tx(`SELECT set_config('app.user_id', $1, true)`, [String(userId ?? '')]);
    const result = await work(tx);
    await tx('COMMIT');
    return result;
  } catch (err) {
    await tx('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, transaction, requestContext };
