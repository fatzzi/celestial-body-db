# Live presentation: script and questions

Ten minutes, live on the laptop, no recordings. You can be stopped and questioned at any point: answer, then carry on from where you were. Both of you must be able to answer anything, so read the whole question bank, not only your half.

**Who does what:** Nawail speaks for the design part (0:00 to 3:30) and drives the student part of the demo. Fatima drives the researcher and admin parts. Fatima also opens with the idea, so both of you speak in the first minute.

---

## 1. Before you walk in (15 minutes before)

1. Start PostgreSQL if it isn't running. On Windows it usually starts by itself; check in **Services** that `postgresql-x64-16` is **Running**.
2. In PowerShell, in the project folder, reset the data so the demo starts clean:
   ```bash
   npm --prefix server run db:setup
   ```
   It must end with a `Loaded` line.
3. Window 1:
   ```bash
   npm --prefix server start
   ```
4. Window 2:
   ```bash
   npm --prefix client run dev
   ```
5. Open these, in this order, as tabs or windows:
   - `docs/presentation.html` (business rules, interview, both ERDs, schema)
   - http://localhost:5173 on the login page
   - a **private window** on http://localhost:5173, for Fatima's account in step 9
   - `database/create_database.sql` in VS Code (the DDL script)
   - a third PowerShell window, for `db:test` or `psql` if asked
6. Close everything else: notifications off, battery charging, screen brightness up, browser zoom at 100–110%.

**If something breaks live:** stay calm and say what should happen. Every screen is in `docs/screenshots/`, and the demo slides (`docs/Celestial_DB_Demo.pptx`) show each step. If the app stops answering, restart window 1 (`npm --prefix server start`) and refresh the page.

---

## 2. The script (10 minutes)

### 0:00 to 0:40: the idea (Fatima)

> "Astronomy data is spread over separate websites: the NASA Exoplanet Archive for planets, SIMBAD for stars, NED for galaxies. They are read-only references, so you can't keep your own observations or group objects for a study.
>
> Our Celestial Body Database keeps stars, exoplanets, black holes and galaxies in one PostgreSQL database, loaded with real NASA data. Researchers record observations made at telescopes, students group bodies into projects, and there are three roles: student, researcher and admin. The most important point: the business rules are enforced inside the database, not only in the app."

### 0:40 to 1:20: the interview (Nawail)

Show the interview section of the presentation sheet.

> "We interviewed Zunera, a senior CS student who has used space data in a galaxy classification project, Mars rover path planning, and NASA exoplanet tables. Four things she said shaped the design:
> - She searches by name and wants to see the object's **type first**. So every body has a unique name and exactly one type.
> - She wanted to **save a group of objects** and reuse it. That became the PROJECT entity.
> - She wanted a **history of changes**, to know whether a result changed because of her code or the data. That became the audit log.
> - She warned that **units get mixed up**, Earth versus Jupiter masses. So each column has one fixed unit, and CHECK constraints reject impossible values."

### 1:20 to 2:20: business rules (Nawail)

Show the rules table.

> "We have thirteen business rules, and each one names the database feature that enforces it. For example:
> - Rule 3: every body is exactly one subtype, enforced by triggers.
> - Rule 8: eccentricity must be between 0 and 1, a CHECK constraint.
> - Rule 10: you can't observe with a telescope before it existed, a trigger, because it needs another table.
> - Rule 11: a galaxy, or anything with history, is never really deleted. A trigger turns the delete into a soft delete.
>
> We'll show four of these rejecting bad data live."

### 2:20 to 3:10: ERD and normalisation (Nawail)

Show both ERDs.

> "CELESTIAL_BODY is a **supertype** with four **subtypes**: star, exoplanet, black hole and galaxy. The specialisation is **disjoint**, one type per body, and **total**, every body has a subtype. Each subtype shares the supertype's primary key.
>
> Projects and bodies are **many-to-many**, resolved by the junction table PROJECT_BODY with a composite primary key.
>
> Two changes since Milestone 1. First, BLACK_HOLE stored its class next to its mass, but the class depends only on the mass. That's a **transitive dependency**, so it broke third normal form; we removed it and compute it with a function. Second, USER became `app_user`, because `user` is a reserved word in PostgreSQL."

