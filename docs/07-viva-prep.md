# 7. Viva preparation

Short answers you should be able to give in your own words. Each team member should be able to answer **all** of these, not just their own part.

## Design

**Q: Why did you choose a supertype/subtype design?**
All four body types share name, type, status and date, and they all appear in observations and projects. With one supertype, `observation.body_id` is a single foreign key. Each subtype keeps only its own columns, so there are no NULL-filled columns, and rules such as "a planet must have a host star" can be NOT NULL.

**Q: How do you make sure a body is exactly one subtype?**
*Disjoint:* a BEFORE INSERT trigger on each subtype compares the body's `body_type` with the table name. *Total:* a deferred constraint trigger checks at COMMIT that the subtype row exists. `body_type` cannot be changed afterwards (another trigger).

**Q: Why is that second trigger deferred?**
When the supertype row is inserted, the subtype row cannot exist yet because it references the supertype. A normal trigger would always fail. Deferring it to COMMIT lets both inserts finish first.

**Q: Show that your schema is in 3NF.**
Every non-key column depends only on the key. We never copy names into other tables (we join instead). The one violation in Milestone 1 was `black_hole.bh_class`: mass → class is a functional dependency between non-key columns, which is transitive. We removed the column and compute the class with `fn_bh_class()` in a view.

**Q: Your junction table has a composite key. Is it in 2NF?**
Yes. Its only non-key column, `added_on`, describes the (project, body) pair, so it depends on the whole key.

**Q: Why surrogate keys instead of the body name?**
Names can be corrected or renamed. An integer key never changes, so foreign keys never need updating, and it is smaller to index. We still keep the name UNIQUE.

**Q: Why ON DELETE RESTRICT for observations but CASCADE for subtypes?**
A subtype row means nothing without its body, so it goes too (CASCADE). An observation is history, so we refuse to delete a facility or user that has one (RESTRICT). Bodies with observations are soft-deleted by the trigger anyway.

**Q: What is soft delete and why use it?**
Instead of removing the row we set `is_active = FALSE`. Galaxies, stars with planets and observed bodies keep their history and links, and an admin can restore them. The BEFORE DELETE trigger does it automatically by returning NULL, which skips the delete.

## Procedures, triggers, transactions

**Q: Difference between a function and a procedure?**
A function returns a value and is used inside a query (`SELECT fn_bh_class(5)`). A procedure is run with `CALL`, returns values through INOUT parameters, and in PostgreSQL can also control transactions. We use procedures for multi-step writes.

**Q: Why put rules in the database and not just the app?**
Anyone who connects some other way (psql, another app, a bug in our API) still cannot break them. The API checks too, which gives faster and friendlier errors; this is defence in depth.

**Q: Give an example of a transaction in your app.**
Edit Body: BEGIN, lock the row with `SELECT … FOR UPDATE`, update the name, update the subtype, COMMIT. If the second update fails a CHECK, ROLLBACK undoes the first. (`server/src/db.js`, `transaction()`.)

**Q: What does `FOR UPDATE` do?**
It locks the selected row until the transaction ends, so two people editing the same body at the same moment cannot overwrite each other's half-finished changes.

**Q: How does the audit log know which app user made a change, if the app always logs in as `celestial_app`?**
In each write transaction the API runs `set_config('app.user_id', <id>, true)`. The trigger reads it with `current_setting`. The `true` makes it last only for that transaction.

**Q: The app always logs in as `celestial_app`. Can't it just bypass the role rules with a direct UPDATE?**
No. Table privileges decide which tables `celestial_app` can touch. The `trg_access_*` triggers then check every row against the role of the user the API says is acting (`app.user_id`). A direct `UPDATE app_user SET role = 'admin'` run as a student fails with "Only admins can create, change or delete users". The app also cannot read or overwrite password hashes, because its privileges on `app_user` are column-level. The database does trust the API to report *who* is acting; it does not trust the API's checks of what that user may do. `db:test` shows each case.

**Q: What if an admin demotes the last admin?**
The trigger `trg_keep_one_admin` refuses: "At least one admin must remain". It locks the admin rows first, so two admins demoting each other at the same moment cannot both succeed.

**Q: Why is the audit trigger SECURITY DEFINER?**
The app role can only SELECT from `activity_log`, so it cannot forge or delete entries. SECURITY DEFINER makes the trigger function run with its owner's rights, so the trigger can still insert.

**Q: Why are some rules triggers and not CHECK constraints?**
A CHECK sees only the row being written. "Not in the future" needs `now()`, and "facility existed then" needs the facility table, so those need a trigger.

## Application

**Q: How does your app connect to PostgreSQL?**
Express uses the `pg` driver with a connection pool (`server/src/db.js`). Host, port, database, user and password come from `server/.env`. It connects as the limited role `celestial_app`.

**Q: How do you prevent SQL injection?**
Every query uses placeholders (`$1`, `$2`). The SQL text and the values are sent separately, so a value is never executed as SQL. We never build SQL by gluing strings together with user input. The one place a name is inserted into SQL (the detail view name) comes from a fixed list in our code, not from the user.

**Q: How are passwords stored?**
As bcrypt hashes made by `crypt(password, gen_salt('bf'))` from pgcrypto. Each hash has its own random salt. To log in, `crypt(attempt, stored_hash)` re-hashes with the same salt and compares.

**Q: How do roles work?**
After login the API signs a token with the user's id. On every request the middleware verifies it and **reads the user's current role from the database**, so a demoted or deleted user loses access at once, not when the token expires. Students are blocked from catalogue writes by the API and again in the database, by `sp_assert_can_edit` and the `trg_access_*` triggers. "Only my own" rules are part of the SQL WHERE clause and are checked again by the triggers. Login is limited to 5 wrong passwords per username and address in 15 minutes.

**Q: Why no ORM?**
So every query is hand-written SQL that we can explain. The SQL panel shows them live.

## Data

**Q: Where does your data come from?**
Exoplanets and host stars come from the NASA Exoplanet Archive (table `pscomppars`): every planet within 15 parsecs plus some famous systems. That is 246 planets and 133 stars. Galaxies, black holes and a few bright stars were added by hand from public values. `database/data/build_seed.py` turns the CSV into SQL that calls our own procedures.

**Q: How did you normalise the NASA data?**
The CSV has one row per planet, with the star's columns repeated on each row. We store each star once and give each planet a `host_star_id`.

## Things to be ready to do live

* Run `npm --prefix server run db:test` and explain any line.
* Open the SQL panel on any screen and explain the query.
* Trigger an error on purpose: negative mass, duplicate name, JWST observation in 2010, a student editing someone else's project.
* Delete the Milky Way and show that it is still there, marked inactive. Then restore it as admin.
* Show the Activity Log entry your action created.
