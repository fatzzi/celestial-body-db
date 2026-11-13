-- =====================================================================
-- File 06: DATABASE ROLES AND PRIVILEGES  (principle of least privilege)
--
-- The web app does NOT connect as the "postgres" superuser. It connects
-- as celestial_app, which can only read and write data. It cannot DROP
-- or ALTER tables, and it can only READ the audit log.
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

-- CRUD on the business tables
GRANT SELECT, INSERT, UPDATE, DELETE ON
    app_user, facility, celestial_body, galaxy, star, exoplanet, black_hole,
    observation, project, project_body
TO celestial_app;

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
