-- =====================================================================
-- Celestial Body Database  |  CS 341 Database Systems, Fall 2026
-- File 01: SCHEMA (DDL)
--
-- Creates every table with its keys and constraints.
-- Run order: 01_schema -> 02_functions -> 03_procedures -> 04_triggers
--            -> 05_views -> 06_seed   (setup.ps1 / create_database.sql do this)
--
-- Concepts shown here:
--   * PRIMARY KEY, FOREIGN KEY, UNIQUE, NOT NULL, CHECK, DEFAULT
--   * IDENTITY columns (auto-numbered surrogate keys)
--   * Supertype/subtype (IS-A) design: subtypes share the supertype's PK
--   * Many-to-many relationship resolved with a junction table
--   * Referential actions: ON DELETE CASCADE / RESTRICT / SET NULL
--   * Indexes on foreign keys and search columns
-- =====================================================================

-- pgcrypto gives us crypt() and gen_salt() for password hashing.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- APP_USER  (called USER in the ERD; "user" is a reserved word in SQL)
-- ---------------------------------------------------------------------
CREATE TABLE app_user (
    user_id        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username       VARCHAR(50)  NOT NULL UNIQUE,
    email          VARCHAR(255) NOT NULL UNIQUE,
    password_hash  TEXT         NOT NULL,            -- bcrypt hash, never the plain password
    role           VARCHAR(20)  NOT NULL DEFAULT 'student',
    institution    VARCHAR(150),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT chk_user_role     CHECK (role IN ('admin', 'researcher', 'student')),   -- Rule 1
    CONSTRAINT chk_user_email    CHECK (email LIKE '%_@_%._%'),
    CONSTRAINT chk_user_username CHECK (length(username) >= 3)
);

-- ---------------------------------------------------------------------
-- FACILITY  (telescopes, observatories, space missions)
-- ---------------------------------------------------------------------
CREATE TABLE facility (
    facility_id        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name               VARCHAR(150) NOT NULL UNIQUE,
    facility_type      VARCHAR(30)  NOT NULL,
    country            VARCHAR(80),
    operational_since  INT,

    CONSTRAINT chk_facility_type CHECK (facility_type IN
        ('space_telescope', 'ground_observatory', 'radio_array', 'survey')),
    CONSTRAINT chk_facility_year CHECK (operational_since BETWEEN 1600 AND 2100)
);

-- ---------------------------------------------------------------------
-- CELESTIAL_BODY  (supertype)
-- Every body is exactly one of the four subtypes (Rule 3).
-- Disjointness is enforced by trg_subtype_matches_body (04_triggers.sql);
-- total participation by the deferred constraint trigger trg_body_has_subtype.
-- ---------------------------------------------------------------------
CREATE TABLE celestial_body (
    body_id     INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    body_type   VARCHAR(20)  NOT NULL,
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE,   -- soft delete flag (Rule 11)
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT uq_body_name   UNIQUE (name),                                          -- Rule 4
    CONSTRAINT chk_body_type  CHECK (body_type IN ('star', 'exoplanet', 'black_hole', 'galaxy'))
);

-- ---------------------------------------------------------------------
-- GALAXY  (subtype)
-- ---------------------------------------------------------------------
CREATE TABLE galaxy (
    body_id             INT PRIMARY KEY
                        REFERENCES celestial_body(body_id) ON DELETE CASCADE,
    morphology          VARCHAR(20) NOT NULL,
    redshift            NUMERIC(10,6),          -- can be negative (blueshift), e.g. Andromeda
    distance_mpc        NUMERIC(12,4),          -- 0 for our own Milky Way
    diameter_kpc        NUMERIC(10,2),
    apparent_magnitude  NUMERIC(6,2),           -- brighter objects have smaller (even negative) values

    CONSTRAINT chk_galaxy_morph    CHECK (morphology IN
        ('spiral', 'barred_spiral', 'elliptical', 'lenticular', 'irregular', 'dwarf')),
    CONSTRAINT chk_galaxy_redshift CHECK (redshift > -1),
    CONSTRAINT chk_galaxy_distance CHECK (distance_mpc >= 0),
    CONSTRAINT chk_galaxy_diameter CHECK (diameter_kpc > 0)
);