### 3:10 to 3:30: the DDL script (Nawail)

In VS Code, scroll `create_database.sql`: show `CREATE TABLE celestial_body`, one `CHECK`, one `CREATE TRIGGER`.

> "This one script builds everything: 11 tables, constraints, functions, procedures, triggers, views, a limited role for the app, and the data. We ran it with `npm run db:setup` before this presentation."

### 3:30 to 4:30: student, Nawail (Nawail drives)

1. On the login page, click **nawail**, then **Log in**.
   > "I'm logged in as a student. The password was checked inside PostgreSQL against a bcrypt hash; the plain password is never stored."
2. **catalogue**, search `trappist`, open **TRAPPIST-1**.
   > "A real star with its seven real planets. That's a one-to-many relationship through the foreign key `host_star_id`."
3. Open **TRAPPIST-1 e**, choose **Hot Jupiters** in the project box, click **Add**.
   > "That inserts a row in the junction table through a stored procedure that first checks I own this project."

### 4:30 to 6:45: researcher, Fatima (Fatima drives)

4. **Log out**, click **fatima**, **Log in**. **Add body**: type **Exoplanet**, name `Demo b`, host star **TRAPPIST-1**, eccentricity `1.5`, **Create body**.
   > "Eccentricity 1.5 would mean the planet isn't in orbit at all. The CHECK constraint rejects it."
5. Change eccentricity to `0.1`, **Create body**.
   > "Now it's saved. One CALL to a stored procedure inserted two rows, the supertype and the subtype, in one transaction."
6. **observations**, **Record observation**: body **Demo b**, facility **JWST**, a date in **2010**, **Record**.
   > "Rejected by a trigger: the James Webb telescope only started operating in 2022. A CHECK constraint can't do this, because it needs to look at the facility table."
7. Change the year to **2025**, **Record**.
   > "With a real date, it's saved."
8. **catalogue**, search `K2-18`, open **K2-18 b**, **Delete**, OK.
   > "K2-18 b has observations, so a BEFORE DELETE trigger cancels the delete and sets `is_active` to false. The history is kept."

### 6:45 to 9:00: admin, Miss Maria (Fatima drives, Nawail may take over)

9. **Log out**, click **maria**, **Log in**. **users**, **Delete** on **fatima**, OK.
   > "Refused. Fatima has recorded observations, and `observation.user_id` is a foreign key with ON DELETE RESTRICT."
10. **Add user** (`demo_student`, `demo@uni.test`, any password), **Create**, then click the yellow **SQL** button.
    > "This panel shows every SQL statement the server ran. They're parameterised, with values sent separately as $1, $2, which prevents SQL injection. And the password shows only as stars."
11. *(If time)* In the private window, log in as **fatima** and start **Add body** (galaxy, `Demo Galaxy`), but don't save. In Miss Maria's window, change fatima's role to **student**. Back in the private window, click **Create body**.
    > "The admin changed Fatima's role a second ago, and her very next click is blocked, because the server reads the role from the database on every request."

    Then set fatima back to **researcher**.
12. **activity log**, click the top row.
    > "Every change we made today was written by an AFTER trigger into the activity log: who, when, which table, and the row before and after, stored as JSONB. The app's own database account can only read this table, so even the app can't forge it."

### 9:00 to 10:00: conclusion (Fatima, or split)

> "To conclude: one PostgreSQL database for four kinds of celestial body, with real NASA data. A supertype with four subtypes, a junction table for the many-to-many, and a schema in third normal form.
>
> The thirteen business rules live inside the database: CHECK and UNIQUE constraints, foreign keys with deliberate delete actions, stored procedures, triggers for soft deletes and the audit log, and a least-privilege role for the app. We test them with 31 automated database checks and 13 API checks.
>
> As we saw with Nawail, Fatima and Miss Maria, each role gets exactly the access it needs, and even the admin can't break the rules. Thank you."

**Running out of time?** Skip step 11 first, then step 7. Never skip step 12 (the audit log).

---

## 3. Numbers to know

