# 4. Application design

## Stack

| Layer | Technology | Folder |
|---|---|---|
| Front end | **React 19** (built with Vite), React Router for pages | `client/` |
| API | **Node.js + Express 5** | `server/src/` |
| Database driver | **`pg`** (node-postgres): plain SQL, no ORM | `server/src/db.js` |
| Database | **PostgreSQL** (16 in WSL on the development laptop; any version 14+ works) | `database/` |
| Login tokens | `jsonwebtoken` (JWT) | `server/src/auth.js` |

**Why no ORM?** An ORM (Sequelize, Prisma) writes SQL for you and hides it. For a databases course we want every query hand-written and visible, so we can explain each one.

## How the app connects to PostgreSQL

`server/src/db.js`:

```js
const pool = new Pool({ host, port, database, user: 'celestial_app', password, max: 10 });
```

* **Connection pool.** Opening a database connection is slow, so the pool keeps up to 10 open and lends one to each query.
* **Settings** come from `server/.env` (host, port, database, user, password). The file is not committed to git.
* **Parameterised queries.** Every query is `pool.query(sql, [values])` with `$1, $2 …` placeholders. Values travel separately from the SQL text, so input like `'; DROP TABLE star; --` is treated as a plain string. This is how SQL injection is prevented.

Example from `routes/bodies.js`:

```js
await query(
  `SELECT body_id, name, body_type, ... FROM v_body_overview
   WHERE ($1::text IS NULL OR body_type = $1)
     AND ($2::text IS NULL OR lower(name) LIKE '%' || lower($2) || '%') ...`,
  [type, search, ...]
);
```

The `($1 IS NULL OR column = $1)` pattern lets **one** query handle every combination of optional filters.

## Transactions in the app

`db.transaction(userId, work)` borrows **one** connection and runs:

```
BEGIN
SELECT set_config('app.user_id', '<id>', true)   -- tells the audit trigger who is acting
... the route's queries ...
COMMIT        (or ROLLBACK if anything threw an error)
```

Used for every write. The clearest example is **Edit Body** (`PUT /api/bodies/:id`): it runs `SELECT ... FOR UPDATE` (locks the row so two editors cannot clash), then updates `celestial_body.name` and then the subtype row. If the subtype update breaks a CHECK constraint, the name change is rolled back as well. Both changes happen, or neither does.

## Login and roles

1. The Login screen sends username and password to `POST /api/auth/login`.
2. The API runs `SELECT ... FROM fn_authenticate($1, $2)`. The password check happens **inside PostgreSQL** with bcrypt.
3. On success the API returns a **JWT**: a token containing `{user_id, username, role}`, signed with `JWT_SECRET`. The browser keeps it in localStorage and sends it as `Authorization: Bearer <token>` on every request.
4. `requireLogin` middleware verifies the signature, then **reads the user's current role from `app_user`**. The role inside the token is not trusted, so a role change or deleted account takes effect on the next request.
5. `requireRole('admin', 'researcher')` blocks students from catalogue changes (Rule 2). **The database checks again**, in the procedures and in the `trg_access_*` triggers.
6. After 5 wrong passwords for one username from one address, login is refused (HTTP 429) for 15 minutes.
7. Passwords are **never** sent back in the SQL panel: `query(sql, params, { secret: [i] })` replaces those parameters with `********` before the log is returned.
8. "Only my own" rules are written into the SQL itself, e.g. `DELETE FROM observation WHERE observation_id = $1 AND (user_id = $2 OR $3)` where `$3` is "is admin". If 0 rows change, the API answers 403.

## Errors: letting the database explain itself

When PostgreSQL rejects something, the API (`server/src/index.js`, error handler) turns the error **code** into a friendly message:

