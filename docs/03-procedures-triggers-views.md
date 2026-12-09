# 3. Functions, stored procedures, triggers and views

Files: [`02_functions.sql`](../database/02_functions.sql), [`03_procedures.sql`](../database/03_procedures.sql), [`04_triggers.sql`](../database/04_triggers.sql), [`05_views.sql`](../database/05_views.sql), [`06_roles.sql`](../database/06_roles.sql)

## Function vs procedure vs trigger vs view

| | Called how | Returns | Typical use here |
|---|---|---|---|
| **Function** | Inside SQL: `SELECT fn_x(...)` | A value or a table | Calculations, login check |
| **Stored procedure** | `CALL sp_x(...)` | Nothing, but `INOUT` parameters hand values back | Multi-step writes that must succeed or fail together |
| **Trigger** | Never called. The database fires it on INSERT, UPDATE or DELETE | n/a | Rules that must hold no matter who writes the data |
| **View** | `SELECT ... FROM v_x` like a table | Rows | Hide long joins; compute derived columns |

## Functions (`02_functions.sql`)

| Function | What it does | Used by |
|---|---|---|
| `fn_bh_class(mass)` | `'stellar'` if < 100, `'intermediate'` if < 100 000, else `'supermassive'`. Marked **IMMUTABLE** (same input, same output) | `v_black_hole_details`, `v_body_overview` |
| `fn_schwarzschild_radius_km(mass)` | Event-horizon radius = 2.953 km × mass | `v_black_hole_details` |
| `fn_register_user(username, email, password, role, institution)` | Checks password length, then stores `crypt(password, gen_salt('bf'))`, a **bcrypt hash** from the `pgcrypto` extension. Returns the new `user_id` | Register screen, Users screen, seed |
| `fn_authenticate(username, password)` | `RETURNS TABLE`. Returns the user only if `crypt(entered, stored_hash) = stored_hash`. bcrypt re-hashes the attempt using the salt saved inside the stored hash | Login |
| `fn_can_edit_catalog(user_id)` | TRUE for admin and researcher (Rule 2) | `sp_assert_can_edit` |
| `fn_current_app_user()` | Reads the session setting `app.user_id` that the API sets in each write transaction. Lets triggers know *which app user* made a change, even though the database login is always `celestial_app` | audit trigger |

## Stored procedures (`03_procedures.sql`)

**Why procedures?** Adding a star is two INSERTs: first `celestial_body`, then `star`. They must succeed or fail **together** (atomicity). A procedure packages both, and the app makes one `CALL`. Every procedure also **re-checks the business rules inside the database**, so the rules hold even for someone using psql directly. The API checks too; this is called *defence in depth*.

| Procedure | Steps | Rules |
|---|---|---|
| `sp_assert_can_edit(user)` | Raises `insufficient_privilege` unless admin/researcher | 2 |
| `sp_add_galaxy(user, name, morphology, redshift, distance, diameter, magnitude, INOUT body_id)` | role check → INSERT celestial_body `RETURNING body_id` → INSERT galaxy | 2, 3 |
| `sp_add_star(user, name, galaxy_id, spectral_type, temp, mass, radius, distance, INOUT body_id)` | same pattern | 2, 3, 6 |
| `sp_add_exoplanet(user, name, host_star_id, facility_id, method, year, period, sma, ecc, radius, mass, INOUT body_id)` | role check → **host star must exist and be active** → two INSERTs | 2, 3, 5, 7 |
| `sp_add_black_hole(user, name, galaxy_id, mass, spin, INOUT body_id)` | same pattern | 2, 3 |
| `sp_record_observation(user, body, facility, observed_at, band, notes, INOUT observation_id)` | role check → INSERT (the validation trigger then fires) | 2, 10 |
| `sp_add_body_to_project(user, project, body)` | project exists → caller is owner or admin → body is active → not already in project → INSERT | 12, 13 |