| What | Number |
|---|---|
| Tables | 11: `celestial_body`, `star`, `exoplanet`, `black_hole`, `galaxy`, `facility`, `app_user`, `observation`, `project`, `project_body`, `activity_log` |
| Business rules | 13 |
| Bodies loaded | 405: 140 stars, 246 exoplanets, 10 galaxies, 9 black holes |
| Other rows | 31 facilities, 5 users, 17 observations, 5 projects, 25 project links |
| Functions / procedures | 6 functions, 8 procedures |
| Triggers | 32 triggers from 9 trigger functions |
| Views | 8 (`v_body_overview`, four detail views, `v_observation_log`, `v_project_summary`, `v_facility_stats`) |
| CHECK constraints / indexes | 26 CHECKs, 12 indexes we added |
| Tests | 31 database checks, 13 API checks |
| Demo accounts | nawail (student), hina (student), fatima (researcher), dr_omar (researcher), maria (admin) |

---

## 4. Question bank

Short answers first. If they push for more, give the second sentence.

### The idea and the interview

**Why this project? Who would use it?**
Researchers recording observations, students building study lists, and admins keeping the data clean. Existing archives are read-only and split by object type; ours is one read-write schema with rules.

**Your interviewee isn't an astronomer. Is that a problem?**
She is the kind of user we designed for: a student who uses space data for projects. Her problems (finding objects, mixed-up units, not knowing when data changed) are exactly what a database should solve.

**What did the interview change?**
Four things: unique names and one type per body; the PROJECT entity; the audit log; one fixed unit per column with CHECK ranges.

**What did she ask for that you didn't build?**
Uncertainty values, several sources per value, and export with units. They need a new measurement-and-source entity, so we left them as future work to keep to the core entities.

**How is this different from NASA Exoplanet Archive or SIMBAD?**
They answer "what is known about this object". Ours also answers "who observed it, with which facility, and which projects use it", and lets users write data safely.

### Entities and the ERD

**The brief says 6 to 8 entities. You have 11 tables. Why?**
At the conceptual level there are 6 entities: CELESTIAL_BODY (with its four subtypes), FACILITY, USER, OBSERVATION and PROJECT, plus the associative entity PROJECT_BODY. The four subtype tables are the physical form of one specialised entity, and `activity_log` is an implementation table, not a business entity. *(If they don't accept this, don't argue: say it was a design choice to model the specialisation properly.)*

**Why a supertype and subtypes instead of one big table?**
One big table would have many columns that are NULL for most rows (a galaxy has no host star). Separate tables for everything would mean observations and projects need four foreign keys. The supertype gives every body one ID that observations and projects can reference, and each subtype holds only its own attributes.

**What do disjoint and total mean?**
Disjoint: a body is only one type. Total: every body must have a subtype row.

**How do you enforce disjoint and total?**
Disjoint: a BEFORE INSERT trigger on each subtype compares the body's `body_type` with the table name. Total: a deferred constraint trigger checks at COMMIT that the subtype row exists. And `trg_body_type_locked` stops anyone changing the type afterwards.

**Why is that trigger deferred?**
The subtype row references the supertype, so the supertype row must be inserted first. Checked immediately, it would fail before the subtype row exists. Deferred, it checks at the end of the transaction, after both inserts.

**What is PROJECT_BODY? Is it a weak entity?**
An associative (junction) entity that resolves the many-to-many between PROJECT and CELESTIAL_BODY. Its primary key is the pair (`project_id`, `body_id`), and it has one attribute of its own, `added_on`.

**Give a one-to-many, a many-to-many and an optional relationship.**
One-to-many: a star hosts many exoplanets (`exoplanet.host_star_id`). Many-to-many: projects and bodies, via `project_body`. Optional: a star may belong to a galaxy (`galaxy_id` can be NULL).

**Total versus partial participation, with an example?**
Total: every exoplanet must have a host star (`host_star_id NOT NULL`). Partial: a star doesn't have to have planets.

### Normalisation

**Is your schema in 3NF? Prove it.**
Yes. 1NF: atomic values, no lists; a project's bodies are rows in `project_body`, not a list. 2NF: the only composite key is `project_body`, and `added_on` depends on the whole key. 3NF: no non-key attribute depends on another non-key attribute; the one violation we found (`bh_class` depending on `mass_solar`) we removed.

