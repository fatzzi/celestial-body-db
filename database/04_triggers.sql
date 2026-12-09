-- =====================================================================
-- File 04: TRIGGERS
--
-- A trigger is a function the database runs AUTOMATICALLY when a row is
-- inserted, updated or deleted. The app never calls these directly.
--
--   BEFORE trigger: runs before the change; can modify NEW, reject the
--                   change (RAISE EXCEPTION) or skip it (RETURN NULL).
--   AFTER trigger:  runs after the change; used for logging/checks.
--   CONSTRAINT trigger (DEFERRABLE INITIALLY DEFERRED): its check waits
--                   until COMMIT, so a multi-step insert can finish first.
--
-- Triggers in this file
--   1. trg_<subtype>_matches_body   BEFORE INSERT/UPDATE on each subtype
--   2. trg_body_has_subtype         deferred CONSTRAINT trigger on celestial_body
--   3. trg_body_type_locked         BEFORE UPDATE on celestial_body
--   4. trg_body_soft_delete         BEFORE DELETE on celestial_body (Rule 11)
--   5. trg_observation_validate     BEFORE INSERT/UPDATE on observation
--   6. trg_audit_<table>            AFTER INSERT/UPDATE/DELETE on main tables
--   7. trg_access_<table>           BEFORE INSERT/UPDATE/DELETE: who may write what
--   8. trg_parent_active_<table>    BEFORE INSERT/UPDATE: no links to inactive bodies
--   9. trg_keep_one_admin           BEFORE UPDATE/DELETE on app_user
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Subtype must match the supertype's body_type  (Rule 3, DISJOINT)
-- The subtype tables are named exactly like the body_type values
-- ('star', 'exoplanet', 'black_hole', 'galaxy'), so TG_TABLE_NAME tells
-- us which type this row must be.
-- Example it blocks: inserting a STAR row for a body whose type is 'galaxy'.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trgfn_subtype_matches_body()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_type VARCHAR;
BEGIN
    SELECT body_type INTO v_type FROM celestial_body WHERE body_id = NEW.body_id;

    IF v_type IS DISTINCT FROM TG_TABLE_NAME THEN
        RAISE EXCEPTION 'Body % is a "%", so it cannot have a % record',
            NEW.body_id, v_type, TG_TABLE_NAME;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_star_matches_body
    BEFORE INSERT OR UPDATE OF body_id ON star
    FOR EACH ROW EXECUTE FUNCTION trgfn_subtype_matches_body();

CREATE TRIGGER trg_exoplanet_matches_body
    BEFORE INSERT OR UPDATE OF body_id ON exoplanet
    FOR EACH ROW EXECUTE FUNCTION trgfn_subtype_matches_body();

CREATE TRIGGER trg_black_hole_matches_body
    BEFORE INSERT OR UPDATE OF body_id ON black_hole
    FOR EACH ROW EXECUTE FUNCTION trgfn_subtype_matches_body();

CREATE TRIGGER trg_galaxy_matches_body
    BEFORE INSERT OR UPDATE OF body_id ON galaxy
    FOR EACH ROW EXECUTE FUNCTION trgfn_subtype_matches_body();


-- ---------------------------------------------------------------------
-- 2. Every body must have its subtype row  (Rule 3, TOTAL participation)
-- This cannot be a normal CHECK or a normal trigger: when the
-- celestial_body row is inserted, the subtype row does not exist YET.
-- A DEFERRED constraint trigger waits until COMMIT and then checks.
-- If the subtype row is still missing, the whole transaction rolls back.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trgfn_body_has_subtype()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_found BOOLEAN;
BEGIN
    -- the body may have been deleted again in the same transaction
    IF NOT EXISTS (SELECT 1 FROM celestial_body WHERE body_id = NEW.body_id) THEN
        RETURN NULL;
    END IF;

    v_found := CASE NEW.body_type
        WHEN 'star'       THEN EXISTS (SELECT 1 FROM star       WHERE body_id = NEW.body_id)
        WHEN 'exoplanet'  THEN EXISTS (SELECT 1 FROM exoplanet  WHERE body_id = NEW.body_id)
        WHEN 'black_hole' THEN EXISTS (SELECT 1 FROM black_hole WHERE body_id = NEW.body_id)
        WHEN 'galaxy'     THEN EXISTS (SELECT 1 FROM galaxy     WHERE body_id = NEW.body_id)
    END;

    IF NOT v_found THEN
        RAISE EXCEPTION 'Body "%" (type %) has no % record; every body needs its subtype row',
            NEW.name, NEW.body_type, NEW.body_type;
    END IF;

    RETURN NULL;   -- return value of an AFTER trigger is ignored
