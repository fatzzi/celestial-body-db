// =====================================================================
// npm run db:test
//
// Proves each business rule, constraint, trigger and procedure works,
// by trying things that SHOULD succeed and things that SHOULD fail.
// Every test runs inside a transaction that is rolled back, so the data
// is left unchanged. Connects as the limited app role (celestial_app).
//
// Good to run live in the viva: each line names the rule and the
// database feature that enforces it.
// =====================================================================
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const { Client } = require('pg');

const client = new Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

let passed = 0;
let failed = 0;

const one = async (sql, params) => (await client.query(sql, params)).rows[0];
// Says which app user is acting in the current transaction, exactly as the
// API does (server/src/db.js). The trg_access_* triggers check this user.
const asUser = (userId) => client.query(`SELECT set_config('app.user_id', $1, true)`, [String(userId)]);
const id = async (table, col, where, val) =>
  (await one(`SELECT ${col} AS id FROM ${table} WHERE ${where} = $1`, [val])).id;

// Runs fn inside BEGIN ... ROLLBACK. expectError: substring of the error we expect.
async function test(name, feature, fn, expectError) {
  await client.query('BEGIN');
  let outcome;
  try {
    const detail = await fn();
    if (expectError) outcome = [false, `expected an error containing "${expectError}" but it succeeded`];
    else outcome = [true, detail || ''];
  } catch (err) {
    if (expectError && err.message.toLowerCase().includes(expectError.toLowerCase()))
      outcome = [true, `rejected: ${err.message}`];
    else outcome = [false, `unexpected error: ${err.message}`];
  }
  await client.query('ROLLBACK').catch(() => {});
  const [ok, detail] = outcome;
  ok ? passed++ : failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      [${feature}] ${detail}\n`);
}

async function main() {
  await client.connect();

  const admin = await id('app_user', 'user_id', 'username', 'admin');
  const researcher = await id('app_user', 'user_id', 'username', 'fatima');
  const student = await id('app_user', 'user_id', 'username', 'nawail');
  const milkyWay = await id('celestial_body', 'body_id', 'name', 'Milky Way');
  const proxima = await id('celestial_body', 'body_id', 'name', 'Proxima Cen');
  const jwst = await id('facility', 'facility_id', 'name', 'James Webb Space Telescope (JWST)');
  const hinaProject = await id('project', 'project_id', 'title', 'Black hole mass ladder');

  console.log('Celestial Body Database: rule checks\n');

  await test('Rule 1: role must be admin, researcher or student', 'CHECK constraint chk_user_role',
    async () => { await asUser(admin); await client.query(`SELECT fn_register_user('zed', 'zed@x.test', 'secret1', 'superuser')`); },
    'chk_user_role');

  await test('Passwords are stored hashed and login works', 'fn_register_user + pgcrypto crypt()',
    async () => {
      await client.query(`SELECT fn_register_user('zed', 'zed@x.test', 'secret1', 'student')`);
      const ok = await one(`SELECT COUNT(*)::int AS n FROM fn_authenticate('zed', 'secret1')`);
      const bad = await one(`SELECT COUNT(*)::int AS n FROM fn_authenticate('zed', 'wrong')`);
      if (ok.n !== 1 || bad.n !== 0) throw new Error('authentication did not behave correctly');
      return 'right password 1 row, wrong password 0 rows';
    });

  await test('Least privilege: the app role cannot read password hashes', 'column-level GRANT SELECT on app_user (06_roles.sql)',
    () => client.query(`SELECT password_hash FROM app_user`), 'permission denied');

  await test('Least privilege: the app role cannot overwrite a password hash', 'GRANT UPDATE (role) only',
    async () => { await asUser(admin); await client.query(`UPDATE app_user SET password_hash = 'x' WHERE user_id = $1`, [student]); },
    'permission denied');

  await test('Self sign-up cannot create an admin', 'trigger trg_access_app_user',
    () => client.query(`SELECT fn_register_user('sneaky', 'sneaky@x.test', 'secret1', 'admin')`), 'only create student');

  await test('A student cannot change roles directly in the database', 'trigger trg_access_app_user',
    async () => { await asUser(student); await client.query(`UPDATE app_user SET role = 'admin' WHERE user_id = $1`, [student]); },
    'Only admins');

  await test('The last admin cannot be demoted', 'trigger trg_keep_one_admin',
    async () => { await asUser(admin); await client.query(`UPDATE app_user SET role = 'student' WHERE user_id = $1`, [admin]); },
    'At least one admin');

  await test('Rule 2: a student cannot add a star', 'procedure sp_add_star -> sp_assert_can_edit',
    () => client.query(`CALL sp_add_star($1, 'Test Star', $2, 'G2V', 5800, 1, 1, 10, NULL)`, [student, milkyWay]),
    'Only admins and researchers');

  await test('Rule 2: a researcher can add a star (supertype + subtype in one call)', 'procedure sp_add_star',
    async () => {
      const r = await one(`CALL sp_add_star($1, 'Test Star', $2, 'G2V', 5800, 1, 1, 10, NULL)`, [researcher, milkyWay]);
      const s = await one(`SELECT b.body_type, s.spectral_type FROM celestial_body b JOIN star s USING (body_id) WHERE body_id = $1`, [r.p_body_id]);
      return `new body_id ${r.p_body_id} is a ${s.body_type} with spectral type ${s.spectral_type}`;
    });

  await test('Rule 2: a student cannot edit the catalogue directly in the database', 'trigger trg_access_star',
    async () => { await asUser(student); await client.query(`UPDATE star SET spectral_type = 'X' WHERE body_id = $1`, [proxima]); },
    'Only admins and researchers');

  await test('Rule 3 (disjoint): a galaxy body cannot get a STAR row', 'BEFORE INSERT trigger trg_star_matches_body',
    async () => asUser(admin).then(() => client.query(`INSERT INTO star (body_id, spectral_type) VALUES ($1, 'G2V')`, [milkyWay])), 'cannot have a star record');

  await test('Rule 3 (total): a body without its subtype row is rejected at COMMIT', 'DEFERRED constraint trigger trg_body_has_subtype',
    async () => {
      await asUser(admin);
      await client.query(`INSERT INTO celestial_body (name, body_type) VALUES ('Lonely Body', 'star')`);
      await client.query('COMMIT');   // the deferred check runs here
    }, 'has no star record');

  await test('Rule 3: the type of a body cannot be changed', 'BEFORE UPDATE trigger trg_body_type_locked',
    async () => { await asUser(admin); await client.query(`UPDATE celestial_body SET body_type = 'galaxy' WHERE body_id = $1`, [proxima]); },
    'cannot be changed');

  await test('Rule 4: body names are unique', 'UNIQUE constraint uq_body_name',
    () => client.query(`CALL sp_add_star($1, 'Proxima Cen', $2, 'M5V', 3000, 0.1, 0.1, 1.3, NULL)`, [admin, milkyWay]), 'uq_body_name');

  await test('Rule 5: an exoplanet must have a host star', 'NOT NULL foreign key host_star_id',
    async () => {
      await asUser(admin);
      await client.query(`INSERT INTO celestial_body (name, body_type) VALUES ('Rogue', 'exoplanet')`);
      await client.query(`INSERT INTO exoplanet (body_id) SELECT body_id FROM celestial_body WHERE name = 'Rogue'`);
    }, 'null value in column "host_star_id"');

  await test('Rule 8: eccentricity must be between 0 and 1', 'CHECK constraint chk_planet_ecc',
    () => client.query(`CALL sp_add_exoplanet($1, 'Odd Planet', $2, NULL, 'Transit', 2025, 10, 0.1, 1.5, 1, 1, NULL)`, [admin, proxima]),
    'chk_planet_ecc');

  await test('Rule 8: stellar mass must be positive', 'CHECK constraint chk_star_mass',
    () => client.query(`CALL sp_add_star($1, 'Negative Star', NULL, 'G2V', 5800, -1, 1, 10, NULL)`, [admin]), 'chk_star_mass');

  await test('Rule 9: black hole class is derived from mass', 'functions fn_bh_class / fn_schwarzschild_radius_km in view v_black_hole_details',
    async () => {
      const rows = (await client.query(`SELECT name, bh_class, event_horizon_radius_km FROM v_black_hole_details WHERE name IN ('Cygnus X-1', 'HLX-1', 'M87*') ORDER BY mass_solar`)).rows;
      return rows.map((r) => `${r.name} = ${r.bh_class} (Rs ${Number(r.event_horizon_radius_km).toExponential(2)} km)`).join(', ');
    });

  await test('Rule 10: observations cannot be dated in the future', 'BEFORE INSERT trigger trg_observation_validate',
    () => client.query(`CALL sp_record_observation($1, $2, $3, now() + interval '1 day', 'optical', 'x', NULL)`, [researcher, proxima, jwst]),
    'future');

  await test('Rule 10: a facility cannot observe before it existed', 'BEFORE INSERT trigger trg_observation_validate',
    () => client.query(`CALL sp_record_observation($1, $2, $3, '2010-01-01', 'infrared', 'x', NULL)`, [researcher, proxima, jwst]),
    'only started operating in 2022');

  await test('Rule 11: deleting a galaxy only deactivates it', 'BEFORE DELETE trigger trg_body_soft_delete',
    async () => {
      await asUser(admin);
      const del = await client.query('DELETE FROM celestial_body WHERE body_id = $1', [milkyWay]);
      const b = await one('SELECT is_active FROM celestial_body WHERE body_id = $1', [milkyWay]);
      if (del.rowCount !== 0 || b.is_active !== false) throw new Error('galaxy was not soft-deleted');
      return 'DELETE affected 0 rows; the galaxy still exists with is_active = false';
    });

  await test('Rule 11: an unobserved planet is really deleted (cascade to subtype)', 'trigger allows delete + ON DELETE CASCADE',
    async () => {
      const r = await one(`CALL sp_add_exoplanet($1, 'Temp Planet', $2, NULL, 'Transit', 2025, 10, 0.1, 0.1, 1, 1, NULL)`, [admin, proxima]);
      const del = await client.query('DELETE FROM celestial_body WHERE body_id = $1', [r.p_body_id]);
      const left = await one('SELECT COUNT(*)::int AS n FROM exoplanet WHERE body_id = $1', [r.p_body_id]);
      if (del.rowCount !== 1 || left.n !== 0) throw new Error('planet was not removed');
      return 'DELETE affected 1 row and the exoplanet row was removed by CASCADE';
    });

  await test('Rule 10: an old observation stays editable after its body is deactivated', 'trg_observation_validate checks "active" only on insert or body change',
    async () => {
      await asUser(admin);
      const o = await one(`SELECT observation_id, user_id, body_id FROM observation ORDER BY observation_id LIMIT 1`);
      await client.query('UPDATE celestial_body SET is_active = FALSE WHERE body_id = $1', [o.body_id]);
      await asUser(o.user_id);
      await client.query(`UPDATE observation SET notes = 'corrected note' WHERE observation_id = $1`, [o.observation_id]);
      return `observation ${o.observation_id} updated although body ${o.body_id} is inactive`;
    });

  await test('Rule 11: a new star cannot be placed in an inactive galaxy', 'trigger trg_parent_active_star',
    async () => {
      await asUser(admin);
      await client.query('UPDATE celestial_body SET is_active = FALSE WHERE body_id = $1', [milkyWay]);
      await client.query(`CALL sp_add_star($1, 'Late Star', $2, 'G2V', 5800, 1, 1, 10, NULL)`, [admin, milkyWay]);
    }, 'is inactive');

  await test('Rule 11: a planet cannot be moved to an inactive host star', 'trigger trg_parent_active_exoplanet',
    async () => {
      await asUser(admin);
      const other = await one(`SELECT body_id FROM exoplanet WHERE host_star_id <> $1 LIMIT 1`, [proxima]);
      await client.query('UPDATE celestial_body SET is_active = FALSE WHERE body_id = $1', [proxima]);
      await client.query('UPDATE exoplanet SET host_star_id = $1 WHERE body_id = $2', [proxima, other.body_id]);
    }, 'is inactive');

  await test('Rule 13: a student cannot change another user\'s project directly in the database', 'trigger trg_access_project',
    async () => { await asUser(student); await client.query(`UPDATE project SET title = 'mine now' WHERE project_id = $1`, [hinaProject]); },
    'Only the project owner');

  await test('Rule 13: only the owner (or admin) can change a project', 'procedure sp_add_body_to_project',
    () => client.query('CALL sp_add_body_to_project($1, $2, $3)', [student, hinaProject, proxima]), 'Only the project owner');

  await test('Rule 12: a body cannot be added to the same project twice', 'composite PRIMARY KEY on project_body + procedure check',
    async () => {
      const bh = await id('celestial_body', 'body_id', 'name', 'Cygnus X-1');
      await client.query('CALL sp_add_body_to_project($1, $2, $3)', [admin, hinaProject, bh]);
    }, 'already in the project');

  await test('Audit trail records who changed what', 'AFTER trigger trgfn_audit (SECURITY DEFINER) + set_config',
    async () => {
      await client.query(`SELECT set_config('app.user_id', $1, true)`, [String(researcher)]);
      await client.query(`UPDATE star SET spectral_type = 'M5.5V' WHERE body_id = $1`, [proxima]);
      const log = await one(`SELECT l.operation, l.table_name, u.username, l.old_data->>'spectral_type' AS before, l.new_data->>'spectral_type' AS after
                             FROM activity_log l JOIN app_user u ON u.user_id = l.changed_by ORDER BY log_id DESC LIMIT 1`);
      return `${log.operation} on ${log.table_name} by ${log.username}: ${log.before} -> ${log.after}`;
    });

  await test('Least privilege: the app role cannot erase the audit log', 'GRANT SELECT only (06_roles.sql)',
    () => client.query('DELETE FROM activity_log'), 'permission denied');

  await test('Least privilege: the app role cannot drop tables', 'app connects as celestial_app, not the superuser',
    () => client.query('DROP TABLE observation'), 'must be owner');

  console.log(`${passed} passed, ${failed} failed`);
  await client.end();
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