-- ---------------------------------------------------------------------
-- STAR  (subtype)
-- A star belongs to at most one galaxy (Rule 6) -> nullable FK.
-- ---------------------------------------------------------------------
CREATE TABLE star (
    body_id         INT PRIMARY KEY
                    REFERENCES celestial_body(body_id) ON DELETE CASCADE,
    galaxy_id       INT REFERENCES galaxy(body_id) ON DELETE SET NULL,
    spectral_type   VARCHAR(20),
    effective_temp  NUMERIC(8,1),     -- Kelvin
    stellar_mass    NUMERIC(10,4),    -- solar masses
    stellar_radius  NUMERIC(10,4),    -- solar radii
    distance_pc     NUMERIC(14,8),    -- parsecs from Earth

    -- Rule 8: physical quantities must be positive
    CONSTRAINT chk_star_temp     CHECK (effective_temp > 0),
    CONSTRAINT chk_star_mass     CHECK (stellar_mass > 0),
    CONSTRAINT chk_star_radius   CHECK (stellar_radius > 0),
    CONSTRAINT chk_star_distance CHECK (distance_pc > 0)
);

-- ---------------------------------------------------------------------
-- EXOPLANET  (subtype)
-- Exactly one host star (Rule 5) -> NOT NULL FK.
-- Discovery facility is optional (Rule 7) -> nullable FK.
-- ---------------------------------------------------------------------
CREATE TABLE exoplanet (
    body_id                    INT PRIMARY KEY
                               REFERENCES celestial_body(body_id) ON DELETE CASCADE,
    host_star_id               INT NOT NULL
                               REFERENCES star(body_id) ON DELETE RESTRICT,
    discovered_by_facility_id  INT
                               REFERENCES facility(facility_id) ON DELETE SET NULL,
    discovery_method           VARCHAR(40),
    discovery_year             INT,
    orbital_period             NUMERIC(16,6),   -- days
    semi_major_axis            NUMERIC(12,6),   -- AU
    eccentricity               NUMERIC(6,4),
    planet_radius              NUMERIC(10,4),   -- Earth radii
    planet_mass                NUMERIC(12,4),   -- Earth masses

    CONSTRAINT chk_planet_method CHECK (discovery_method IN
        ('Transit', 'Radial Velocity', 'Imaging', 'Microlensing', 'Astrometry',
         'Transit Timing Variations', 'Eclipse Timing Variations',
         'Orbital Brightness Modulation', 'Pulsar Timing', 'Other')),
    CONSTRAINT chk_planet_year   CHECK (discovery_year BETWEEN 1989 AND 2100),
    -- Rule 8
    CONSTRAINT chk_planet_period CHECK (orbital_period > 0),
    CONSTRAINT chk_planet_sma    CHECK (semi_major_axis > 0),
    CONSTRAINT chk_planet_ecc    CHECK (eccentricity >= 0 AND eccentricity < 1),
    CONSTRAINT chk_planet_radius CHECK (planet_radius > 0),
    CONSTRAINT chk_planet_mass   CHECK (planet_mass > 0)
);

-- ---------------------------------------------------------------------
-- BLACK_HOLE  (subtype)
-- bh_class and event-horizon radius are NOT stored: both are fully
-- determined by mass_solar, so storing them would create a transitive
-- dependency (body_id -> mass_solar -> bh_class) and break 3NF.
-- They are computed by fn_bh_class() / fn_schwarzschild_radius_km()
-- and exposed in the view v_black_hole_details.
-- ---------------------------------------------------------------------
CREATE TABLE black_hole (
    body_id     INT PRIMARY KEY
                REFERENCES celestial_body(body_id) ON DELETE CASCADE,
    galaxy_id   INT REFERENCES galaxy(body_id) ON DELETE SET NULL,
    mass_solar  NUMERIC(20,4) NOT NULL,
    spin        NUMERIC(4,3),             -- dimensionless, 0 (no spin) to 1 (maximal)

    CONSTRAINT chk_bh_mass CHECK (mass_solar > 0),
    CONSTRAINT chk_bh_spin CHECK (spin BETWEEN 0 AND 1)
);

