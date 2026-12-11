# 8. Demo script

## Before you record

1. Make sure PostgreSQL is running (on Windows it starts by itself).
2. Reset the data, so every take starts the same: `npm --prefix server run db:setup`
3. Start the server (`npm --prefix server start`) and, in a second window, the website (`npm --prefix client run dev`).
4. Open http://localhost:5173 and zoom the browser to about 110%.
5. Open a second, **private** browser window next to it. You only need it in the optional scene 9.
6. Record with Xbox Game Bar (Windows + G) or OBS, with your voice.

The people in the demo are **Nawail** (a student), **Fatima** (a researcher) and **Miss Maria** (the admin, username `maria`). Each logs in with a button under the login box.

## The script

Read the **Say** lines in your own words. Each scene is about 15 seconds. Scenes marked *optional* can be cut.

### Opening

**Say:** "Space data lives on lots of separate websites: one for planets, one for stars, one for galaxies. And you can only read them. We built one database that holds all of it: stars, planets, black holes and galaxies, using real NASA data. People can also log what they observe and collect bodies into projects. And the rules live inside the database itself, so nobody can sneak past them."

### 1. Meet Nawail

**Click:** the **nawail** button, then **Log in**.

**Say:** "Everyone here has a role: admin, researcher or student. Nawail is a student. Passwords are stored scrambled inside the database, never as plain text."

### 2. The sky at a glance

**Click:** nothing. Just let the dashboard show.

**Say:** "Here's everything in the database, by type. Click any of them to dive in."

### 3. A real star

**Click:** **catalogue**, type `trappist`, **Search**, open **TRAPPIST-1**.

**Say:** "This is a real star with seven real planets. Every body shares one main table, and each type adds its own details."

### 4. Nawail starts a project

**Click:** open **TRAPPIST-1 e**. In "Add to one of my projects…", choose **Hot Jupiters**, then **Add**.

**Say:** "Students can collect bodies into their own projects. The database checks that this project really belongs to Nawail."

### 5. Fatima tries an impossible planet

**Click:** **Log out**, the **fatima** button, **Log in**. Then **catalogue**, **Add body**. Type **Exoplanet**, name `Demo b`, host star **TRAPPIST-1**, eccentricity `1.5`, **Create body**.

**Say:** "Fatima is a researcher, so Fatima can add planets. But an orbit like this can't exist, and the database refuses it."

**Then click:** change eccentricity to `0.1`, **Create body**.

**Say:** "Fix it, and it saves in one go."

### 6. A telescope that didn't exist yet

**Click:** **observations**, **Record observation**. Body **Demo b**, facility **James Webb Space Telescope (JWST)**, a date in **2010**, **Record**.

**Say:** "Webb only started working in 2022, so a 2010 sighting is impossible. Caught by a trigger."

**Then click:** change the year to **2025**, **Record**.

**Say:** "With a real date, it's saved."

### 7. Deleting something with history

**Click:** **catalogue**, search `K2-18`, open **K2-18 b**, **Delete**, OK.

**Say:** "This planet has observations, so it isn't thrown away. It's just marked inactive, and the history stays."

**Then click:** **observations**, **Edit** on the K2-18 b row, change the note, **Save**.

**Say:** "And old notes about it can still be fixed."

### 8. Miss Maria: passwords stay secret

**Click:** **Log out**, **maria**, **Log in**. **users**, **Add user**: `demo_student`, `demo@uni.test`, any password, role student, **Create**. Then the yellow **SQL** button.

**Say:** "This panel shows every query the app ran. See the password? Just stars. It's never sent back to the browser."

**Click:** **Close SQL**.

### 9. Fatima loses access, instantly *(optional)*

**Click:** in the private window, log in as **fatima**, **Add body**, type **Galaxy**, name `Demo Galaxy`, and don't save. In Miss Maria's window, on **users**, change fatima's role to **student**. Back in the private window, **Create body**.

**Say:** "Miss Maria, the admin, changed Fatima's role a second ago, and the very next click is already blocked. No need to log Fatima out."

**Then:** set fatima back to **researcher**.