END;
$$;

CREATE CONSTRAINT TRIGGER trg_body_has_subtype
    AFTER INSERT ON celestial_body
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION trgfn_body_has_subtype();


-- ---------------------------------------------------------------------
-- 3. body_type cannot be changed after creation
-- Changing a star into a galaxy would leave a mismatched subtype row.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trgfn_body_type_locked()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.body_type <> OLD.body_type THEN
        RAISE EXCEPTION 'The type of a body cannot be changed (was %, tried %)',
            OLD.body_type, NEW.body_type;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_body_type_locked
    BEFORE UPDATE OF body_type ON celestial_body
    FOR EACH ROW EXECUTE FUNCTION trgfn_body_type_locked();


-- ---------------------------------------------------------------------
-- 4. Soft delete  (Rule 11)
-- A galaxy, a star that hosts exoplanets, or any body with observations
-- must not disappear. Instead of deleting, we set is_active = FALSE and
-- RETURN NULL, which tells Postgres to SKIP the delete for this row.
-- The app sees "0 rows deleted" and reports "deactivated".
-- Everything else (e.g. an unobserved exoplanet) is really deleted, and
-- ON DELETE CASCADE removes its subtype row and project links.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trgfn_body_soft_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.body_type = 'galaxy'
       OR EXISTS (SELECT 1 FROM exoplanet   WHERE host_star_id = OLD.body_id)
       OR EXISTS (SELECT 1 FROM observation WHERE body_id      = OLD.body_id)
    THEN
        UPDATE celestial_body SET is_active = FALSE WHERE body_id = OLD.body_id;
        RETURN NULL;          -- cancel the physical delete
    END IF;

    RETURN OLD;               -- allow the delete
END;
$$;

CREATE TRIGGER trg_body_soft_delete
    BEFORE DELETE ON celestial_body
    FOR EACH ROW EXECUTE FUNCTION trgfn_body_soft_delete();


-- ---------------------------------------------------------------------
-- 5. Observation sanity checks
--   * cannot be dated in the future
--   * cannot observe an inactive (soft-deleted) body. This is checked only
--     when the observation is created or moved to another body, so an old
--     observation stays editable after its body is deactivated.
--   * the facility must have been operating in that year
-- These need now() and other tables, which CHECK constraints cannot do.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trgfn_observation_validate()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_since INT;
BEGIN
    IF NEW.observed_at > now() THEN
        RAISE EXCEPTION 'An observation cannot be dated in the future (%)', NEW.observed_at;
    END IF;

    IF (TG_OP = 'INSERT' OR NEW.body_id IS DISTINCT FROM OLD.body_id)
       AND NOT EXISTS (SELECT 1 FROM celestial_body WHERE body_id = NEW.body_id AND is_active) THEN
        RAISE EXCEPTION 'Body % is inactive and cannot be observed', NEW.body_id;
    END IF;

    SELECT operational_since INTO v_since FROM facility WHERE facility_id = NEW.facility_id;
    IF v_since IS NOT NULL AND EXTRACT(YEAR FROM NEW.observed_at) < v_since THEN
        RAISE EXCEPTION 'This facility only started operating in %', v_since;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_observation_validate
    BEFORE INSERT OR UPDATE ON observation
    FOR EACH ROW EXECUTE FUNCTION trgfn_observation_validate();