**INOUT parameters.** `CALL sp_add_star(..., NULL)` returns one row with `p_body_id` filled in. The API reads `result.rows[0].p_body_id` and redirects to the new body's page.

The seed file (`07_seed.sql`) loads data **through these same procedures**, so the sample data passed the same rules as data typed into the app.

## Triggers (`04_triggers.sql`)

### 1. `trg_star_matches_body`, `trg_exoplanet_matches_body`, `trg_black_hole_matches_body`, `trg_galaxy_matches_body`
* **When:** BEFORE INSERT on each subtype table (and if `body_id` is updated)
* **What:** looks up the body's `body_type` and compares it with the table name (`TG_TABLE_NAME`). One function serves all four tables.
* **Why:** makes the specialisation **disjoint**. A body whose type is `galaxy` cannot get a `star` row.

### 2. `trg_body_has_subtype` (deferred constraint trigger)
* **When:** AFTER INSERT on celestial_body, `DEFERRABLE INITIALLY DEFERRED`, so it runs at **COMMIT**, not straight away.
* **What:** checks that the matching subtype row exists. If not, the commit fails and everything rolls back.
* **Why:** makes the specialisation **total**. It must be deferred because, at the moment the supertype row is inserted, the subtype row cannot exist yet (it references the supertype). Checking at commit lets both inserts finish first.

### 3. `trg_body_type_locked`
* **When:** BEFORE UPDATE OF body_type on celestial_body
* **What:** rejects any change of type. Turning a star into a galaxy would leave a mismatched subtype row.

### 4. `trg_body_soft_delete` (Rule 11)
* **When:** BEFORE DELETE on celestial_body
* **What:** if the body is a galaxy, a star that hosts planets, or has any observations, it runs `UPDATE ... SET is_active = FALSE` and **`RETURN NULL`**, which tells PostgreSQL to skip deleting that row. Otherwise it returns `OLD` and the delete goes ahead (cascading to the subtype row and project links).
* **How the app knows:** `DELETE` reports `rowCount = 0` when the trigger cancelled it, so the API answers "deactivated" instead of "deleted".
* **Why soft delete:** history (observations, planets) stays meaningful. Admins can restore the body.

### 5. `trg_observation_validate`
* **When:** BEFORE INSERT OR UPDATE on observation
* **What:** rejects observations dated in the future, of inactive bodies, or at a facility before its `operational_since` year (for example, JWST in 2010).
* **Inactive bodies are checked only on INSERT, or when an UPDATE moves the observation to a different body.** An old observation of a body that is deactivated later can still be corrected (for example, its notes).
* **Why a trigger, not a CHECK:** CHECK constraints cannot call `now()` reliably or read other tables.

### 6. `trg_audit_*` (10 triggers, one function `trgfn_audit`)
* **When:** AFTER INSERT OR UPDATE OR DELETE on celestial_body, star, exoplanet, galaxy, black_hole, observation, facility, project, project_body, app_user
* **What:** writes one row to `activity_log`: table, operation, record id, **who** (`fn_current_app_user()`), when, and the row before and after as JSONB. Password hashes are removed first. UPDATEs that changed nothing are skipped.
* **`SECURITY DEFINER`:** the function runs with its *owner's* privileges. The app role may only `SELECT` from activity_log, so the app cannot forge or erase entries, but the trigger can still write them.
* **`TG_ARGV[0]`:** each trigger passes its table's PK column name, so one function works for every table.

### 7. `trg_access_*` (10 triggers, one function `trgfn_check_access`)
* **When:** BEFORE INSERT OR UPDATE OR DELETE on the same 10 tables as the audit triggers.
* **Why:** the app uses one database login (`celestial_app`) for every user, so table privileges alone cannot tell a student from an admin. The API states who is acting with `set_config('app.user_id', ...)` in every write transaction (procedures do the same through `sp_set_actor`). These triggers then check **each row** against that user's role:
  * catalogue tables need an admin or researcher (Rule 2); `facility` needs an admin;
  * `observation`: admin or researcher, recorded under your own id, changed only by its observer or an admin;
  * `project` / `project_body`: you create projects for yourself (Rule 12), and only the owner or an admin changes them (Rule 13);
  * `app_user`: sign-up (no acting user) may only create a **student**; everything else needs an admin.