### 10. Galaxies never vanish *(optional)*

**Click:** **catalogue**, **Milky Way**, **Delete**, OK, then **Restore**.

**Say:** "Galaxies are only ever put to sleep, and only an admin can wake them up."

### 11. Reports

**Click:** **reports**, then two or three reports on the left.

**Say:** "These answer real questions with SQL, like which telescopes found the most planets. Each one shows its query."

### 12. Nothing goes unrecorded

**Click:** **activity log**, then click a row.

**Say:** "Every change we just made is here: who did it, and what it looked like before and after. Even the app can't edit this log."

### Closing

**Say:** "So: one database for the whole sky, with the rules built in, and a friendly app on top. Thank you!"

Before a second take, run `npm --prefix server run db:setup` again.

## Student part only (Nawail, about 3 minutes)

Reset with `db:setup` first. Open the yellow **SQL** panel only where it says so.

| Scene | Click | Say |
|---|---|---|
| Log in | **nawail** button → **Log in** | "We log in as Nawail, a user with the **student** role. The password is checked by the function `fn_authenticate`, which compares it with a bcrypt hash stored in the `app_user` table." |
| Dashboard | Open **SQL**, then close it | "Each tile is an aggregate query: `COUNT(*)` on `celestial_body`, `GROUP BY body_type`. The SQL panel shows the exact parameterised queries the server ran, which protects against SQL injection." |
| Filter by type | Click the **stars** tile | "Clicking a tile filters the catalogue with a `WHERE body_type = 'star'` predicate, read from the view `v_body_overview`." |
| Supertype and subtype | **Everything** → search `trappist` → open **TRAPPIST-1** | "`celestial_body` is the **supertype**. Star, exoplanet, black hole and galaxy are **subtypes**, each sharing the same primary key. The planets list is a one-to-many relationship: each exoplanet has a foreign key `host_star_id` to its star. Derived values, like distance in light years, are computed in a view, not stored." |
| A planet | Open **TRAPPIST-1 e** → scroll to **Observations** | "The host star is a link because it is a foreign key. At the bottom are the observations of this planet, recorded by Fatima, a researcher." |
| UNIQUE constraint | **projects** → **New project** → title `Hot Jupiters` → **Create** | "A `UNIQUE (owner_id, title)` constraint means one user cannot have two projects with the same title, so the database rejects this." |
| Create a project | Change title to `TRAPPIST worlds` → **Create** | "Now it is an `INSERT` into `project`. The `owner_id` foreign key ties it to Nawail." |
| Many-to-many | **Add a body…** → **TRAPPIST-1 e** → **Add** → open **SQL**, look at the `POST` entry | "Projects and bodies are many-to-many, resolved by the junction table `project_body`. The stored procedure `sp_add_body_to_project` checks that Nawail owns the project before inserting." |
| Observations | **observations** | "An observation links three entities through foreign keys: a body, a facility and a user. Only researchers and admins can insert them, so as a student Nawail can read them but has no Record button." |
| Facilities | **facilities** | "Facilities are telescopes, observatories and space missions. Discoveries and observations are counts from the view `v_facility_stats`, using correlated subqueries with `COUNT(*)`." |
| Reports | **reports** → **Stars hosting three or more planets** → **Discovery facilities ranked** | "The first uses `GROUP BY` with `HAVING`. The second uses the window function `RANK() OVER (ORDER BY …)`." |
| End | **Log out** | "So a student can read the whole catalogue and manage their own projects, and every rule is enforced by the database itself." |

## Admin part only (Miss Maria, about 3 minutes)

Reset with `db:setup` first. Miss Maria logs in with the **maria** button.