-- ---------------------------------------------------------------------
-- 6. Audit trail
-- One generic function logs every INSERT/UPDATE/DELETE on the tables
-- below into activity_log, with the row before (old_data) and after
-- (new_data) as JSON. TG_ARGV[0] is the name of the table's PK column.
-- changed_by comes from fn_current_app_user() (set by the API).
-- Password hashes are removed before logging.
-- ---------------------------------------------------------------------
-- SECURITY DEFINER: the function runs with its OWNER's rights, not the
-- caller's. The app role may only READ activity_log (06_roles.sql), so
-- the app cannot fake or erase log rows, yet the trigger can still write.
CREATE OR REPLACE FUNCTION trgfn_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old JSONB;
    v_new JSONB;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN v_old := to_jsonb(OLD) - 'password_hash'; END IF;
    IF TG_OP IN ('UPDATE', 'INSERT') THEN v_new := to_jsonb(NEW) - 'password_hash'; END IF;

    -- skip UPDATEs that did not actually change anything
    IF TG_OP = 'UPDATE' AND v_old = v_new THEN
        RETURN NULL;
    END IF;

    INSERT INTO activity_log (table_name, operation, record_id, changed_by, old_data, new_data)
    VALUES (TG_TABLE_NAME, TG_OP,
            (COALESCE(v_new, v_old) ->> TG_ARGV[0])::INT,
            fn_current_app_user(),
            v_old, v_new);

    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_audit_celestial_body AFTER INSERT OR UPDATE OR DELETE ON celestial_body
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('body_id');
CREATE TRIGGER trg_audit_star           AFTER INSERT OR UPDATE OR DELETE ON star
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('body_id');
CREATE TRIGGER trg_audit_exoplanet      AFTER INSERT OR UPDATE OR DELETE ON exoplanet
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('body_id');
CREATE TRIGGER trg_audit_galaxy         AFTER INSERT OR UPDATE OR DELETE ON galaxy
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('body_id');
CREATE TRIGGER trg_audit_black_hole     AFTER INSERT OR UPDATE OR DELETE ON black_hole
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('body_id');
CREATE TRIGGER trg_audit_observation    AFTER INSERT OR UPDATE OR DELETE ON observation
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('observation_id');
CREATE TRIGGER trg_audit_facility       AFTER INSERT OR UPDATE OR DELETE ON facility
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('facility_id');
CREATE TRIGGER trg_audit_project        AFTER INSERT OR UPDATE OR DELETE ON project
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('project_id');
CREATE TRIGGER trg_audit_project_body   AFTER INSERT OR UPDATE OR DELETE ON project_body
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('project_id');
CREATE TRIGGER trg_audit_app_user       AFTER INSERT OR UPDATE OR DELETE ON app_user
    FOR EACH ROW EXECUTE FUNCTION trgfn_audit('user_id');


-- ---------------------------------------------------------------------
-- 7. Access control inside the database  (Rules 2, 12, 13)
-- The web app connects as ONE database role, celestial_app, for every
-- user. The API states who is acting with
--     SELECT set_config('app.user_id', '<id>', true)
-- (server/src/db.js; the procedures do the same via sp_set_actor).
-- These triggers then check every row the app writes against that user's
-- role, so a wrong or bypassed API check cannot let a student edit the
-- catalogue, change a role or touch someone else's project.
--
--   catalogue tables  -> admin or researcher           (Rule 2)
--   facility          -> admin
--   observation       -> admin or researcher; own rows only unless admin
--   project           -> created for yourself (Rule 12); changed by the
--                        owner or an admin (Rule 13)
--   project_body      -> the project's owner or an admin (Rule 13)
--   app_user          -> sign-up creates students only; anything else
--                        needs an admin
--
-- Two cases are skipped:
--   * sessions that are not celestial_app (the database owner loading the
--     seed or doing maintenance);
--   * rows changed by another trigger or by ON DELETE CASCADE
--     (pg_trigger_depth() > 1): the statement that started the chain was
--     already checked.
-- The triggers are named trg_access_* so they run before the other
-- BEFORE triggers on the same table (PostgreSQL fires them in name order).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trgfn_check_access()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_actor INT := fn_current_app_user();
    v_role  VARCHAR;
    v_owner INT;
