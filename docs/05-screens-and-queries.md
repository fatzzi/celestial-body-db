# 5. Screen-by-screen functionality and SQL

This is report section 7. For each screen: purpose, who can use it, actions, navigation, the SQL it runs, and its CRUD operations. Front-end files are in `client/src/pages/`, API routes in `server/src/routes/`. During the demo, open the **SQL** panel to show these queries live.

| # | Screen | URL | Roles | CRUD |
|---|---|---|---|---|
| 1 | Login | `/login` | anyone | R |
| 2 | Register | `/register` | anyone | C |
| 3 | Dashboard | `/` | all | R |
| 4 | Catalogue | `/bodies` | all | R |
| 5 | Body Detail | `/bodies/:id` | all (actions by role) | R, U, D, C (project link) |
| 6 | Add / Edit Body | `/bodies/new`, `/bodies/:id/edit` | admin, researcher | C, U |
| 7 | Observations | `/observations` | all read; admin/researcher write | C, R, U, D |
| 8 | Projects | `/projects` | all | C, R |
| 9 | Project Detail | `/projects/:id` | owner, admin | R, U, D, C (add body) |
| 10 | Facilities | `/facilities` | all read; admin write | C, R, U, D |
| 11 | Reports | `/reports` | all | R |
| 12 | Users | `/users` | admin | C, R, U, D |
| 13 | Activity Log | `/activity` | admin | R |

---

## 1. Login (`Login.jsx` → `routes/auth.js`)
* **Purpose:** identify the user and their role.
* **Actions:** type credentials, or click a demo account to fill them; log in; go to Register.
* **Navigation:** shown whenever nobody is logged in. Success → Dashboard.
* **SQL (READ):**
  ```sql
  SELECT user_id, username, email, role, institution
  FROM   fn_authenticate($1, $2)          -- $1 username, $2 password
  ```
  The password comparison happens inside PostgreSQL using bcrypt (`crypt()`).

## 2. Register (`Register.jsx` → `routes/auth.js`)
* **Purpose:** students create their own account. Researchers and admins are created by an admin.
* **Navigation:** from Login; success logs you in → Dashboard.
* **SQL (CREATE):**
  ```sql
  SELECT fn_register_user($1, $2, $3, 'student', $4) AS user_id
  ```
  The function hashes the password. Duplicate username or email → `UNIQUE` error → "This username is taken".

## 3. Dashboard (`Dashboard.jsx` → `routes/dashboard.js`)
* **Purpose:** totals at a glance, latest observations, quick links.
* **Navigation:** home after login. The cards link to the Catalogue filtered by type, to Observations and to Facilities.
* **SQL (READ):**
  ```sql
  -- active vs total bodies per type (aggregate FILTER)
  SELECT body_type, COUNT(*) FILTER (WHERE is_active) AS active, COUNT(*) AS total
  FROM celestial_body GROUP BY body_type ORDER BY body_type;

  -- several scalar subqueries in one statement
  SELECT (SELECT COUNT(*) FROM observation) AS observations,
         (SELECT COUNT(*) FROM facility) AS facilities,
         (SELECT COUNT(*) FROM project WHERE owner_id = $1) AS my_projects,
         (SELECT COUNT(*) FROM observation WHERE user_id = $1) AS my_observations;

  SELECT ... FROM v_observation_log ORDER BY observed_at DESC LIMIT 5;
  ```

## 4. Catalogue (`Catalogue.jsx` → `GET /api/bodies`)
* **Purpose:** search and browse all bodies.
* **Actions:** search by name; filter by type; show active, inactive (soft-deleted) or all; page through 25 at a time; open a body; **Add body** (admin/researcher).
* **Navigation:** top menu or dashboard cards → here; click a name → Body Detail; Add body → Add Body form.
* **SQL (READ):**
  ```sql
  SELECT body_id, name, body_type, is_active, summary, galaxy_name, observation_count,
         COUNT(*) OVER () AS total_rows                -- window function: total for paging
  FROM   v_body_overview
  WHERE  ($1::text IS NULL OR body_type = $1)
    AND  ($2::text IS NULL OR lower(name) LIKE '%' || lower($2) || '%')
    AND  ($3 = 'all' OR is_active = ($3 = 'active'))
  ORDER  BY name
  LIMIT  $4 OFFSET $5
  ```

