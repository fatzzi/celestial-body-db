# 1. Project overview

## The problem

People who work with astronomical data move between several separate sites:

* the **NASA Exoplanet Archive** for exoplanets and their host stars,
* **SIMBAD** for identifying objects and finding literature,
* the **NASA/IPAC Extragalactic Database (NED)** for galaxies.

Each one uses its own names and formats, and none lets a user keep a personal log of observations or group objects into a study.

## What our system does

A single relational database (an **OLTP** system: many small reads and writes by many users) that:

1. stores four kinds of celestial body (**stars, exoplanets, black holes, galaxies**) in one consistent schema,
2. is loaded with **real data**: 246 exoplanets and their 133 host stars from the NASA Exoplanet Archive (all planets within 15 parsecs, plus famous systems such as Kepler-452, TRAPPIST-1 and HD 209458), plus hand-entered galaxies, black holes and bright stars,
3. lets **researchers record observations** (who observed what, with which telescope, when, in which wavelength band),
4. lets **students build projects**, which are personal collections of bodies to study,
5. keeps an **audit trail** of every change.

## Users and what they can do

| Role | Can do |
|---|---|
| **Student** | Browse and search the catalogue, view details and reports, create and manage **their own** projects |
| **Researcher** | Everything a student can, plus add, edit and delete bodies, and record, edit and delete **their own** observations |
| **Admin** | Everything, plus manage users and roles, manage facilities, restore deactivated bodies, edit anyone's observations and projects, and read the activity log |

## Business rules

These came from Milestone 1 (rule 9 is now enforced differently; see [02-database-design.md](02-database-design.md#changes-since-milestone-1)). The "Enforced by" column names the database feature responsible. `npm --prefix server run db:test` checks each one live.

| # | Rule | Enforced by |
|---|---|---|
| 1 | Every user has exactly one role: admin, researcher, or student | `CHECK chk_user_role`, `NOT NULL` |
| 2 | Only admins and researchers add or edit bodies and observations; students read and manage their own projects | procedure `sp_assert_can_edit` + triggers `trg_access_*` (database) + `canEditCatalog` middleware (API) |
| 3 | Every body is exactly one of star, exoplanet, black hole or galaxy, and its subtype record must exist | `CHECK chk_body_type`, triggers `trg_*_matches_body` (disjoint), deferred trigger `trg_body_has_subtype` (total), `trg_body_type_locked` |
| 4 | Body names are unique | `UNIQUE uq_body_name` |
| 5 | Every exoplanet has exactly one host star; a star can host many | `exoplanet.host_star_id NOT NULL REFERENCES star` |
| 6 | A star or black hole belongs to at most one galaxy | nullable FK `galaxy_id` |
| 7 | An exoplanet's discovery facility is optional | nullable FK `discovered_by_facility_id ... ON DELETE SET NULL` |
| 8 | Mass, radius, distance and orbital period are positive; eccentricity is between 0 and 1 | 26 `CHECK` constraints |
| 9 | A black hole's class (stellar, intermediate, supermassive) matches its mass | class is **computed** from mass by `fn_bh_class()`, never stored, so it cannot mismatch |
| 10 | Each observation has exactly one user, facility and body; it cannot be dated in the future or before the facility existed | three `NOT NULL` FKs + trigger `trg_observation_validate` |
| 11 | A galaxy, a star with exoplanets, or a body with observations is never hard-deleted; it is marked inactive | trigger `trg_body_soft_delete`; triggers `trg_parent_active_*` stop new links to inactive bodies |
| 12 | A project has exactly one owner and can contain many bodies; a body can be in many projects | `project.owner_id NOT NULL`, junction table `project_body` with composite PK, trigger `trg_access_project` (owner = acting user) |
| 13 | Only a project's owner or an admin can change it | procedure `sp_add_body_to_project` + triggers `trg_access_project*` + `WHERE owner_id = $user OR $isAdmin` in the API |

## How the pieces fit

```mermaid
flowchart LR
    U[Browser<br/>React app :5173] -- "fetch /api/... + login token" --> A[Express API :4000]
    A -- "parameterised SQL<br/>via pg connection pool<br/>as role celestial_app" --> D[(PostgreSQL<br/>celestial_db)]
    D -- rows --> A
    A -- "JSON { data, sql }" --> U
    subgraph D2[Inside PostgreSQL]
      T[Tables + constraints] --- P[Procedures & functions]
      P --- TR[Triggers]
      TR --- V[Views]
    end
```

* The **React app** draws the screens. It never talks to the database directly.
* The **Express API** checks who you are, runs SQL, and returns JSON. Each response also lists the SQL it ran, which the app's SQL panel displays.
* **PostgreSQL** holds the data *and* the business rules (constraints, procedures, triggers), so a rule cannot be skipped by a bug in the app.

## Size of the data

| Table | Rows (after `db:setup`) |
|---|---|
| celestial_body | 405 |
| star | 140 (133 NASA host stars + 7 well-known stars) |
| exoplanet | 246 |
| galaxy | 10 |
| black_hole | 9 |
| facility | 31 |
| app_user | 5 |
| observation | 17 |
| project | 5 |
| project_body | 25 |