BEGIN
    IF session_user <> 'celestial_app' OR pg_trigger_depth() > 1 THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
    END IF;

    SELECT role INTO v_role FROM app_user WHERE user_id = v_actor;

    IF TG_TABLE_NAME IN ('celestial_body', 'galaxy', 'star', 'exoplanet', 'black_hole') THEN
        IF v_role IS NULL OR v_role NOT IN ('admin', 'researcher') THEN
            RAISE EXCEPTION 'Only admins and researchers can modify the catalogue'
                USING ERRCODE = 'insufficient_privilege';
        END IF;

    ELSIF TG_TABLE_NAME = 'facility' THEN
        IF v_role IS DISTINCT FROM 'admin' THEN
            RAISE EXCEPTION 'Only admins can change facilities'
                USING ERRCODE = 'insufficient_privilege';
        END IF;

    ELSIF TG_TABLE_NAME = 'observation' THEN
        IF v_role IS NULL OR v_role NOT IN ('admin', 'researcher') THEN
            RAISE EXCEPTION 'Only admins and researchers can record observations'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
        IF TG_OP = 'INSERT' THEN
            IF NEW.user_id IS DISTINCT FROM v_actor THEN
                RAISE EXCEPTION 'An observation can only be recorded under your own account'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
        ELSE
            IF OLD.user_id <> v_actor AND v_role <> 'admin' THEN
                RAISE EXCEPTION 'You can only change your own observations'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
            IF TG_OP = 'UPDATE' THEN
                IF NEW.user_id <> OLD.user_id THEN
                    RAISE EXCEPTION 'The observer of an observation cannot be changed'
                        USING ERRCODE = 'insufficient_privilege';
                END IF;
            END IF;
        END IF;

    ELSIF TG_TABLE_NAME = 'project' THEN
        IF v_role IS NULL THEN
            RAISE EXCEPTION 'Please log in' USING ERRCODE = 'insufficient_privilege';
        END IF;
        IF TG_OP = 'INSERT' THEN
            IF NEW.owner_id <> v_actor THEN
                RAISE EXCEPTION 'You can only create projects for yourself'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
        ELSE
            IF OLD.owner_id <> v_actor AND v_role <> 'admin' THEN
                RAISE EXCEPTION 'Only the project owner or an admin can change this project'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
            IF TG_OP = 'UPDATE' THEN
                IF NEW.owner_id <> OLD.owner_id THEN
                    RAISE EXCEPTION 'The owner of a project cannot be changed'
                        USING ERRCODE = 'insufficient_privilege';
                END IF;
            END IF;
        END IF;

    ELSIF TG_TABLE_NAME = 'project_body' THEN
        IF TG_OP = 'DELETE' THEN
            SELECT owner_id INTO v_owner FROM project WHERE project_id = OLD.project_id;
        ELSE
            SELECT owner_id INTO v_owner FROM project WHERE project_id = NEW.project_id;
        END IF;
        IF v_role IS NULL OR (v_owner IS DISTINCT FROM v_actor AND v_role <> 'admin') THEN
            RAISE EXCEPTION 'Only the project owner or an admin can change this project'
                USING ERRCODE = 'insufficient_privilege';
        END IF;

    ELSIF TG_TABLE_NAME = 'app_user' THEN
        IF TG_OP = 'INSERT' AND v_actor IS NULL THEN
            IF NEW.role <> 'student' THEN
                RAISE EXCEPTION 'Self-registration can only create student accounts'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
        ELSIF v_role IS DISTINCT FROM 'admin' THEN
            RAISE EXCEPTION 'Only admins can create, change or delete users'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END IF;

    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_access_celestial_body BEFORE INSERT OR UPDATE OR DELETE ON celestial_body
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_galaxy         BEFORE INSERT OR UPDATE OR DELETE ON galaxy
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_star           BEFORE INSERT OR UPDATE OR DELETE ON star
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_exoplanet      BEFORE INSERT OR UPDATE OR DELETE ON exoplanet
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_black_hole     BEFORE INSERT OR UPDATE OR DELETE ON black_hole
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_facility       BEFORE INSERT OR UPDATE OR DELETE ON facility
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_observation    BEFORE INSERT OR UPDATE OR DELETE ON observation
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_project        BEFORE INSERT OR UPDATE OR DELETE ON project
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_project_body   BEFORE INSERT OR UPDATE OR DELETE ON project_body
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();
CREATE TRIGGER trg_access_app_user       BEFORE INSERT OR UPDATE OR DELETE ON app_user
    FOR EACH ROW EXECUTE FUNCTION trgfn_check_access();


