# 8. Demo script

## Before you start (5 minutes before)

1. Start PostgreSQL. On the WSL laptop, run `npm --prefix server run db:start` and leave that window open.
2. Reset the data: `npm --prefix server run db:setup`.
3. Check the rules: `npm --prefix server run db:test`. It should print `31 passed, 0 failed`. Then `npm --prefix server run test:api` should print `13 passed, 0 failed`; it removes the users it creates, but run `db:setup` again afterwards for a clean activity log.
4. Start the API with `npm --prefix server start`, then the app with `npm --prefix client run dev`.
5. Open http://localhost:5173. Zoom the browser to about 110% so the projector is readable.

## Recording setup

* Record the browser window with OBS Studio, Xbox Game Bar (Windows + G) or any screen recorder, with your voice.
* Open **two** browser windows side by side: a normal window and a **private / incognito** window. Each window keeps its own login. You need the second window only in step 10.
* Run `npm --prefix server run db:setup` just before recording, so the data starts clean. Run it again before a second take.
* Every step below was rehearsed on a fresh database, and the messages shown are the ones the app gives.

## What to say first (about 20 seconds)

> "Astronomy data is spread over separate websites: the NASA Exoplanet Archive for planets, SIMBAD for stars, NED for galaxies. They are read-only catalogues. Our Celestial Body Database keeps stars, exoplanets, black holes and galaxies in **one** PostgreSQL database, loaded with real NASA data. Users can also record their own observations and group bodies into projects. The business rules are enforced **inside the database**, with constraints, triggers and stored procedures, so they hold even if someone bypasses the website."

## The video (about 3 minutes)

About 15 seconds per step. Speak while you click. If you need to cut to 2–3 minutes, skip the steps marked *(optional)*.

| # | Do | Say |
|---|---|---|
| 1 | Login page → click the **ali** demo button → **Log in** | "Three roles: admin, researcher and student. Ali is a student. Passwords are stored as bcrypt hashes inside PostgreSQL." |
| 2 | Dashboard | "Real NASA data: 246 exoplanets, 140 stars, 10 galaxies, 9 black holes." |
| 3 | **Catalogue** → type `trappist` → **Search** → open **TRAPPIST-1** | "One supertype table, celestial_body, with four subtype tables. This star's view counts its 7 planets." |
| 4 | Click **TRAPPIST-1 e** → in "Add to one of my projects…" choose **Hot Jupiters** → **Add** | "Projects and bodies are many-to-many, through a junction table. A stored procedure checks that this is my project. The list hides projects that already contain this planet." |
| 5 | **Log out** → **dr_sara** → Log in → **Catalogue** → **Add body** → Type **Exoplanet**, Name `Demo b`, Host star **TRAPPIST-1**, Eccentricity `1.5` → **Create body** | Red message: *"Eccentricity must be at least 0 and less than 1"*. "Dr Sara is a researcher. The database rejected this with a CHECK constraint." |
| 6 | Change Eccentricity to `0.1` → **Create body** | "One CALL to a stored procedure creates both the body row and the exoplanet row, in one transaction." |
| 7 | **Observations** → **Record observation** → Body **Demo b**, Facility **James Webb Space Telescope (JWST)**, date in **2010** → **Record** | *"This facility only started operating in 2022"*. "A trigger checks the facility's start year." Change the year to **2025** → **Record** → *"Observation recorded."* "The button is disabled while saving, so a double click cannot record it twice." |
| 8 | **Catalogue** → search `K2-18` → open **K2-18 b** → **Delete** → OK | *"…marked inactive instead of deleted (Rule 11)"*. "It has observations, so a trigger soft-deletes it instead." Then **Observations** → **Edit** on the K2-18 b row → change the notes → **Save** → *"Observation updated."* "Old observations stay editable after their body is deactivated." |
| 9 | **Log out** → **admin** → Log in → **Users** → **Add user**: `demo_student`, `demo@uni.test`, any password, role student → **Create** → open the yellow **SQL** button | "The SQL panel shows every query the server ran. In the second entry, `fn_register_user`, the password is shown as `********`. Passwords are never sent back to the browser." → **Close SQL** |
| 10 | In the **private window**, log in as **dr_sara** → **Add body** → Type **Galaxy**, Name `Demo Galaxy`, Morphology **spiral**, and don't save yet. In the **admin window**, on **Users**, change dr_sara's role to **student**. Back in the private window → **Create body** | *"Only admin or researcher users can do this"*. "Her role is checked on every request, so the change applied at once, without logging her out." Change her back to **researcher**. *(optional)* |
| 11 | Admin window → **Catalogue** → **Milky Way** → **Delete** → OK → **Restore** | "Galaxies are never hard-deleted; only an admin can restore them." *(optional)* |
| 12 | **Reports** → click 2 or 3 reports | "Analytical SQL: GROUP BY with HAVING, window functions, CTEs and correlated subqueries. Each report shows its query." |
| 13 | **Activity Log** → click a row | "Every insert, update and delete was recorded by an audit trigger, including who did it and the data before and after. The app can read this log but cannot change it." |

End with:

> "The rules live in the database, the app is a thin layer on top of it, and the SQL panel shows the query behind every screen. Thank you."

## Live demo / viva (longer, about 10 minutes)

Do the video flow, but open the **SQL panel** at each step and point at the query. Then add:

* **Edit transaction:** edit a star, set mass `-1` → rejected. The name change in the same save was rolled back too. Show the SQL panel: `BEGIN … ROLLBACK`.
* **RESTRICT vs SET NULL:** Facilities → delete **Hubble Space Telescope** → refused (it has observations). Delete **SuperWASP** → works; open **WASP-12 b** → "Discovered by" is now empty.
* **Ownership:** as **ali**, open a project of **hina**'s. You won't see it (Projects shows only your own). As admin you see everyone's.
* **Database-level security:** run `npm --prefix server run db:test` (31 checks) and point at these lines. "A student cannot change roles directly in the database" and "Rule 2: a student cannot edit the catalogue directly in the database" prove that the rules hold even outside the app. "The last admin cannot be demoted" and "the app role cannot read password hashes" are also there. Then run `npm --prefix server run test:api` (13 checks of login, permissions and errors).
* **Users:** as admin, try to delete **dr_sara** → refused (she has observations). Delete **hina** → her projects go too (CASCADE).

Afterwards run `npm --prefix server run db:setup` to reset the data.

## Splitting the talk between team members

Suggested split (adjust to who built what; see [09-submission-checklist.md](09-submission-checklist.md)):

* **Member 1:** business scenario, interview, ERD, normalisation (docs 01, 02)
* **Member 2:** DDL, constraints, procedures, triggers, views (docs 02, 03); runs `db:test`
* **Member 3:** application, connection to PostgreSQL, screens and queries (docs 04, 05); drives the live demo
