// =====================================================================
// npm run test:api
//
// Checks the Express API end to end: login, permissions and error
// handling. It starts the app on a free port and calls it over HTTP, the
// same way the React front end does. PostgreSQL must be running and
// loaded (npm run db:setup).
//
// The tests create a few throw-away users (named apitest_*) and delete
// them again at the end; the activity log will show those changes.
// =====================================================================
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const app = require('../src/index');
const { pool } = require('../src/db');

let base;
let passed = 0;
let failed = 0;

async function call(method, path, { token, body, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body),
  });
  let json = {};
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, ...json };
}

async function test(name, fn) {
  try {
    const detail = await fn();
    passed++;
    console.log(`PASS  ${name}${detail ? `\n      ${detail}` : ''}\n`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${name}\n      ${err.message}\n`);
  }
}

function expectStatus(r, status) {
  if (r.status !== status) throw new Error(`expected HTTP ${status}, got ${r.status}: ${r.error || JSON.stringify(r.data)}`);
}

async function login(username, password) {
  const r = await call('POST', '/api/auth/login', { body: { username, password } });
  expectStatus(r, 200);
  return r.data.token;
}

async function main() {
  const server = app.listen(0);
  await new Promise((ok) => server.once('listening', ok));
  base = `http://localhost:${server.address().port}`;
  console.log('Celestial Body Database: API checks\n');

  const adminToken = await login('admin', 'admin123');
  const studentToken = await login('nawail', 'student123');
  const created = [];   // user ids to delete at the end

  await test('Requests without a token are refused (401)', async () => {
    expectStatus(await call('GET', '/api/bodies'), 401);
  });

  await test('Wrong password is refused (401)', async () => {
    expectStatus(await call('POST', '/api/auth/login', { body: { username: 'admin', password: 'nope' } }), 401);
  });

  await test('Passwords never appear in the SQL log sent to the browser', async () => {
    const r = await call('POST', '/api/auth/login', { body: { username: 'admin', password: 'admin123' } });
    expectStatus(r, 200);
    const sent = JSON.stringify(r.sql);
    if (sent.includes('admin123')) throw new Error('login SQL log contains the password');
    const reg = await call('POST', '/api/auth/register', {
      body: { username: 'apitest_student', email: 'apitest_student@x.test', password: 'secret-pass-1' },
    });
    expectStatus(reg, 201);
    created.push(reg.data.user.user_id);
    if (JSON.stringify(reg.sql).includes('secret-pass-1')) throw new Error('register SQL log contains the password');
    return `logged params: ${JSON.stringify(r.sql[0].params)}`;
  });

  await test('Login is rate limited after 5 wrong passwords (429)', async () => {
    const body = { username: 'apitest_nobody', password: 'wrong' };
    for (let i = 0; i < 5; i++) expectStatus(await call('POST', '/api/auth/login', { body }), 401);
    expectStatus(await call('POST', '/api/auth/login', { body }), 429);
  });

  await test('A student cannot add a body (403)', async () => {
    const r = await call('POST', '/api/bodies', {
      token: studentToken,
      body: { body_type: 'galaxy', name: 'Apitest Galaxy', morphology: 'spiral' },
    });
    expectStatus(r, 403);
  });

  await test('A student cannot open the admin user list (403)', async () => {
    expectStatus(await call('GET', '/api/users', { token: studentToken }), 403);
  });

  await test('A role change applies at once, without logging in again', async () => {
    const u = await call('POST', '/api/users', {
      token: adminToken,
      body: { username: 'apitest_res', email: 'apitest_res@x.test', password: 'secret-pass-2', role: 'researcher' },
    });
    expectStatus(u, 201);
    created.push(u.data.user_id);
    if (JSON.stringify(u.sql).includes('secret-pass-2')) throw new Error('create-user SQL log contains the password');
    const token = await login('apitest_res', 'secret-pass-2');
    expectStatus(await call('GET', '/api/bodies/options?type=galaxy', { token }), 200);
    expectStatus(await call('PATCH', `/api/users/${u.data.user_id}/role`, { token: adminToken, body: { role: 'student' } }), 200);
    const r = await call('POST', '/api/bodies', {
      token,
      body: { body_type: 'galaxy', name: 'Apitest Galaxy', morphology: 'spiral' },
    });
    expectStatus(r, 403);
    return 'the same token was refused right after the demotion';
  });

  await test('A deleted user\'s token stops working (401)', async () => {
    const id = created[created.length - 1];
    const token = await login('apitest_res', 'secret-pass-2');
    expectStatus(await call('DELETE', `/api/users/${id}`, { token: adminToken }), 200);
    created.pop();
    expectStatus(await call('GET', '/api/dashboard', { token }), 401);
  });

  await test('Malformed JSON gives 400, not 500', async () => {
    expectStatus(await call('POST', '/api/projects', { token: adminToken, raw: '{"title": ' }), 400);
  });

  await test('A badly formatted date gives 400, not 500', async () => {
    const body = (await pool.query(`SELECT body_id FROM celestial_body WHERE is_active LIMIT 1`)).rows[0];
    const fac = (await pool.query(`SELECT facility_id FROM facility LIMIT 1`)).rows[0];
    const r = await call('POST', '/api/observations', {
      token: adminToken,
      body: { body_id: body.body_id, facility_id: fac.facility_id, observed_at: 'not-a-date', wavelength_band: 'optical' },
    });
    expectStatus(r, 400);
    return r.error;
  });

  await test('Text that is too long gives 400, not 500', async () => {
    const r = await call('POST', '/api/bodies', {
      token: adminToken,
      body: { body_type: 'galaxy', name: 'x'.repeat(101), morphology: 'spiral' },
    });
    expectStatus(r, 400);
    return r.error;
  });

  await test('An unknown body gives 404', async () => {
    expectStatus(await call('GET', '/api/bodies/999999', { token: adminToken }), 404);
    expectStatus(await call('PUT', '/api/bodies/999999', { token: adminToken, body: { name: 'x' } }), 404);
  });

  await test('An admin cannot demote themselves (400)', async () => {
    const me = await call('GET', '/api/auth/me', { token: adminToken });
    expectStatus(await call('PATCH', `/api/users/${me.data.user_id}/role`, { token: adminToken, body: { role: 'student' } }), 400);
  });

  // clean up
  for (const id of created) await call('DELETE', `/api/users/${id}`, { token: adminToken });

  console.log(`${passed} passed, ${failed} failed`);
  server.close();
  await pool.end();
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
