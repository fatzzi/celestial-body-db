# 8. Demo script

## Before you start (5 minutes before)

1. Start PostgreSQL. On the WSL laptop, run `npm --prefix server run db:start` and leave that window open.
2. Reset the data: `npm --prefix server run db:setup`.
3. Check the rules: `npm --prefix server run db:test`. It should print `31 passed, 0 failed`. Then `npm --prefix server run test:api` should print `13 passed, 0 failed`; it removes the users it creates, but run `db:setup` again afterwards for a clean activity log.
4. Start the API with `npm --prefix server start`, then the app with `npm --prefix client run dev`.
5. Open http://localhost:5173. Zoom the browser to about 110% so the projector is readable.

## 2–3 minute video (user flow)

Aim for about 20 seconds per step. Speak while you click.

| # | Do | Say |
|---|---|---|
| 1 | Login page → click **ali (student)** → Log in | "Students, researchers and admins log in. Passwords are bcrypt-hashed inside PostgreSQL." |
| 2 | Dashboard | "Real NASA data: 246 exoplanets, 140 stars, plus galaxies and black holes." |
| 3 | Catalogue → search `trappist` → open **TRAPPIST-1** | "One supertype table with four subtypes. This star's view counts its seven planets." |
| 4 | Click **TRAPPIST-1 e** → "Add to one of my projects" → *Potentially habitable worlds* already has it; pick **Hot Jupiters** instead → Add | "Projects are a many-to-many relationship through a junction table, added by a stored procedure that checks ownership." |
| 5 | Log out → log in as **dr_sara (researcher)** → Catalogue → **Add body** → Exoplanet, name `Demo b`, host star TRAPPIST-1, eccentricity `1.5` → Create | "The database rejects it: CHECK constraint on eccentricity." |
| 6 | Change eccentricity to `0.1` → Create | "One CALL creates the body and its exoplanet row atomically." |
| 7 | Observations → Record → body Demo b, facility JWST, date 2010 → Record | "A trigger blocks it: JWST only started in 2022." Change the year to 2025 → Record. |
| 8 | Log in as **admin** → Catalogue → **Milky Way** → Delete | "Galaxies are never hard-deleted. The trigger marked it inactive instead." → Restore. |
| 9 | Reports → click 2–3 reports | "Analytical SQL: HAVING, window functions, CTEs, correlated subqueries." |
| 10 | Activity Log | "Every change was recorded by an audit trigger, including who made it." |

## Live demo / viva (longer, about 10 minutes)

Do the video flow, but open the **SQL panel** at each step and point at the query. Then add:

* **Edit transaction:** edit a star, set mass `-1` → rejected. The name change in the same save was rolled back too. Show the SQL panel: `BEGIN … ROLLBACK`.
* **RESTRICT vs SET NULL:** Facilities → delete **Hubble Space Telescope** → refused (it has observations). Delete **SuperWASP** → works; open **WASP-12 b** → "Discovered by" is now empty.
* **Ownership:** as **ali**, open a project of **hina**'s. You won't see it (Projects shows only your own). As admin you see everyone's.
* **Least privilege:** run `npm --prefix server run db:test` and read the last two lines.
* **Users:** as admin, try to delete **dr_sara** → refused (she has observations). Delete **hina** → her projects go too (CASCADE).

Afterwards run `npm --prefix server run db:setup` to reset the data.

## Splitting the talk between team members

Suggested split (adjust to who built what; see [09-submission-checklist.md](09-submission-checklist.md)):

* **Member 1:** business scenario, interview, ERD, normalisation (docs 01, 02)
* **Member 2:** DDL, constraints, procedures, triggers, views (docs 02, 03); runs `db:test`
* **Member 3:** application, connection to PostgreSQL, screens and queries (docs 04, 05); drives the live demo