| Scene | Click | Say |
|---|---|---|
| Log in | **maria** button → **Log in** | "Now we log in as Miss Maria, who has the **admin** role. Admins see two extra screens: Users and the Activity log." |
| Users | **users** | "This is the `app_user` table. Each user has exactly one role, enforced by a `CHECK` constraint. Miss Maria's own role cannot be changed here, and a trigger guarantees at least one admin always remains." |
| Add a user | **Add user**: `demo_student`, `demo@uni.test`, any password → **Create** → open **SQL** | "This calls the function `fn_register_user`, which stores a bcrypt hash, not the password. In the SQL panel the password parameter shows as stars: it is never sent back to the browser." |
| Change a role | On **nawail**, set the role to **researcher**, then back to **student** | "An `UPDATE` on the `role` column. The database account the app uses may update only this column of `app_user`." |
| ON DELETE RESTRICT | **Delete** on **fatima** → OK | "Refused. `observation.user_id` is a foreign key with `ON DELETE RESTRICT`, so a user who recorded observations cannot be deleted. Referential integrity is kept." |
| ON DELETE CASCADE | **Delete** on **hina** → OK | "Hina had no observations, so the delete works. Hina's projects are removed with the user, because `project.owner_id` uses `ON DELETE CASCADE`." |
| Facilities, RESTRICT | **facilities** → **Delete** on **Hubble Space Telescope** → OK | "Refused: Hubble is referenced by observations, again `ON DELETE RESTRICT`." |
| Facilities, SET NULL | **Delete** on **SuperWASP** → OK, then **catalogue** → search `WASP-12` → open **WASP-12 b** | "SuperWASP is gone, but the planets it discovered stay. Their `discovered_by_facility_id` foreign key was set to `NULL` by `ON DELETE SET NULL`, so 'discovered by' is now empty." |
| Soft delete | **catalogue** → search `Milky` → **Milky Way** → **Delete** → OK | "A galaxy is never physically deleted. A `BEFORE DELETE` trigger turns the `DELETE` into an `UPDATE` that sets `is_active` to false. This is a soft delete." |
| Restore | **Restore** | "Only an admin can reactivate it: `is_active` goes back to true." |
| Activity log | **activity log** → click the top row | "Every `INSERT`, `UPDATE` and `DELETE` we just made was written by an `AFTER` audit trigger into `activity_log`: who did it, on which table, and the row before and after, stored as `JSONB`. The app account can only read this table." |
| End | **Log out** | "So the admin manages users and data, but even the admin cannot break the database's rules." |

## Ending conclusion (about 40 seconds)

Say this at the very end of the video, after the last role.

> "To conclude: the Celestial Body Database brings stars, exoplanets, black holes and galaxies into one PostgreSQL database, loaded with real NASA data.
>
> We modelled them with a **supertype and subtypes**, linked observations, facilities, users and projects with **foreign keys**, and resolved the many-to-many relationship between projects and bodies with a **junction table**.
>
> Our business rules are enforced inside the database, not just in the app: **CHECK and UNIQUE constraints** reject invalid data, **stored procedures** insert related rows in one transaction, **triggers** handle soft deletes and the audit log, and **role-based permissions** decide what a student, a researcher and an admin can do.
>
> As we saw with Nawail, Fatima and Miss Maria, each role gets exactly the access it needs, and even the admin cannot break the rules.
>
> Thank you."

## Live presentation (10 minutes, no recording)

### Have open before you start

1. **Presentation sheet:** `docs/presentation.html` in the browser. It has the idea, interview, business rules, both ERDs, the changes, the relational schema and the DDL file list. Fill in the yellow boxes first.
2. **DDL script:** `database/create_database.sql` open in VS Code.
3. **The app:** reset with `npm --prefix server run db:setup`, start the server and the website, and open http://localhost:5173 on the login page. Keep a private window ready for Fatima.
4. **Backup:** if anything fails live, `docs/screenshots/` has every screen.

You can be stopped and questioned at any point. Answer, then continue from where you were.

### 0:00 to 3:30: design (presentation sheet)

**Idea (30 s), section 1.**
> "Astronomy data is spread over separate read-only sites. Our database keeps stars, exoplanets, black holes and galaxies in one PostgreSQL schema, with real NASA data. Researchers record observations made at facilities, students group bodies into projects, and the business rules are enforced inside the database."

**Interview (45 s), section 2.** Say who you interviewed, the three findings, and how they shaped the design.

