# Project documentation

Read these in order the first time. Each file explains one part of the project in plain language and points to the exact file that implements it.

| # | Document | Read it to understand |
|---|---|---|
| 1 | [01-overview.md](01-overview.md) | What the system does, who uses it, the 13 business rules, how the pieces fit |
| 2 | [02-database-design.md](02-database-design.md) | Entities, ERD changes since Milestone 1, relational schema, normalisation to 3NF, every constraint |
| 3 | [03-procedures-triggers-views.md](03-procedures-triggers-views.md) | Every function, procedure, trigger and view: what it does and why |
| 4 | [04-application.md](04-application.md) | React + Express + PostgreSQL: how a click becomes a SQL query, login, transactions, security |
| 5 | [05-screens-and-queries.md](05-screens-and-queries.md) | All 13 screens: purpose, actions, navigation, SQL, CRUD (report section 7) |
| 6 | [06-concepts-map.md](06-concepts-map.md) | Every course concept, and where the project demonstrates it |
| 7 | [07-viva-prep.md](07-viva-prep.md) | Questions examiners are likely to ask, with answers |
| 8 | [08-demo-script.md](08-demo-script.md) | Script for the 2–3 minute video and the live demo |
| 9 | [09-submission-checklist.md](09-submission-checklist.md) | What the brief asks for, what is done, and what the team still has to do |
| 10 | [10-existing-apps-comparison.md](10-existing-apps-comparison.md) | **Draft** comparison with NASA Exoplanet Archive, SIMBAD and NED (report section 2) |

## The 30-second version

* **Domain:** astronomy data. Researchers and students currently juggle the NASA Exoplanet Archive, SIMBAD and NED. We keep stars, exoplanets, black holes and galaxies in one schema.
* **Database:** 10 business tables plus an audit table, in PostgreSQL. A supertype `celestial_body` has four subtypes. Every table is in 3NF.
* **Logic in the database:** 6 functions, 8 stored procedures, 9 trigger functions (attached as 32 triggers), 8 views and 26 CHECK constraints. The rules hold even if someone bypasses the app.
* **App:** React front end, Express API, `pg` driver. Every query is hand-written, parameterised SQL. A **SQL panel** in the app shows the exact queries behind every screen.
* **Proof:** `npm --prefix server run db:test` runs 31 checks of the business rules and reports which database feature enforces each; `npm --prefix server run test:api` runs 13 checks of the API (login, permissions, errors).
