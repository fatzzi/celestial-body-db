# 9. Submission checklist

Deadline: **10 December 2026** (no extensions). Presentation day: to be announced.

## Deliverables (from the brief)

| # | Deliverable | Status | Where / what to do |
|---|---|---|---|
| 1 | SQL script to create the database | ✅ Done | `database/create_database.sql`, regenerated every time `db:setup` runs |
| 2 | Proof of interview (video recording) | ⏳ **Team** | Record and attach. Fill in the interview section of the report. |
| 3 | All code files as one ZIP | ⏳ At the end | After the last commit run `git archive --format=zip -o celestial-body-db.zip HEAD` in the project folder. It contains only committed files, so `node_modules`, `client/dist` and `server/.env` are left out automatically. |
| 4 | Comprehensive report | ⏳ **Team**, mostly drafted in `docs/` | See the mapping below |
| 5 | 2–3 minute demo video | ⏳ **Team** | Follow [08-demo-script.md](08-demo-script.md) |

## Report sections → where the content already is

| Report section (brief) | Source in this project | Still needed from the team |
|---|---|---|
| 1. Title page | | Names and ERPs |
| 2. Business scenario & research | [01-overview.md](01-overview.md), Milestone 1 `main.tex` | **Interview findings** (Milestone 1 still has red TODOs). Comparison of existing apps: **draft** in [10-existing-apps-comparison.md](10-existing-apps-comparison.md); verify it against each site |
| 3. Business rules & use cases | [01-overview.md](01-overview.md#business-rules), roles table | Optional use-case diagram |
| 4. Data modelling | [02-database-design.md](02-database-design.md) | Export `database/erd.mmd` to PNG (mermaid.live) |
| 5. Database design & implementation | [02](02-database-design.md), [03](03-procedures-triggers-views.md); sample data = `07_seed.sql`, [01 data table](01-overview.md#size-of-the-data) | Relational schema diagram: ✅ [`docs/relational-schema.png`](relational-schema.png), generated from the live database (source `database/relational-schema.mmd`). Redraw it in DB Designer if your instructor insists on that tool. Sample rows: [`screenshots/04-catalogue.png`](screenshots/04-catalogue.png) |
| 6. Application design & flow | [04-application.md](04-application.md) (stack, connection, flow diagram, wireframe) | ✅ Screenshots in [`docs/screenshots/`](screenshots/) |
| 7. Screen-by-screen functionality & SQL | [05-screens-and-queries.md](05-screens-and-queries.md) | ✅ One per screen in [`docs/screenshots/`](screenshots/) (01-login … 13-activity-log, plus 14-sql-panel) |
| 8. Team contributions | | Each member's responsibilities. The brief gives marks for individual contribution, so split the work and record it honestly. |

## Before submitting

- [ ] `npm --prefix server run db:setup` then `npm --prefix server run db:test` shows 31 passed, and `npm --prefix server run test:api` shows 13 passed
- [ ] Demo walkthrough works on the laptop used for the presentation
- [ ] `create_database.sql` is regenerated and included
- [ ] Interview video and demo video are recorded
- [ ] Every team member has read docs 01–07 and can answer the viva questions
- [ ] ZIP contains no `node_modules` and no `.env` (it holds passwords)
