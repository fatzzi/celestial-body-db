# 2. Database design

Files: [`database/01_schema.sql`](../database/01_schema.sql), [`database/erd.mmd`](../database/erd.mmd)

## Entities

| Entity (table) | What one row is | Key |
|---|---|---|
| `app_user` | A person who logs in (called USER in the ERD; `user` is a reserved word in SQL) | `user_id` |
| `facility` | A telescope, observatory, radio array or survey mission | `facility_id` |
| `celestial_body` | **Supertype**: any body, with the attributes all bodies share | `body_id` |
| `star` | **Subtype**: star-specific attributes | `body_id` (also FK to `celestial_body`) |
| `exoplanet` | **Subtype**: planet-specific attributes | `body_id` (also FK) |
| `black_hole` | **Subtype** | `body_id` (also FK) |
| `galaxy` | **Subtype** | `body_id` (also FK) |
| `observation` | One user observing one body at one facility at one time | `observation_id` |
| `project` | A user's collection of bodies to study | `project_id` |
| `project_body` | **Junction table**: which body is in which project (resolves the M:N) | (`project_id`, `body_id`) |
| `activity_log` | Audit trail, written only by a trigger (implementation table, not a business entity) | `log_id` |

The brief asks for 6–8 entities. We have 6 entity types (USER, FACILITY, CELESTIAL_BODY, OBSERVATION, PROJECT, PROJECT_BODY), and CELESTIAL_BODY is specialised into 4 subtypes. That gives 10 business tables in total.

## Relationships, cardinality and participation

| Relationship | Cardinality | Participation | How it is implemented |
|---|---|---|---|
| CELESTIAL_BODY *is a* STAR / EXOPLANET / BLACK_HOLE / GALAXY | 1 : 0..1 each | **Total and disjoint**: every body is exactly one subtype | Subtype PK = FK to supertype; triggers (see below) |
| GALAXY *contains* STAR | 1 : 0..N | Optional on both sides | `star.galaxy_id` nullable FK |
| GALAXY *contains* BLACK_HOLE | 1 : 0..N | Optional on both sides | `black_hole.galaxy_id` nullable FK |
| STAR *hosts* EXOPLANET | 1 : 0..N | **Mandatory** for the planet | `exoplanet.host_star_id NOT NULL` |
| FACILITY *discovered* EXOPLANET | 0..1 : 0..N | Optional | `exoplanet.discovered_by_facility_id` nullable FK |
| CELESTIAL_BODY *observed in* OBSERVATION | 1 : 0..N | Mandatory for the observation | `observation.body_id NOT NULL` |
| FACILITY *hosts* OBSERVATION | 1 : 0..N | Mandatory for the observation | `observation.facility_id NOT NULL` |
| APP_USER *records* OBSERVATION | 1 : 0..N | Mandatory for the observation | `observation.user_id NOT NULL` |
| APP_USER *owns* PROJECT | 1 : 0..N | Mandatory for the project | `project.owner_id NOT NULL` |
| PROJECT *contains* CELESTIAL_BODY | M : N | Optional on both sides | Junction table `project_body` |

### Why a supertype/subtype design?

All bodies share a name, a type, an active flag and a creation date, and they all appear in observations and projects. But a star has a temperature and a planet has an orbital period. The alternatives were worse:

* **One big table** with every column would be full of NULLs (a galaxy has no orbital period), and the database could not require a planet to have a host star.
* **Four separate tables** with no supertype would need four `observation` tables, or a polymorphic FK the database cannot enforce.

With the supertype, `observation.body_id` and `project_body.body_id` are ordinary foreign keys to **one** table, and each subtype only has the columns that apply to it.

## Changes since Milestone 1

| Change | Why |
|---|---|
| `BLACK_HOLE.bh_class` and `event_horizon_radius` **removed** from the table; now computed by `fn_bh_class(mass)` and `fn_schwarzschild_radius_km(mass)` in view `v_black_hole_details` | Both are fully determined by `mass_solar`, so storing them is a **transitive dependency** (`body_id → mass_solar → bh_class`), which breaks 3NF. Computing them also makes Rule 9 impossible to break. |
| USER renamed to `app_user` | `user` is a reserved word in PostgreSQL |
| `activity_log` added | Audit trail for the triggers demonstration. It is not a business entity. |
| `facility.facility_type` values fixed to 4 options; `exoplanet.discovery_method` fixed to the NASA archive's method names | So CHECK constraints can enforce valid values |
| Galaxy `redshift` may be negative; `distance_mpc` may be 0 | Real data: Andromeda is approaching us (blueshift, z = −0.001) and the Milky Way is 0 Mpc from us |