## 5. Body Detail (`BodyDetail.jsx` → `GET /api/bodies/:id`)
* **Purpose:** everything about one body: stored attributes, **derived** values (computed by views and functions), related bodies, observations, and the projects it belongs to.
* **Actions:** Edit, Delete (admin/researcher), Restore (admin, for inactive bodies), Add to one of my projects (anyone), Record observation (admin/researcher). Click any related body to open it.
* **Navigation:** from Catalogue, Dashboard, Observations, Project Detail, or another body.
* **SQL (READ):**
  ```sql
  SELECT body_id, name, body_type, is_active, created_at FROM celestial_body WHERE body_id = $1;
  SELECT * FROM v_star_details WHERE body_id = $1;      -- or v_exoplanet_details / v_black_hole_details / v_galaxy_details

  -- star: its planets
  SELECT ... FROM v_exoplanet_details WHERE host_star_id = $1 ORDER BY semi_major_axis NULLS LAST;

  -- exoplanet: sibling planets (SELF-JOIN on exoplanet)
  SELECT e2.body_id, b2.name FROM exoplanet e1
  JOIN exoplanet e2 ON e2.host_star_id = e1.host_star_id AND e2.body_id <> e1.body_id
  JOIN celestial_body b2 ON b2.body_id = e2.body_id WHERE e1.body_id = $1;

  -- galaxy: stars and black holes in one list (UNION ALL)
  SELECT b.body_id, b.name, 'star' AS body_type FROM star s JOIN celestial_body b ... WHERE s.galaxy_id = $1
  UNION ALL
  SELECT b.body_id, b.name, 'black_hole' FROM black_hole h JOIN celestial_body b ... WHERE h.galaxy_id = $1;

  SELECT ... FROM v_observation_log WHERE body_id = $1 ORDER BY observed_at DESC;
  SELECT ... FROM project_body pb JOIN v_project_summary p ON p.project_id = pb.project_id WHERE pb.body_id = $1;
  ```
* **SQL (DELETE / soft delete):**
  ```sql
  BEGIN; SELECT set_config('app.user_id', $1, true);
  DELETE FROM celestial_body WHERE body_id = $1;      -- trigger may cancel it and set is_active = FALSE
  SELECT is_active FROM celestial_body WHERE body_id = $1;   -- only if 0 rows were deleted
  COMMIT;
  ```
* **SQL (UPDATE, restore):** `UPDATE celestial_body SET is_active = TRUE WHERE body_id = $1`
* **SQL (CREATE, add to project):** `CALL sp_add_body_to_project($1, $2, $3)`

## 6. Add / Edit Body (`BodyForm.jsx` → `POST` / `PUT /api/bodies`)
* **Purpose:** create a body of any type, or edit one. The fields change with the type.
* **Actions:** choose type (locked when editing), fill fields, save, cancel. Dropdowns list active stars, galaxies and facilities.
* **Navigation:** from Catalogue (Add body) or Body Detail (Edit). Save → Body Detail. Cancel → back.
* **SQL (READ, dropdowns):**
  ```sql
  SELECT body_id, name, body_type FROM celestial_body
  WHERE is_active AND ($1::text IS NULL OR body_type = $1) ORDER BY name;
  ```
* **SQL (CREATE):** one stored-procedure call per type, inside a transaction:
  ```sql
  CALL sp_add_star($1, $2, $3, $4, $5, $6, $7, $8, NULL);              -- returns p_body_id
  CALL sp_add_exoplanet($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NULL);
  CALL sp_add_black_hole($1, $2, $3, $4, $5, NULL);
  CALL sp_add_galaxy($1, $2, $3, $4, $5, $6, $7, NULL);
  ```