-- ---------------------------------------------------------------------
-- OBSERVATION
-- Exactly one user, one facility, one body (Rule 10).
-- ON DELETE RESTRICT: you cannot delete a user/facility/body that has
-- observations; history must be preserved.
-- ---------------------------------------------------------------------
CREATE TABLE observation (
    observation_id   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    body_id          INT NOT NULL REFERENCES celestial_body(body_id) ON DELETE RESTRICT,
    facility_id      INT NOT NULL REFERENCES facility(facility_id)   ON DELETE RESTRICT,
    user_id          INT NOT NULL REFERENCES app_user(user_id)       ON DELETE RESTRICT,
    observed_at      TIMESTAMPTZ NOT NULL,
    wavelength_band  VARCHAR(20) NOT NULL,
    notes            TEXT,

    CONSTRAINT chk_obs_band CHECK (wavelength_band IN
        ('radio', 'microwave', 'infrared', 'optical', 'ultraviolet', 'x-ray', 'gamma-ray'))
);

-- ---------------------------------------------------------------------
-- PROJECT
-- Owned by exactly one user (Rule 12). Deleting a user deletes their projects.
-- ---------------------------------------------------------------------
CREATE TABLE project (
    project_id   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id     INT NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
    title        VARCHAR(150) NOT NULL,
    description  TEXT,
    status       VARCHAR(20) NOT NULL DEFAULT 'planning',
    start_date   DATE        NOT NULL DEFAULT CURRENT_DATE,

    CONSTRAINT chk_project_status CHECK (status IN ('planning', 'active', 'completed', 'archived')),
    CONSTRAINT uq_project_owner_title UNIQUE (owner_id, title)   -- no duplicate titles per user
);

-- ---------------------------------------------------------------------
-- PROJECT_BODY  (junction table for the PROJECT <-> CELESTIAL_BODY M:N)
-- Composite primary key stops a body being added twice to one project.
-- ---------------------------------------------------------------------
CREATE TABLE project_body (
    project_id  INT  NOT NULL REFERENCES project(project_id)       ON DELETE CASCADE,
    body_id     INT  NOT NULL REFERENCES celestial_body(body_id)   ON DELETE CASCADE,
    added_on    DATE NOT NULL DEFAULT CURRENT_DATE,

    PRIMARY KEY (project_id, body_id)
);

-- ---------------------------------------------------------------------
-- ACTIVITY_LOG  (audit trail, filled only by the audit trigger)
-- Not part of the business ERD; it is an implementation table that
-- records who changed what. JSONB stores the old/new row images.
-- ---------------------------------------------------------------------
CREATE TABLE activity_log (
    log_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    table_name  VARCHAR(50) NOT NULL,
    operation   VARCHAR(10) NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    record_id   INT,
    changed_by  INT REFERENCES app_user(user_id) ON DELETE SET NULL,
    changed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    old_data    JSONB,
    new_data    JSONB
);

-- ---------------------------------------------------------------------
-- INDEXES
-- PostgreSQL indexes primary keys and UNIQUE columns automatically,
-- but NOT foreign keys. We index FKs used in joins and filters.
-- ---------------------------------------------------------------------
CREATE INDEX idx_star_galaxy          ON star(galaxy_id);
CREATE INDEX idx_bh_galaxy            ON black_hole(galaxy_id);
CREATE INDEX idx_exoplanet_host       ON exoplanet(host_star_id);
CREATE INDEX idx_exoplanet_facility   ON exoplanet(discovered_by_facility_id);
CREATE INDEX idx_obs_body             ON observation(body_id);
CREATE INDEX idx_obs_user             ON observation(user_id);
CREATE INDEX idx_obs_facility         ON observation(facility_id);
CREATE INDEX idx_project_owner        ON project(owner_id);
CREATE INDEX idx_project_body_body    ON project_body(body_id);
CREATE INDEX idx_body_type_active     ON celestial_body(body_type, is_active);
-- Expression index: makes case-insensitive name search fast (WHERE lower(name) LIKE ...)
CREATE INDEX idx_body_name_lower      ON celestial_body(lower(name) text_pattern_ops);
CREATE INDEX idx_log_changed_at       ON activity_log(changed_at DESC);
