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
* **Why a trigger, not a CHECK:** CHECK constraints cannot call `now()` reliably or read other tables.

### 6. `trg_audit_*` (10 triggers, one function `trgfn_audit`)
* **When:** AFTER INSERT OR UPDATE OR DELETE on celestial_body, star, exoplanet, galaxy, black_hole, observation, facility, project, project_body, app_user
* **What:** writes one row to `activity_log`: table, operation, record id, **who** (`fn_current_app_user()`), when, and the row before and after as JSONB. Password hashes are removed first. UPDATEs that changed nothing are skipped.
* **`SECURITY DEFINER`:** the function runs with its *owner's* privileges. The app role may only `SELECT` from activity_log, so the app cannot forge or erase entries, but the trigger can still write them.
* **`TG_ARGV[0]`:** each trigger passes its table's PK column name, so one function works for every table.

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
* It gets `SELECT, INSERT, UPDATE, DELETE` on business tables, `SELECT` on views, `USAGE` on sequences (for IDENTITY columns), and `EXECUTE` on functions and procedures.
* On `activity_log` it gets **SELECT only**.
* It cannot `DROP`, `ALTER` or `TRUNCATE` anything. `db:test` proves both points (`permission denied for table activity_log`, `must be owner of table observation`).