The final ERD is in [`database/erd.mmd`](../database/erd.mmd). Paste it into https://mermaid.live to export a PNG for the report.

## Relational schema

Underlined = primary key, *italic* = foreign key.

* APP_USER(<u>user_id</u>, username, email, password_hash, role, institution, created_at)
* FACILITY(<u>facility_id</u>, name, facility_type, country, operational_since)
* CELESTIAL_BODY(<u>body_id</u>, name, body_type, is_active, created_at)
* GALAXY(<u>*body_id*</u>, morphology, redshift, distance_mpc, diameter_kpc, apparent_magnitude)
* STAR(<u>*body_id*</u>, *galaxy_id*, spectral_type, effective_temp, stellar_mass, stellar_radius, distance_pc)
* EXOPLANET(<u>*body_id*</u>, *host_star_id*, *discovered_by_facility_id*, discovery_method, discovery_year, orbital_period, semi_major_axis, eccentricity, planet_radius, planet_mass)
* BLACK_HOLE(<u>*body_id*</u>, *galaxy_id*, mass_solar, spin)
* OBSERVATION(<u>observation_id</u>, *body_id*, *facility_id*, *user_id*, observed_at, wavelength_band, notes)
* PROJECT(<u>project_id</u>, *owner_id*, title, description, status, start_date)
* PROJECT_BODY(<u>*project_id*, *body_id*</u>, added_on)
* ACTIVITY_LOG(<u>log_id</u>, table_name, operation, record_id, *changed_by*, changed_at, old_data, new_data)

## Normalisation to 3NF

**The definitions in one line each**

* **1NF:** every column holds one atomic value; no repeating groups.
* **2NF:** 1NF, and no non-key column depends on only *part* of a composite key.
* **3NF:** 2NF, and no non-key column depends on another non-key column (no *transitive* dependency).

### 1NF

* Every column is a single value. A project's bodies are **not** stored as a list inside `project`; each project–body pair is its own row in `project_body`.
* Each table has a primary key, so there are no duplicate rows.
* In the original NASA CSV, star columns repeat on every planet row (one row per planet). We split them: the star is stored once in `star`, and each planet points to it with `host_star_id`. This is exactly the normalisation step from a flat file to related tables (see `database/data/build_seed.py`, the `hosts` dictionary).

### 2NF

2NF only matters for tables with a **composite** primary key. Ours is `project_body (project_id, body_id)`. Its only other column, `added_on`, describes the *pair* (when this body was added to this project), so it depends on the whole key. Every other table has a single-column key, so it is in 2NF automatically once it is in 1NF.

### 3NF

For each table, every non-key column depends on **the key, the whole key, and nothing but the key**.

| Table | Functional dependencies | 3NF? |
|---|---|---|
| app_user | user_id → everything. username and email are also candidate keys (UNIQUE) | Yes |
| facility | facility_id → name, type, country, operational_since | Yes |
| celestial_body | body_id → name, body_type, is_active, created_at | Yes |
| star | body_id → galaxy_id, spectral_type, temp, mass, radius, distance | Yes. Galaxy *name* is **not** stored here; we join to get it, otherwise body_id → galaxy_id → galaxy_name would be transitive. |
| exoplanet | body_id → host_star_id, facility_id, method, year, orbit and size values | Yes. Host star *name* and *distance* are not repeated here; they live in `star` / `celestial_body`. |
| black_hole | body_id → galaxy_id, mass_solar, spin | Yes, **after the Milestone 1 fix**. `mass_solar → bh_class` was a transitive dependency, so class and radius are now computed in a view. |
| galaxy | body_id → morphology, redshift, distance, diameter, magnitude | Yes. Redshift and distance are related physically but not exactly (galaxies have their own motion), so neither determines the other. |
| observation | observation_id → body_id, facility_id, user_id, observed_at, band, notes | Yes. No names copied in. |
| project | project_id → owner_id, title, description, status, start_date | Yes |
| project_body | (project_id, body_id) → added_on | Yes |

