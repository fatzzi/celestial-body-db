# Celestial Body Database

CS 341 Database Systems, Fall 2026, IBA Karachi. Course project (OLTP system).

A catalogue of stars, exoplanets, black holes and galaxies, loaded with real data from the NASA Exoplanet Archive. Researchers record observations made at telescopes and observatories, and students group bodies into their own projects. The web app is built with React and Express on top of PostgreSQL.

## What's in this folder

| Path | What it is |
|---|---|
| `database/01_schema.sql` | Tables, keys, constraints, indexes (DDL) |
| `database/02_functions.sql` | Functions (password hashing, login, derived values) |
| `database/03_procedures.sql` | Stored procedures (add bodies, record observations, project links) |
| `database/04_triggers.sql` | Triggers (subtype rules, soft delete, validation, audit log) |
| `database/05_views.sql` | Views used by the app |
| `database/06_roles.sql` | Limited database role for the app (least privilege) |
| `database/07_seed.sql` | Sample data (generated, do not edit by hand) |
| `database/create_database.sql` | All of the above in one file, **for submission** |
| `database/data/` | NASA CSV + `build_seed.py` that generates `07_seed.sql` |
| `database/erd.mmd` | Final ERD (Mermaid source) |
| `server/` | Express API (Node.js) that talks to PostgreSQL |
| `client/` | React front end (Vite) |
| `docs/` | **Explanation of everything, viva prep and demo script** (start with `docs/README.md`) |

## Running it

You need **Node.js 20+** and **PostgreSQL 14+**.

### 1. PostgreSQL

Any PostgreSQL listening on `localhost:5432` works.

* **Normal Windows install:** install PostgreSQL from postgresql.org. It runs as a Windows service, so nothing needs starting.
* **On the development laptop:** PostgreSQL runs inside WSL Ubuntu, because the Windows installer download was blocked on that network. Start it with this command and **keep that terminal open**:

  ```bash
  npm --prefix server run db:start
  ```

### 2. Settings

Copy `server/.env.example` to `server/.env`. Put your postgres password in `PG_ADMIN_PASSWORD` and choose any values for `DB_PASSWORD` and `JWT_SECRET`.

### 3. Install, create the database, and run

```bash
npm --prefix server install
```

```bash
npm --prefix client install
```

```bash
npm --prefix server run db:setup
```

`db:setup` drops and recreates `celestial_db` from the SQL files, so it also resets the data before a demo.

```bash
npm --prefix server run db:test
```

`db:test` checks the business rules against the database and should print `31 passed, 0 failed`.

```bash
npm --prefix server run test:api
```

`test:api` starts the API on a spare port and checks login, permissions and error handling over HTTP. It should print `13 passed, 0 failed`. It deletes the test users it creates; run `db:setup` afterwards for a clean activity log.

Start the API (port 4000) and the web app (port 5173) in **two terminals**:

```bash
npm --prefix server start
```

```bash
npm --prefix client run dev
```

Open http://localhost:5173.

### Demo accounts

These are local test accounts created by the seed data.

| Username | Password | Role |
|---|---|---|
| admin | admin123 | admin |
| fatima | research123 | researcher |
| dr_omar | research123 | researcher |
| nawail | student123 | student |
| hina | student123 | student |

## Where to read next

`docs/README.md` lists every document: the database design and normalisation, the procedures and triggers, the screen-by-screen SQL, a concept map for the viva, likely viva questions, and the demo script.