-- ---------------------------------------------------------------------
-- 8. Nothing new may be attached to an inactive body  (Rule 11)
-- A planet cannot be given an inactive host star, and a star or black
-- hole cannot be placed in an inactive galaxy, on INSERT or when the
-- link is changed. Existing links to a body that is later deactivated
-- are kept, so old records stay editable.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trgfn_parent_must_be_active()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_parent     INT;
    v_old_parent INT;
BEGIN
    IF TG_TABLE_NAME = 'exoplanet' THEN
        v_parent := NEW.host_star_id;
        IF TG_OP = 'UPDATE' THEN v_old_parent := OLD.host_star_id; END IF;
    ELSE
        v_parent := NEW.galaxy_id;
        IF TG_OP = 'UPDATE' THEN v_old_parent := OLD.galaxy_id; END IF;
    END IF;

    IF v_parent IS NULL OR v_parent IS NOT DISTINCT FROM v_old_parent THEN
        RETURN NEW;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM celestial_body WHERE body_id = v_parent AND is_active) THEN
        RAISE EXCEPTION '% % is inactive, so nothing new can be linked to it',
            CASE WHEN TG_TABLE_NAME = 'exoplanet' THEN 'Host star' ELSE 'Galaxy' END, v_parent;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_parent_active_exoplanet
    BEFORE INSERT OR UPDATE OF host_star_id ON exoplanet
    FOR EACH ROW EXECUTE FUNCTION trgfn_parent_must_be_active();
CREATE TRIGGER trg_parent_active_star
    BEFORE INSERT OR UPDATE OF galaxy_id ON star
    FOR EACH ROW EXECUTE FUNCTION trgfn_parent_must_be_active();
CREATE TRIGGER trg_parent_active_black_hole
    BEFORE INSERT OR UPDATE OF galaxy_id ON black_hole
    FOR EACH ROW EXECUTE FUNCTION trgfn_parent_must_be_active();


-- ---------------------------------------------------------------------
-- 9. At least one admin must always exist
-- Blocks deleting or demoting the last admin, for every session.
-- The FOR UPDATE lock makes two admins demoting each other at the same
-- moment wait for one another, so they cannot both succeed.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trgfn_keep_one_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.role = 'admin' AND (TG_OP = 'DELETE' OR NEW.role <> 'admin') THEN
        PERFORM 1 FROM app_user WHERE role = 'admin' FOR UPDATE;
        IF NOT EXISTS (SELECT 1 FROM app_user WHERE role = 'admin' AND user_id <> OLD.user_id) THEN
            RAISE EXCEPTION 'At least one admin must remain';
        END IF;
    END IF;

    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_keep_one_admin
    BEFORE UPDATE OF role OR DELETE ON app_user
    FOR EACH ROW EXECUTE FUNCTION trgfn_keep_one_admin();
