-- =====================================================================
-- File 06: DATABASE ROLES AND PRIVILEGES  (principle of least privilege)
--
-- The web app does NOT connect as the "postgres" superuser. It connects
-- as celestial_app, which can only read and write data. It cannot DROP
-- or ALTER tables, it can only READ the audit log, and it cannot read or
-- change password hashes.
--
-- The role's password is set by the setup script (server/scripts/setup-db.js)
-- from DB_PASSWORD in server/.env, so no password is written in this file.
-- =====================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'celestial_app') THEN
        CREATE ROLE celestial_app LOGIN;
    END IF;
END;
$$;

-- Start from nothing, then grant only what is needed
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM celestial_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM celestial_app;

GRANT USAGE ON SCHEMA public TO celestial_app;

-- CRUD on the business tables. Table privileges say WHICH tables the app
-- may write; the trg_access_* triggers (04_triggers.sql, section 7) then
-- check, row by row, whether the acting user's role allows the change.
GRANT SELECT, INSERT, UPDATE, DELETE ON
    facility, celestial_body, galaxy, star, exoplanet, black_hole,
    observation, project, project_body
TO celestial_app;

-- APP_USER is narrower:
--   * no INSERT: users are created only through fn_register_user
--   * SELECT on every column EXCEPT password_hash: only fn_authenticate
--     (SECURITY DEFINER) compares passwords, so the app cannot read hashes
--   * UPDATE of the role column only: the app cannot overwrite a
--     password hash or username
GRANT SELECT (user_id, username, email, role, institution, created_at) ON app_user TO celestial_app;
GRANT UPDATE (role) ON app_user TO celestial_app;
GRANT DELETE ON app_user TO celestial_app;

-- Read-only access to the audit trail (only the trigger writes to it)
GRANT SELECT ON activity_log TO celestial_app;

-- Read access to every view
GRANT SELECT ON
    v_body_overview, v_star_details, v_exoplanet_details, v_black_hole_details,
    v_galaxy_details, v_observation_log, v_project_summary, v_facility_stats
TO celestial_app;

-- IDENTITY columns draw numbers from sequences
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO celestial_app;

-- Functions and procedures (PUBLIC can execute functions by default in
-- PostgreSQL; we grant explicitly so the intent is documented)
GRANT EXECUTE ON ALL FUNCTIONS  IN SCHEMA public TO celestial_app;
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA public TO celestial_app;
