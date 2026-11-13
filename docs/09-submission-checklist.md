# 9. Submission checklist

Deadline: **10 December 2026** (no extensions). Presentation day: to be announced.

## Deliverables (from the brief)

| # | Deliverable | Status | Where / what to do |
|---|---|---|---|
| 1 | SQL script to create the database | ✅ Done | `database/create_database.sql`, regenerated every time `db:setup` runs |
| 2 | Proof of interview (video recording) | ⏳ **Team** | Record and attach. Fill in the interview section of the report. |
| 3 | All code files as one ZIP | ⏳ At the end | Zip the project folder **without** `node_modules`, `client/dist` and `server/.env` (include `.env.example`) |
| 4 | Comprehensive report | ⏳ **Team**, mostly drafted in `docs/` | See the mapping below |
| 5 | 2–3 minute demo video | ⏳ **Team** | Follow [08-demo-script.md](08-demo-script.md) |

## Report sections → where the content already is

| Report section (brief) | Source in this project | Still needed from the team |
|---|---|---|
| 1. Title page | | Names and ERPs |
| 2. Business scenario & research | [01-overview.md](01-overview.md), Milestone 1 `main.tex` | **Interview findings** (Milestone 1 still has red TODOs) and a **comparison of 2+ existing apps** (NASA Exoplanet Archive, SIMBAD, NED: features, strengths, limitations) |
| 3. Business rules & use cases | [01-overview.md](01-overview.md#business-rules), roles table | Optional use-case diagram |
| 4. Data modelling | [02-database-design.md](02-database-design.md) | Export `database/erd.mmd` to PNG (mermaid.live) |
| 5. Database design & implementation | [02](02-database-design.md), [03](03-procedures-triggers-views.md); sample data = `07_seed.sql`, [01 data table](01-overview.md#size-of-the-data) | Relational schema diagram from DB Designer or similar (the brief names this tool); a screenshot of sample rows |
| 6. Application design & flow | [04-application.md](04-application.md) (stack, connection, flow diagram, wireframe) | Screenshots or sketches of the UI |
| 7. Screen-by-screen functionality & SQL | [05-screens-and-queries.md](05-screens-and-queries.md) | One screenshot per screen |
| 8. Team contributions | | Each member's responsibilities. The brief gives marks for individual contribution, so split the work and record it honestly. |

## Before submitting

- [ ] `npm --prefix server run db:setup` then `npm --prefix server run db:test` shows 21 passed
- [ ] Demo walkthrough works on the laptop used for the presentation
- [ ] `create_database.sql` is regenerated and included
- [ ] Interview video and demo video are recorded
- [ ] Every team member has read docs 01–07 and can answer the viva questions
- [ ] ZIP contains no `node_modules` and no `.env` (it holds passwords)