**What anomaly did removing `bh_class` prevent?**
An update anomaly: someone could change the mass and forget the class, so a 5-million-solar-mass black hole could stay labelled "stellar". Now the class is computed from the mass, so it can't disagree.

**What about BCNF?**
Every table's only determinants are its candidate keys (for example `username` and `email` in `app_user` are both unique), so it's also in BCNF.

**Isn't `distance_ly` derived? Is it stored?**
No. Only `distance_pc` is stored; light years are computed in the view `v_star_details`. That's rule 9: derived values are never stored.

### Keys and constraints

**Why surrogate keys (`GENERATED ALWAYS AS IDENTITY`)?**
Names can change and are long; a small integer key is stable and fast to join. The natural keys are still protected with UNIQUE.

**Why CHECK constraints instead of ENUM types?**
A CHECK is easy to read in the DDL and easy to change; an ENUM needs `ALTER TYPE`. Both restrict values to a fixed list.

**Show a CHECK constraint.**
`CHECK (eccentricity >= 0 AND eccentricity < 1)` on `exoplanet`, which we demoed with 1.5.

**Explain your ON DELETE choices.**
- CASCADE: deleting a project deletes its `project_body` links; deleting a body deletes its subtype row.
- RESTRICT: you can't delete a user or facility that observations refer to, and `exoplanet.host_star_id` won't let a star with planets be deleted.
- SET NULL: deleting a facility keeps its discovered planets, with "discovered by" set to NULL. `galaxy_id` on stars and black holes is also SET NULL.

Galaxies, stars with planets and bodies with observations never reach these foreign keys in practice: the soft-delete trigger cancels their delete first. The foreign keys are the second line of defence.

**What's the difference between soft and hard delete? Why soft?**
A hard delete removes the row; a soft delete sets `is_active = FALSE`. Bodies with history are soft-deleted so past observations and projects don't lose what they refer to. Only an admin can restore them.

**Why not do the soft delete in the app?**
Then anyone writing SQL directly could still hard-delete a galaxy. The trigger cancels the delete inside the database, whoever sends it.

### Functions, procedures, triggers, views

**Function versus procedure versus trigger?**
A function returns a value and can be used inside a SELECT. A procedure is run with CALL to do work, and can handle transactions and output parameters. A trigger runs automatically on INSERT, UPDATE or DELETE.

**Why use stored procedures to add a body?**
Adding a star needs two inserts (supertype and subtype). The procedure does both in one call, checks the user's role first, and returns the new ID, so every client follows the same rules.

**Why a trigger for the JWST check instead of a CHECK?**
A CHECK can only see the row being inserted. The check needs the facility's `operational_since` (another table) and `now()`, so it has to be a trigger.

**What is a view? Why use them?**
A saved query that behaves like a table. Ours join the supertype and subtype for each body type, add derived values, and keep the screens' SQL short. They store no data.

**What is SECURITY DEFINER?**
The function runs with its owner's rights, not the caller's. `fn_register_user` and `fn_authenticate` use it so they can work with `password_hash`, which the app's own account can't read.

**Show a window function, a CTE, a correlated subquery.**
All are on the Reports screen, with the SQL displayed:
- Window function: "Discovery facilities ranked" uses `RANK() OVER (ORDER BY …)`.
- CTE: "Planets in the habitable zone" uses `WITH`.
- Correlated subquery: "Largest planet in each system".

Also: `GROUP BY` with `HAVING` (stars with 3+ planets), `NOT EXISTS` (never-observed bodies), and `GROUP BY ROLLUP` (subtotals).

### Security

**How are passwords stored?**
As salted bcrypt hashes, made inside PostgreSQL with `crypt(password, gen_salt('bf'))` from pgcrypto. At login, `crypt()` hashes the typed password with the salt stored in the hash and compares. Two users with the same password get different hashes because each gets a random salt.

**How do you stop SQL injection?**
Every query is parameterised: values are sent separately as `$1`, `$2`, never pasted into the SQL text. The SQL panel shows this.