* **Skipped when:** the session is not `celestial_app` (the database owner loading the seed), or `pg_trigger_depth() > 1`. That is a row changed by another trigger or by `ON DELETE CASCADE`, and the statement that started it was already checked.
* **Name order matters:** PostgreSQL fires BEFORE triggers on a table in alphabetical order, so `trg_access_*` runs before `trg_body_soft_delete` and the `*_matches_body` triggers. A student's DELETE is refused before the soft-delete trigger could deactivate anything.
* **What it does not do:** the database trusts the API to report *who* is acting, just as the procedures trust their `p_user_id` argument. What it no longer trusts is the API's checks of *what that user may do*.

### 8. `trg_parent_active_*` (3 triggers, one function `trgfn_parent_must_be_active`)
* **When:** BEFORE INSERT, or UPDATE of the link column, on `exoplanet` (`host_star_id`), `star` and `black_hole` (`galaxy_id`).
* **What:** nothing new can be linked to an inactive body. A new or moved planet needs an active host star, and a new or moved star or black hole needs an active galaxy. Existing links are left alone, so editing other fields of an old record still works.

### 9. `trg_keep_one_admin`
* **When:** BEFORE UPDATE OF role OR DELETE on `app_user`, for every session.
* **What:** refuses to delete or demote the last admin. It first locks the admin rows (`FOR UPDATE`), so two admins demoting each other at the same moment cannot both succeed.

## Views (`05_views.sql`)

| View | Shows | SQL ideas inside |
|---|---|---|
| `v_body_overview` | One row per body with a one-line summary and observation count (Catalogue screen) | LEFT JOIN to all four subtypes (only one matches), CASE, scalar subquery, self-join to get host star / galaxy names |
| `v_star_details` | Star + galaxy name + planet count + distance in light years | LEFT JOIN + GROUP BY + COUNT (0 for stars without planets), arithmetic column |
| `v_exoplanet_details` | Planet + host star + facility + size class | INNER JOIN (host is mandatory), LEFT JOIN (facility optional), CASE |
| `v_black_hole_details` | Black hole + derived class + event-horizon radius | Function calls for derived attributes (3NF) |
| `v_galaxy_details` | Galaxy + number of member stars and black holes | Scalar subqueries |
| `v_observation_log` | Observations with names instead of ids | 3 INNER JOINs |
| `v_project_summary` | Project + owner name + body count | LEFT JOIN + GROUP BY (grouping by the PK lets us select other project columns) |
| `v_facility_stats` | Facility + discoveries + observations | Scalar subqueries |

## Roles and privileges (`06_roles.sql`)

* The app connects as **`celestial_app`**, never as the `postgres` superuser (principle of **least privilege**).
* It gets `SELECT, INSERT, UPDATE, DELETE` on the catalogue, observation, facility and project tables, `SELECT` on views, `USAGE` on sequences (for IDENTITY columns), and `EXECUTE` on functions and procedures. Which **rows** a given user may change is then decided by the `trg_access_*` triggers.
* On `app_user` the privileges are **column-level**. The app may `SELECT` every column except `password_hash`, `UPDATE` only `role`, and `DELETE`. It has no `INSERT`: users are created only through `fn_register_user`, and passwords are checked only by `fn_authenticate`. Both functions are `SECURITY DEFINER`.
* On `activity_log` it gets **SELECT only**.
* It cannot `DROP`, `ALTER` or `TRUNCATE` anything. `db:test` proves these points (`permission denied for table activity_log`, `permission denied for table app_user`, `must be owner of table observation`).
