# 6. Concept map: where each course topic appears

Use this in the viva when asked "where did you use X?". Each row gives the file and the object name to open, plus a way to **show** it working.

## Data modelling

| Concept | Where | How to show it |
|---|---|---|
| ER modelling, Crow's Foot | `database/erd.mmd`, Milestone 1 `erd.png` | Open the ERD |
| Cardinality & participation | [02-database-design.md](02-database-design.md#relationships-cardinality-and-participation) | NOT NULL FK = mandatory, nullable FK = optional |
| Specialisation / generalisation (IS-A), disjoint + total | `celestial_body` + 4 subtype tables; triggers `trg_*_matches_body`, `trg_body_has_subtype` | `db:test` Rule 3 lines |
| M:N relationship → junction table | `project_body` | Project Detail screen |
| Weak-ish dependency (subtype keyed by parent PK) | `star.body_id` is PK **and** FK | `01_schema.sql` |
| Derived attributes (not stored) | `fn_bh_class`, `fn_schwarzschild_radius_km`, `v_star_details.distance_ly` | Body Detail of M87*, "Derived values" box |

## Relational model & normalisation

| Concept | Where |
|---|---|
| Primary keys, surrogate (IDENTITY) vs natural (UNIQUE) keys | every table in `01_schema.sql` |
| Composite primary key | `project_body (project_id, body_id)` |
| Candidate keys | `app_user.username`, `app_user.email` |
| 1NF: flat CSV → separate star and planet tables | `database/data/build_seed.py` (`hosts` dict) |
| 2NF | `project_body.added_on` depends on the whole key |
| 3NF fix: removing a transitive dependency | `black_hole` no longer stores `bh_class` (see "Changes since Milestone 1") |
| Update anomaly avoided | names are never copied into `observation` or `exoplanet`; views join them |

## DDL and constraints

| Concept | Where |
|---|---|
| CREATE TABLE, data types (NUMERIC, TIMESTAMPTZ, JSONB, BOOLEAN) | `01_schema.sql` |
| NOT NULL, DEFAULT | e.g. `celestial_body.is_active DEFAULT TRUE`, `project.status DEFAULT 'planning'` |
| CHECK (26 of them) | e.g. `chk_planet_ecc`, `chk_user_role` |
| UNIQUE, multi-column UNIQUE | `uq_body_name`, `uq_project_owner_title` |
| FOREIGN KEY with CASCADE / RESTRICT / SET NULL | table in [02](02-database-design.md#foreign-keys-and-what-happens-on-delete); demo: delete Hubble (RESTRICT) vs SuperWASP (SET NULL) |
| Indexes, including an expression index | bottom of `01_schema.sql` (`idx_body_name_lower`) |
| Extensions | `CREATE EXTENSION pgcrypto` |

## SQL queries (DML)

| Concept | Where (screen → file) |
|---|---|
| INSERT … RETURNING | Projects (`routes/projects.js`), Facilities |
| UPDATE with ownership in WHERE | Observations, Project Detail |
| DELETE, DELETE … USING (join in a delete) | Project Detail, remove body |
| INNER JOIN | `v_observation_log`, `v_exoplanet_details` |
| LEFT JOIN (keep unmatched rows) | `v_star_details` (stars with 0 planets), `v_body_overview` |
| SELF-JOIN | Body Detail, sibling planets (`exoplanet e1 JOIN exoplanet e2`); `v_body_overview` joins `celestial_body` to itself |
| UNION ALL | Body Detail of a galaxy, member list |
| GROUP BY + aggregates (COUNT, AVG, MIN, MAX) | Dashboard, Reports |
| HAVING | Report "Stars hosting 3+ planets" |
| Aggregate FILTER | Dashboard, report "Discoveries per year" |
| STRING_AGG | Report "Stars hosting 3+ planets" |
| ROLLUP | Report "Observations per researcher" |
| Subquery: scalar | Dashboard totals, `v_galaxy_details` |
| Subquery: correlated | Report "Largest planet in each system"; Users screen counts |
| EXISTS / NOT EXISTS | Report "Never observed"; trigger `trgfn_body_soft_delete` |
| CTE (WITH) | Report "Habitable zone" |
| Window functions: COUNT(*) OVER (), RANK() OVER, SUM() OVER () | Catalogue paging, report "Facilities ranked", report "Size classes" |
| CASE expressions | `v_exoplanet_details.size_class`, `v_body_overview.summary` |
| LIKE / pattern search, LIMIT/OFFSET paging | Catalogue |
| Optional-filter pattern `($1 IS NULL OR col = $1)` | Catalogue, Observations |

## Views, functions, procedures, triggers

| Concept | Where |
|---|---|
| Views (8) | `05_views.sql` |
| SQL and PL/pgSQL functions; IMMUTABLE vs STABLE | `02_functions.sql` |
| Table-returning function (`RETURNS TABLE`) | `fn_authenticate` |
| Stored procedures with INOUT parameters, called with CALL | `03_procedures.sql`, used by Add Body and Record Observation |
| RAISE EXCEPTION with ERRCODE | `sp_assert_can_edit` |
| BEFORE triggers (validate, cancel with RETURN NULL) | `trg_body_soft_delete`, `trg_observation_validate` |
| AFTER triggers (audit) | `trg_audit_*` |
| Deferred constraint trigger | `trg_body_has_subtype` |
| Trigger arguments (TG_ARGV), TG_OP, TG_TABLE_NAME | `trgfn_audit`, `trgfn_subtype_matches_body` |

## Transactions and concurrency

| Concept | Where |
|---|---|
| BEGIN / COMMIT / ROLLBACK | `server/src/db.js` → `transaction()` |
| Atomicity (all or nothing) | Edit Body: 2 UPDATEs; a CHECK failure in the second undoes the first |
| Atomicity inside one CALL | `sp_add_*` insert supertype + subtype |
| Whole-file atomicity | `07_seed.sql` wrapped in BEGIN … COMMIT |
| Row locking | `SELECT ... FOR UPDATE` in Edit Body |
| Deferred checking at commit | `trg_body_has_subtype` |
| Transaction-local settings | `set_config('app.user_id', ..., true)` |

## Security

| Concept | Where |
|---|---|
| SQL injection prevention (parameterised queries) | every query in `server/src/routes/*` uses `$1…` |
| Password hashing (bcrypt with salt) | `fn_register_user`, `fn_authenticate` |
| Least privilege, GRANT / REVOKE | `06_roles.sql`; `db:test` "permission denied" lines |
| SECURITY DEFINER | `trgfn_audit`, `fn_authenticate`, `fn_register_user` |
| Column-level privileges | `06_roles.sql`: `app_user` without `password_hash` |
| Role-based access control (app level) | `server/src/auth.js` `requireRole` |
| Defence in depth | role checked by API **and** by procedures and `trg_access_*` triggers |
| Audit trail | `activity_log` + Activity Log screen |

## Application connectivity

| Concept | Where |
|---|---|
| Connecting an app to PostgreSQL (driver, connection string, pool) | `server/src/db.js` |
| Mapping DB errors to user messages | `server/src/index.js`, error handler |
| CRUD through a REST API | `server/src/routes/*` |