* **SQL (UPDATE):** two updates in one transaction, with a row lock:
  ```sql
  BEGIN; SELECT set_config('app.user_id', $1, true);
  SELECT body_type FROM celestial_body WHERE body_id = $1 FOR UPDATE;
  UPDATE celestial_body SET name = $1 WHERE body_id = $2;
  UPDATE star SET galaxy_id = $1, spectral_type = $2, effective_temp = $3,
                  stellar_mass = $4, stellar_radius = $5, distance_pc = $6
  WHERE body_id = $7;                         -- (or exoplanet / black_hole / galaxy)
  COMMIT;
  ```
* **Try in the demo:** mass −5 → "A value is outside the allowed range (rule chk_star_mass)"; a duplicate name → "A celestial body with this name already exists".

## 7. Observations (`Observations.jsx` → `routes/observations.js`)
* **Purpose:** the observation log.
* **Actions:** filter (only mine, by band); **Record** (admin/researcher); **Edit/Delete** your own (admin: any).
* **Navigation:** top menu; "Record observation" on Body Detail opens the form with the body pre-selected; body names link to Body Detail.
* **SQL:**
  ```sql
  -- READ
  SELECT ... FROM v_observation_log
  WHERE ($1::int IS NULL OR body_id = $1) AND ($2::int IS NULL OR facility_id = $2)
    AND ($3::text IS NULL OR wavelength_band = $3) AND ($4::int IS NULL OR user_id = $4)
  ORDER BY observed_at DESC;

  -- CREATE (procedure + validation trigger)
  CALL sp_record_observation($1, $2, $3, $4, $5, $6, NULL);

  -- UPDATE / DELETE: ownership is part of the WHERE clause
  UPDATE observation SET body_id = $1, facility_id = $2, observed_at = $3, wavelength_band = $4, notes = $5
  WHERE observation_id = $6 AND (user_id = $7 OR $8);
  DELETE FROM observation WHERE observation_id = $1 AND (user_id = $2 OR $3);
  ```
* **Try in the demo:** pick JWST with a 2010 date → "This facility only started operating in 2022" (trigger).