**Business rules (60 s), section 3.** Point at rules 3, 8, 10 and 11.
> "Every rule names the database feature that enforces it: CHECK and UNIQUE constraints, foreign keys, stored procedures and triggers. We'll show four of them failing live."

**ERD (45 s), sections 4 and 5.**
> "`CELESTIAL_BODY` is a supertype with four disjoint subtypes sharing its primary key. Projects and bodies are many-to-many, resolved by the junction table `PROJECT_BODY`. Since Milestone 1 we removed `bh_class` from `BLACK_HOLE`: it depends on mass, a transitive dependency that breaks 3NF, so it is now computed in a view. `USER` became `app_user` because `user` is reserved in PostgreSQL."

**DDL (30 s), VS Code.** Scroll `create_database.sql`: show `CREATE TABLE celestial_body`, one `CHECK`, one `CREATE TRIGGER`.
> "This one script creates the whole database: tables, constraints, functions, procedures, triggers, views, the app's limited role and the seed data. We ran it with `npm run db:setup`."

### 3:30 to 9:00: live app

**Student: Nawail (1 min).**
1. Log in as **nawail**.
   > "A student. Passwords are bcrypt hashes checked by `fn_authenticate`."
2. **catalogue**, search `trappist`, open **TRAPPIST-1**.
   > "A star subtype with seven exoplanets through the foreign key `host_star_id`: one-to-many."
3. Open **TRAPPIST-1 e**, add it to **Hot Jupiters**.
   > "A row in the junction table, through the stored procedure `sp_add_body_to_project`, which checks ownership."

**Researcher: Fatima (2 min).**
1. Log out, log in as **fatima**. **Add body**: Exoplanet, `Demo b`, host TRAPPIST-1, eccentricity `1.5`, **Create body**.
   > "Rejected by a CHECK constraint."
2. Change it to `0.1`, **Create body**.
   > "One `CALL` inserts the supertype and subtype rows in one transaction."
3. **observations**, **Record observation**: Demo b, JWST, a date in 2010, **Record**.
   > "Rejected by a trigger: JWST only started operating in 2022."
4. **catalogue**, **K2-18 b**, **Delete**.
   > "It has observations, so a `BEFORE DELETE` trigger turns the delete into a soft delete: `is_active` becomes false."

**Admin: Miss Maria (2 min).**
1. Log out, log in as **maria**. **users**, **Delete** on **fatima**.
   > "Refused: `ON DELETE RESTRICT` on `observation.user_id`."
2. **Add user** with any details, then open **SQL**.
   > "Every query the server runs, parameterised, with the password hidden."
3. **activity log**, click the top row.
   > "An `AFTER` audit trigger recorded every change we just made, before and after, as `JSONB`."

**Spare time? (30 s).** Run `npm --prefix server run db:test` in the terminal.
> "31 automated checks that the rules hold even outside the app."

### 9:00 to 10:00: conclusion

Use the ending conclusion above, then take questions.

### Likely questions, short answers

* **Why supertype/subtype?** Shared attributes in one table, type-specific ones in subtypes, no NULL-filled columns, and every body has one ID for observations and projects.
* **Where is 3NF shown?** `bh_class` removed (transitive dependency). Every non-key attribute depends only on its table's key.
* **Function vs procedure vs trigger?** A function returns a value; a procedure is `CALL`ed to do work, with transactions; a trigger runs automatically on `INSERT`, `UPDATE` or `DELETE`.
* **What stops SQL injection?** Parameterised queries: values are sent separately as `$1`, `$2`.
* **What if someone bypasses the app?** The app's database role has least privilege, and the access triggers re-check roles inside PostgreSQL.

## Splitting the talk between team members

Suggested split (adjust to who built what; see [09-submission-checklist.md](09-submission-checklist.md)):

* **Member 1:** business scenario, interview, ERD, normalisation (docs 01, 02)
* **Member 2:** DDL, constraints, procedures, triggers, views (docs 02, 03); runs `db:test`
* **Member 3:** application, connection to PostgreSQL, screens and queries (docs 04, 05); drives the live demo