**Example of the anomaly we avoided.** Had `black_hole` stored `bh_class`, someone could update the mass of Cygnus X-1 to 5 million solar masses and leave the class as "stellar", which is an **update anomaly**. Computing the class removes that possibility.

## Constraints

### Keys

* **Surrogate keys** (`GENERATED ALWAYS AS IDENTITY`) on every main table: stable, small, and they never change when a name is corrected.
* **Natural keys** are still protected with `UNIQUE`: `celestial_body.name`, `app_user.username`, `app_user.email`, `facility.name`, and `(owner_id, title)` on project.
* **Composite primary key** on `project_body` stops the same body being added twice to a project.

### Foreign keys and what happens on delete

| Foreign key | ON DELETE | Meaning |
|---|---|---|
| subtype `body_id` → celestial_body | CASCADE | Deleting a body deletes its subtype row |
| star / black_hole `galaxy_id` → galaxy | SET NULL | The star stays, galaxy unknown (galaxies are soft-deleted anyway) |
| exoplanet `host_star_id` → star | RESTRICT | Cannot delete a star that has planets |
| exoplanet `discovered_by_facility_id` → facility | SET NULL | Deleting a facility keeps the planet, facility unknown (Rule 7) |
| observation → body / facility / user | RESTRICT | Observation history must be kept |
| project `owner_id` → app_user | CASCADE | Deleting a user deletes their projects |
| project_body → project / body | CASCADE | Links disappear with either side |
| activity_log `changed_by` → app_user | SET NULL | Log stays even if the user is deleted |

### CHECK constraints (26)

| Table | Constraint | Rule |
|---|---|---|
| app_user | `chk_user_role` | role IN (admin, researcher, student) |
| app_user | `chk_user_email` | email looks like `x@y.z` |
| app_user | `chk_user_username` | at least 3 characters |
| facility | `chk_facility_type` | one of 4 types |
| facility | `chk_facility_year` | 1600–2100 |
| celestial_body | `chk_body_type` | one of the 4 subtypes |
| galaxy | `chk_galaxy_morph`, `chk_galaxy_redshift` (> −1), `chk_galaxy_distance` (≥ 0), `chk_galaxy_diameter` (> 0) | valid values |
| star | `chk_star_temp`, `chk_star_mass`, `chk_star_radius`, `chk_star_distance` | all > 0 (Rule 8) |
| exoplanet | `chk_planet_method`, `chk_planet_year` (1989–2100) | valid values |
| exoplanet | `chk_planet_period`, `chk_planet_sma`, `chk_planet_radius`, `chk_planet_mass` | > 0 (Rule 8) |
| exoplanet | `chk_planet_ecc` | 0 ≤ e < 1 (Rule 8) |
| black_hole | `chk_bh_mass` (> 0), `chk_bh_spin` (0–1) | |
| observation | `chk_obs_band` | one of 7 wavelength bands |
| project | `chk_project_status` | planning / active / completed / archived |
| activity_log | (unnamed) operation IN (INSERT, UPDATE, DELETE) | |

**Why some rules are NOT CHECK constraints.** A CHECK can only look at the row being written. "Observation not in the future" needs `now()`, and "facility existed in that year" needs another table, so those are in a **trigger** instead (see [03](03-procedures-triggers-views.md)).

### Indexes

PostgreSQL automatically indexes primary keys and UNIQUE columns, but **not foreign keys**. We added indexes on every FK used in joins (`star.galaxy_id`, `exoplanet.host_star_id`, `observation.body_id`, …), a composite index on `celestial_body(body_type, is_active)` for the catalogue filter, and an **expression index** on `lower(name)` for case-insensitive search.

## Data types worth explaining

| Choice | Why |
|---|---|
| `NUMERIC(p,s)` for physical values | Exact decimal (no floating-point rounding), with precision chosen per value. For example, the Sun's distance is 0.00000485 pc. |
| `TIMESTAMPTZ` for times | Stores an absolute moment; displays in the viewer's time zone |
| `VARCHAR(n)` + CHECK instead of ENUM types | Easy to read and to change; the allowed values are visible in the constraint |
| `JSONB` in activity_log | One log table can hold a snapshot of a row from *any* table |
| `TEXT` for password_hash | bcrypt hashes are 60 characters; the plain password is never stored |
