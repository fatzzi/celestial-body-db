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
--   * cannot observe an inactive (soft-deleted) body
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

    IF NOT EXISTS (SELECT 1 FROM celestial_body WHERE body_id = NEW.body_id AND is_active) THEN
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