## 8. Projects (`Projects.jsx` → `routes/projects.js`)
* **Purpose:** list my projects (admin: everyone's) and create new ones.
* **Navigation:** top menu or Dashboard; click a card → Project Detail; after creating → its Project Detail.
* **SQL:**
  ```sql
  SELECT ... FROM v_project_summary WHERE owner_id = $1 OR $2 ORDER BY start_date DESC, title;  -- READ
  INSERT INTO project (owner_id, title, description, status, start_date)
  VALUES ($1, $2, $3, COALESCE($4, 'planning'), COALESCE($5::date, CURRENT_DATE))
  RETURNING project_id;                                                                         -- CREATE
  ```

## 9. Project Detail (`ProjectDetail.jsx`)
* **Purpose:** manage one project and its bodies.
* **Actions:** edit title, status, date, description; delete the project; add a body from a dropdown; remove a body.
* **Navigation:** from Projects; body names → Body Detail; Delete → Projects.
* **SQL:**
  ```sql
  SELECT ... FROM v_project_summary WHERE project_id = $1 AND (owner_id = $2 OR $3);           -- READ
  SELECT v.body_id, v.name, v.body_type, v.summary, v.is_active, pb.added_on
  FROM project_body pb JOIN v_body_overview v ON v.body_id = pb.body_id WHERE pb.project_id = $1;
  UPDATE project SET title = $1, description = $2, status = $3, start_date = $4
  WHERE project_id = $5 AND (owner_id = $6 OR $7);                                             -- UPDATE
  DELETE FROM project WHERE project_id = $1 AND (owner_id = $2 OR $3);                         -- DELETE (cascades links)
  CALL sp_add_body_to_project($1, $2, $3);                                                     -- CREATE link
  DELETE FROM project_body pb USING project p
  WHERE p.project_id = pb.project_id AND pb.project_id = $1 AND pb.body_id = $2
    AND (p.owner_id = $3 OR $4);                                                               -- DELETE link (DELETE ... USING)
  ```

## 10. Facilities (`Facilities.jsx` → `routes/facilities.js`)
* **Purpose:** telescopes and observatories, with how many planets each discovered and how many observations each hosted.
* **Actions:** everyone reads; admin adds, edits and deletes.
* **SQL:**
  ```sql
  SELECT ... FROM v_facility_stats ORDER BY name;                                            -- READ
  INSERT INTO facility (name, facility_type, country, operational_since) VALUES ($1, $2, $3, $4) RETURNING facility_id;
  UPDATE facility SET name = $1, facility_type = $2, country = $3, operational_since = $4 WHERE facility_id = $5;
  DELETE FROM facility WHERE facility_id = $1;
  ```
* **Try in the demo:** deleting **Hubble** fails (it has observations, `ON DELETE RESTRICT`). Deleting **SuperWASP** works, and WASP-12 b's "discovered by" becomes empty (`ON DELETE SET NULL`).

## 11. Reports (`Reports.jsx` → `routes/reports.js`)
* **Purpose:** analytical queries; each one shows a different SQL feature, labelled on screen with the query displayed.

| Report | SQL concept |
|---|---|
| Discoveries per year by method | GROUP BY + `COUNT(*) FILTER (WHERE ...)` pivot |
| Stars hosting 3+ planets | JOIN + GROUP BY + **HAVING** + `STRING_AGG` |
| Discovery facilities ranked | Window function **`RANK() OVER (ORDER BY ...)`** |
| Planets in the habitable zone | **CTE** (`WITH`) + calculated columns |
| Largest planet in each system | **Correlated subquery** |
| Planet size classes | Aggregates over a **view**, `SUM(COUNT(*)) OVER ()` for percentages |
| Never-observed galaxies and black holes | **NOT EXISTS** (anti-join) |
| Observations per researcher and band | **GROUP BY ROLLUP** (subtotals and grand total) |

## 12. Users (`Users.jsx` → `routes/users.js`, admin only)
* **Actions:** create a user of any role; change a role from the dropdown; delete a user (not yourself).
* **SQL:**
  ```sql
  SELECT u.user_id, u.username, ..., (SELECT COUNT(*) FROM observation o WHERE o.user_id = u.user_id) AS observations,
         (SELECT COUNT(*) FROM project p WHERE p.owner_id = u.user_id) AS projects
  FROM app_user u ORDER BY u.role, u.username;                                           -- READ (correlated subqueries)
  SELECT fn_register_user($1, $2, $3, $4, $5) AS user_id;                                 -- CREATE
  UPDATE app_user SET role = $1 WHERE user_id = $2;                                       -- UPDATE (CHECK chk_user_role)
  DELETE FROM app_user WHERE user_id = $1;                                                -- DELETE (projects CASCADE; RESTRICT if observations)
  ```
* **Try in the demo:** deleting `fatima` fails because this user has observations; deleting `hina` works and that user's projects disappear too.

## 13. Activity Log (`Activity.jsx` → `routes/activity.js`, admin only)
* **Purpose:** see who changed what. Rows are written **only** by the audit trigger.
* **Actions:** filter by table; click a row to see the full before/after JSON.
* **SQL (READ):**
  ```sql
  SELECT l.log_id, l.table_name, l.operation, l.record_id, l.changed_at,
         COALESCE(u.username, 'system') AS changed_by, l.old_data, l.new_data
  FROM activity_log l LEFT JOIN app_user u ON u.user_id = l.changed_by
  WHERE ($1::text IS NULL OR l.table_name = $1)
  ORDER BY l.changed_at DESC, l.log_id DESC LIMIT 200;
  ```
