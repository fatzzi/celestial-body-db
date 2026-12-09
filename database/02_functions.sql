-- =====================================================================
-- File 02: FUNCTIONS
--
-- A FUNCTION returns a value and can be used inside a SELECT.
-- (Compare with PROCEDURES in 03, which are run with CALL and can
--  control transactions.)
--
-- Concepts shown here:
--   * SQL and PL/pgSQL functions, IMMUTABLE vs STABLE vs VOLATILE
--   * RETURNS TABLE (a function that behaves like a table)
--   * Password hashing inside the database with pgcrypto
--   * Raising errors with custom messages
-- =====================================================================

-- ---------------------------------------------------------------------
-- fn_bh_class(mass)  -> 'stellar' | 'intermediate' | 'supermassive'
-- Implements Rule 9. Because the class is DERIVED from mass we compute
-- it instead of storing it (keeps BLACK_HOLE in 3NF).
-- IMMUTABLE = same input always gives same output, so Postgres may
-- cache it and it can be used in indexes.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_bh_class(p_mass_solar NUMERIC)
RETURNS VARCHAR
LANGUAGE sql IMMUTABLE
AS $$
    SELECT CASE
        WHEN p_mass_solar < 100       THEN 'stellar'
        WHEN p_mass_solar < 100000    THEN 'intermediate'
        ELSE                               'supermassive'
    END;
$$;

-- ---------------------------------------------------------------------
-- fn_schwarzschild_radius_km(mass)
-- Event-horizon radius: Rs = 2GM/c^2 = 2.953 km per solar mass.
-- Another derived attribute that we compute rather than store.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_schwarzschild_radius_km(p_mass_solar NUMERIC)
RETURNS NUMERIC
LANGUAGE sql IMMUTABLE
AS $$
    SELECT round(2.953 * p_mass_solar, 3);
$$;

-- ---------------------------------------------------------------------
-- fn_register_user(...) -> new user_id
-- Hashes the password with bcrypt (gen_salt('bf')) before storing it.
-- The plain-text password never touches a table.
-- SECURITY DEFINER: runs with the owner's rights, because the app role
-- has no INSERT privilege on app_user (06_roles.sql). This function is
-- the ONLY way the app can create a user. Who may create which role is
-- checked by the trigger trg_access_app_user (04_triggers.sql).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_register_user(
    p_username     VARCHAR,
    p_email        VARCHAR,
    p_password     TEXT,
    p_role         VARCHAR DEFAULT 'student',
    p_institution  VARCHAR DEFAULT NULL
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id INT;
BEGIN
    IF length(p_password) < 6 THEN
        RAISE EXCEPTION 'Password must be at least 6 characters';
    END IF;

    INSERT INTO app_user (username, email, password_hash, role, institution)
    VALUES (p_username, lower(p_email), crypt(p_password, gen_salt('bf')), p_role, p_institution)
    RETURNING user_id INTO v_user_id;

    RETURN v_user_id;
END;
$$;

-- ---------------------------------------------------------------------
-- fn_authenticate(username, password) -> the matching user (0 or 1 row)
-- crypt(entered, stored_hash) re-hashes the entered password with the
-- salt stored inside the hash; if it equals the stored hash, it matches.
-- SECURITY DEFINER: the app role cannot read the password_hash column
-- (06_roles.sql), so only this function can compare passwords. It returns
-- the user's details, never the hash.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_authenticate(p_username VARCHAR, p_password TEXT)
RETURNS TABLE (user_id INT, username VARCHAR, email VARCHAR, role VARCHAR, institution VARCHAR)
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT u.user_id, u.username, u.email, u.role, u.institution
    FROM   app_user u
    WHERE  u.username = p_username
      AND  u.password_hash = crypt(p_password, u.password_hash);
$$;

-- ---------------------------------------------------------------------
-- fn_can_edit_catalog(user_id) -> TRUE for admins and researchers (Rule 2)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_can_edit_catalog(p_user_id INT)
RETURNS BOOLEAN
LANGUAGE sql STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM app_user
        WHERE user_id = p_user_id AND role IN ('admin', 'researcher')
    );
$$;

-- ---------------------------------------------------------------------
-- fn_current_app_user() -> the app user making the current request.
-- The API runs  SELECT set_config('app.user_id', '<id>', true)  inside
-- each write transaction, so triggers know who made the change.
-- Returns NULL when nothing is set (e.g. when loading seed data).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_current_app_user()
RETURNS INT
LANGUAGE sql STABLE
AS $$
    SELECT NULLIF(current_setting('app.user_id', true), '')::INT;
$$;