**What can the app's database account do?**
It's `celestial_app`, not the superuser. It can't create or drop tables. On `app_user` it can't read `password_hash` and can update only `role`. On `activity_log` it can only read. Registration and login go through the two SECURITY DEFINER functions.

**What if someone bypasses the app and connects to the database directly?**
The rules still hold: CHECKs, foreign keys and triggers run whoever writes. The `trg_access_*` triggers also re-check the acting user's role and ownership inside PostgreSQL.

**How does the database know which user is acting?**
Each write transaction starts with `SET app.user_id` (through `sp_set_actor`). The triggers read it, for the audit log and the access checks.

**What is middleware?**
Server code that runs before every request reaches its SQL. Ours checks the login token, reads the user's current role from the database, and blocks anyone without the right role. The database then checks the same rules again.

**Why does a role change apply immediately?**
The token only proves who you are; the role is read from `app_user` on every request.

**Can two admins demote each other at the same time and leave no admin?**
No. `trg_keep_one_admin` locks the admin rows (`FOR UPDATE`) before checking that another admin remains, so the two changes wait for each other and the second one fails.

### Transactions and concurrency

**Where do you use transactions?**
Adding a body (two inserts), editing a body (supertype and subtype updates), and every write that sets the acting user. If any statement fails, everything rolls back, so you never get a body without its subtype row.

**What happens if two people edit the same body at once?**
The edit locks the row with `SELECT … FOR UPDATE`, so the second edit waits until the first commits.

### Indexes and performance

**Which indexes did you add, and why?**
PostgreSQL indexes primary keys and UNIQUE columns automatically, but not foreign keys. We indexed every foreign key used in joins, `(body_type, is_active)` for the catalogue filter, `activity_log(changed_at DESC)` for the newest-first log, and `lower(name)` with `text_pattern_ops` for case-insensitive name search.

**Would this scale to millions of rows?**
The design would: keys and joins are indexed, and the catalogue pages 25 rows at a time with `LIMIT/OFFSET`. For very large data we'd switch to keyset paging and add full-text search.

### Data

**Where does the data come from?**
The 246 exoplanets and their host stars come from the NASA Exoplanet Archive CSV. Galaxies, black holes and a few famous stars were entered by hand. The seed script loads everything through the stored procedures, so even the sample data passed the business rules.

**Is any data made up?**
The planets and stars are real. The observations and projects are sample data for the demo, recorded by our test accounts.

### Testing

**How do you know the rules work?**
`npm run db:test` runs 31 checks against the live database; each tries to break one rule and expects the right error. `npm run test:api` runs 13 checks of login, permissions and error responses.

### Questions to deflect honestly

- **"What would you do differently?"** Add the measurement-and-source entity Zunera asked for, so each value can carry its uncertainty and source.
- **"What's the weakest part?"** The entity count: modelling the specialisation properly gave us more tables than the brief's range.
- **You don't know an answer:** "I'm not sure. I'd check it in [the DDL / the trigger file]. Can I show you where it is?" Then open `create_database.sql` and search.

---

## 5. If they ask you to run SQL live

Open psql in the third PowerShell window:
```bash
psql -U postgres -d celestial_db
```

Useful queries:
```sql
-- list tables, then describe one
\dt
\d exoplanet

-- the supertype/subtype join
SELECT b.name, s.spectral_type, s.distance_pc
FROM celestial_body b JOIN star s ON s.body_id = b.body_id LIMIT 5;

-- a CHECK constraint failing
UPDATE exoplanet SET eccentricity = 1.5 WHERE body_id = (SELECT body_id FROM celestial_body WHERE name = 'TRAPPIST-1 e');

-- a derived value from a view
SELECT name, mass_solar, bh_class, event_horizon_radius_km FROM v_black_hole_details;

-- the newest audit rows
SELECT table_name, operation, changed_at FROM activity_log ORDER BY changed_at DESC LIMIT 5;

-- list triggers on a table
SELECT tgname FROM pg_trigger WHERE tgrelid = 'celestial_body'::regclass AND NOT tgisinternal;
```

Type `\q` to leave psql. Re-run `npm --prefix server run db:setup` afterwards if you changed data.