| Code | Meaning | Example message |
|---|---|---|
| 23505 | unique_violation | "A celestial body with this name already exists" |
| 23503 | foreign_key_violation | "This facility has observations, so it cannot be deleted" |
| 23514 | check_violation | "A value is outside the allowed range (rule chk_star_mass)" |
| 23502 | not_null_violation | "A required field is missing" |
| 42501 | insufficient_privilege | message from our procedure |
| P0001 | `RAISE EXCEPTION` in our trigger or procedure | the trigger's own message, e.g. "An observation cannot be dated in the future" |
| 22001 | string_data_right_truncation | "A text value is too long" |
| 22007 / 22008 | invalid or out-of-range date | "A date or time has the wrong format" |
| — | body is not valid JSON | "The request body is not valid JSON" (400) |

The form inputs deliberately have **no** min/max limits in the browser, so during the demo you can type a wrong value and watch the **database** reject it.

## The SQL panel

Every request records the SQL it runs (`AsyncLocalStorage` in `db.js`), and every response is `{ data, sql }`. The yellow **SQL** button (bottom right) opens a drawer listing, newest first, each request with its statements and parameter values. Rejected requests are outlined in red. Use it in the viva to answer "what query does this screen run?" without opening the code.

## Request lifecycle (example: a researcher adds an exoplanet)

```mermaid
sequenceDiagram
    participant B as Browser (BodyForm.jsx)
    participant A as Express (routes/bodies.js)
    participant D as PostgreSQL
    B->>A: POST /api/bodies {body_type:'exoplanet', ...} + token
    A->>A: requireLogin, canEditCatalog
    A->>D: BEGIN; set_config('app.user_id', ...)
    A->>D: CALL sp_add_exoplanet($1..$11, NULL)
    D->>D: sp_assert_can_edit, host star active?
    D->>D: INSERT celestial_body → trg_audit
    D->>D: INSERT exoplanet → trg_exoplanet_matches_body, CHECKs, trg_audit
    D-->>A: p_body_id = 412
    A->>D: COMMIT → deferred trg_body_has_subtype passes
    A-->>B: {data:{body_id:412}, sql:[...]}
    B->>B: navigate to /bodies/412
```

## Main user journeys

```mermaid
flowchart TD
    L[Login] -->|student / researcher / admin| D[Dashboard]
    L --> R[Register as student] --> D
    D --> C[Catalogue]
    C -->|click a name| BD[Body Detail]
    BD -->|Edit| BF[Add/Edit Body form]
    C -->|Add body| BF
    BF -->|saved| BD
    BD -->|Delete| X{Galaxy / host star / observed?}
    X -->|yes| BD2[stays, marked inactive]
    X -->|no| C
    BD -->|Record observation| O[Observations]
    BD -->|Add to my project| PD[Project Detail]
    D --> P[Projects] -->|open / create| PD
    PD -->|click body| BD
    D --> RP[Reports]
    D --> F[Facilities]
    D -->|admin| U[Users]
    D -->|admin| AL[Activity Log]
```

## Wireframes

The brief asks for wireframes or sketches. The finished screens follow this layout, so screenshots of the running app (or quick sketches redrawn from them) work for the report:

```
+--------------------------------------------------------------------------+
| (o) Celestial DB  Dashboard Catalogue Observations Projects ...  user [x] |
+--------------------------------------------------------------------------+
|  Page title                                         [C R U D] [Action]   |
|  subtitle                                                                |
|  +-------------------- filters / form card -------------------------+    |
|  | [ search........ ] [type v] [status v] [Search]                  |    |
|  +------------------------------------------------------------------+    |
|  +-------------------- table / detail card -------------------------+    |
|  | NAME        TYPE     SUMMARY                     GALAXY    OBS   |    |
|  | TRAPPIST-1  (Star)   M8.0 V star, 12.43 pc       Milky Way   0   |    |
|  +------------------------------------------------------------------+    |
|                                                              ( SQL )    |
+--------------------------------------------------------------------------+
```

The **[C R U D]** badge at the top right of each screen highlights the operations that screen performs, which matches report section 7.
