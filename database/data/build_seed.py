"""
Builds database/07_seed.sql (sample data) from:
  * nasa_exoplanets.csv  - real data downloaded from the NASA Exoplanet Archive
                           (table pscomppars, all planets within 15 parsecs
                           plus a few famous systems)
  * the hand-written lists below (galaxies, black holes, bright stars,
    facilities, demo users, observations, projects)

Run:  python database/data/build_seed.py
The generated SQL calls our own stored procedures (sp_add_star, ...) so the
seed data passes through exactly the same rules as data entered in the app.

To refresh the CSV (needs internet):
  curl -G "https://exoplanetarchive.ipac.caltech.edu/TAP/sync" \
    --data-urlencode "query=select pl_name,hostname,discoverymethod,disc_year,disc_facility,pl_orbper,pl_orbsmax,pl_orbeccen,pl_rade,pl_bmasse,st_spectype,st_teff,st_mass,st_rad,sy_dist from pscomppars where sy_dist < 15 or hostname in ('Kepler-452','Kepler-186','HD 209458','Kepler-22','Kepler-16','WASP-12','HD 189733','KELT-9','Kepler-90','TOI-700','K2-18','55 Cnc','HR 8799','Kepler-62','Kepler-442') order by hostname, pl_name" \
    --data-urlencode "format=csv" -o nasa_exoplanets.csv
"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "07_seed.sql")


def q(s):
    """SQL string literal (or NULL)."""
    if s is None or s == "":
        return "NULL"
    return "'" + str(s).replace("'", "''") + "'"


def n(x, digits=None, positive=False):
    """SQL numeric literal (or NULL). positive=True turns 0/negatives into NULL."""
    if x is None or x == "":
        return "NULL"
    v = float(x)
    if positive and v <= 0:
        return "NULL"
    if digits is not None:
        v = round(v, digits)
    s = repr(v)
    return s[:-2] if s.endswith(".0") else s


# --------------------------------------------------------------------------
# Demo users (test accounts for the local demo only)
# --------------------------------------------------------------------------
USERS = [
    # username, email, password, role, institution
    ("maria",    "maria@celestial.test",  "admin123",    "admin",      "IBA Karachi"),
    ("fatima",  "fatima@celestial.test",   "research123", "researcher", "Institute of Space Science"),
    ("dr_omar",  "omar@celestial.test",   "research123", "researcher", "IBA Karachi"),
    ("nawail",      "nawail@celestial.test",    "student123",  "student",    "IBA Karachi"),
    ("hina",     "hina@celestial.test",   "student123",  "student",    "IBA Karachi"),
]

# --------------------------------------------------------------------------
# Facilities: name -> (type, country, operational_since)
# Names match the disc_facility values used by the NASA archive.
# --------------------------------------------------------------------------
FACILITIES = {
    "La Silla Observatory": ("ground_observatory", "Chile", 1969),
    "Transiting Exoplanet Survey Satellite (TESS)": ("space_telescope", "United States", 2018),
    "Calar Alto Observatory": ("ground_observatory", "Spain", 1975),
    "W. M. Keck Observatory": ("ground_observatory", "United States", 1993),
    "Kepler": ("space_telescope", "United States", 2009),
    "Mauna Kea Observatory": ("ground_observatory", "United States", 1967),
    "Lick Observatory": ("ground_observatory", "United States", 1888),
    "Roque de los Muchachos Observatory": ("ground_observatory", "Spain", 1985),
    "Gemini Observatory": ("ground_observatory", "United States", 1999),
    "Paranal Observatory": ("ground_observatory", "Chile", 1998),
    "Haute-Provence Observatory": ("ground_observatory", "France", 1937),
    "McDonald Observatory": ("ground_observatory", "United States", 1939),
    "MEarth Project": ("survey", "United States", 2008),
    "Las Campanas Observatory": ("ground_observatory", "Chile", 1969),
    "NASA Infrared Telescope Facility (IRTF)": ("ground_observatory", "United States", 1979),
    "James Webb Space Telescope (JWST)": ("space_telescope", "United States", 2022),
    "Cerro Tololo Inter-American Observatory": ("ground_observatory", "Chile", 1963),
    "Anglo-Australian Telescope": ("ground_observatory", "Australia", 1974),
    "Very Long Baseline Array": ("radio_array", "United States", 1993),
    "K2": ("space_telescope", "United States", 2014),
    "KELT-North": ("survey", "United States", 2005),
    "European Southern Observatory": ("ground_observatory", "Chile", 1966),
    "Subaru Telescope": ("ground_observatory", "United States", 1999),
    "SuperWASP": ("survey", "Spain", 2004),
    # facilities used for observations only
    "Hubble Space Telescope": ("space_telescope", "United States", 1990),
    "Chandra X-ray Observatory": ("space_telescope", "United States", 1999),
    "Event Horizon Telescope": ("radio_array", "International", 2017),
    "Atacama Large Millimeter Array (ALMA)": ("radio_array", "Chile", 2011),
    "Gaia": ("space_telescope", "International", 2013),
    "Spitzer Space Telescope": ("space_telescope", "United States", 2003),
    "Very Large Array": ("radio_array", "United States", 1980),
}
NO_SINGLE_FACILITY = {"Multiple Observatories", "Multiple Facilities", ""}

# --------------------------------------------------------------------------
# Galaxies: name, morphology, redshift, distance_mpc, diameter_kpc, apparent_mag
# (approximate public values, NED / NASA)
# --------------------------------------------------------------------------
GALAXIES = [
    ("Milky Way",                  "barred_spiral", 0,         0,       26.8,  None),
    ("Andromeda Galaxy (M31)",     "spiral",       -0.001001,  0.765,   46.56, 3.44),
    ("Triangulum Galaxy (M33)",    "spiral",       -0.000607,  0.83,    18.74, 5.72),
    ("Large Magellanic Cloud",     "irregular",     0.000927,  0.0496,   9.86, 0.9),
    ("Small Magellanic Cloud",     "dwarf",         0.000527,  0.0619,   5.78, 2.7),
    ("Messier 87",                 "elliptical",    0.00428,  16.4,     40.55, 8.6),
    ("Sombrero Galaxy (M104)",     "spiral",        0.003416,  9.55,    15.0,  8.0),
    ("Whirlpool Galaxy (M51a)",    "spiral",        0.0016,    8.58,    23.58, 8.4),
    ("Centaurus A",                "lenticular",    0.001826,  3.8,     18.4,  6.84),
    ("Cigar Galaxy (M82)",         "irregular",     0.000677,  3.53,    12.4,  8.41),
]

# --------------------------------------------------------------------------
# Black holes: name, galaxy (or None), mass in solar masses, spin (or None)
# --------------------------------------------------------------------------
BLACK_HOLES = [
    ("Sagittarius A*",  "Milky Way",              4.297e6, None),
    ("M87*",            "Messier 87",             6.5e9,   0.9),
    ("M31*",            "Andromeda Galaxy (M31)", 1.4e8,   None),
    ("Centaurus A*",    "Centaurus A",            5.5e7,   None),
    ("Cygnus X-1",      "Milky Way",              21.2,    0.998),
    ("V404 Cygni",      "Milky Way",              9.0,     None),
    ("Gaia BH1",        "Milky Way",              9.62,    None),
    ("Gaia BH3",        "Milky Way",              32.7,    None),
    ("HLX-1",           None,                     20000,   None),   # intermediate; host galaxy not in our catalogue
]

# --------------------------------------------------------------------------
# Well-known stars that host no planets in our data set
# name, galaxy, spectral type, Teff K, mass Msun, radius Rsun, distance pc
# --------------------------------------------------------------------------
EXTRA_STARS = [
    ("Sun",        "Milky Way",              "G2V",     5772,  1.0,   1.0,   0.00000485),
    ("Sirius A",   "Milky Way",              "A1V",     9940,  2.063, 1.711, 2.637),
    ("Vega",       "Milky Way",              "A0V",     9602,  2.135, 2.36,  7.68),
    ("Betelgeuse", "Milky Way",              "M1-2Ia",  3600,  16.5,  764,   168.1),
    ("Rigel",      "Milky Way",              "B8Ia",    12100, 21,    78.9,  264),
    ("Polaris",    "Milky Way",              "F7Ib",    6015,  5.4,   37.5,  133),
    ("R136a1",     "Large Magellanic Cloud", "WN5h",    46000, 196,   39.2,  49970),
]

# --------------------------------------------------------------------------
# Demo observations: observer, body, facility, timestamp, band, notes
# --------------------------------------------------------------------------
OBSERVATIONS = [
    ("fatima", "TRAPPIST-1 e",   "James Webb Space Telescope (JWST)", "2023-07-14 21:10", "infrared",    "Transit spectroscopy, no thick H2 atmosphere detected."),
    ("fatima", "TRAPPIST-1 b",   "James Webb Space Telescope (JWST)", "2022-11-08 03:42", "infrared",    "Secondary eclipse at 15 micron; dayside close to bare rock."),
    ("fatima", "K2-18 b",        "James Webb Space Telescope (JWST)", "2023-01-20 14:05", "infrared",    "Methane and CO2 features in transmission spectrum."),
    ("fatima", "Proxima Cen b",  "La Silla Observatory",              "2016-03-02 06:30", "optical",     "Radial velocity follow-up with HARPS."),
    ("fatima", "Proxima Cen",    "Chandra X-ray Observatory",         "2019-05-01 12:00", "x-ray",       "Large stellar flare recorded."),
    ("dr_omar", "M87*",           "Event Horizon Telescope",           "2017-04-11 02:00", "radio",       "1.3 mm VLBI campaign; ring-like shadow."),
    ("dr_omar", "Sagittarius A*", "Event Horizon Telescope",           "2017-04-07 05:15", "radio",       "Variable source; imaging needs dynamic model."),
    ("dr_omar", "Cygnus X-1",     "Chandra X-ray Observatory",         "2021-09-14 18:20", "x-ray",       "High/soft state spectrum."),
    ("dr_omar", "Messier 87",     "Hubble Space Telescope",            "2015-06-03 10:00", "optical",     "Relativistic jet imaging."),
    ("dr_omar", "Andromeda Galaxy (M31)", "Hubble Space Telescope",    "2014-10-22 08:45", "ultraviolet", "PHAT survey field, young star clusters."),
    ("dr_omar", "Centaurus A",    "Atacama Large Millimeter Array (ALMA)", "2018-02-11 04:10", "microwave", "Molecular gas in the dust lane."),
    ("fatima", "Betelgeuse",     "Hubble Space Telescope",            "2020-01-27 16:00", "ultraviolet", "Great Dimming: dense outflow on southern hemisphere."),
    ("fatima", "Vega",           "Spitzer Space Telescope",           "2005-04-18 09:30", "infrared",    "Debris disk excess at 24 micron."),
    ("maria",   "Sun",            "Gaia",                              "2020-01-01 00:00", "optical",     "Calibration reference entry."),
    ("dr_omar", "Gaia BH3",       "Gaia",                              "2023-12-15 11:00", "optical",     "Astrometric wobble of companion star."),
    ("fatima", "Kepler-452 b",   "Kepler",                            "2013-05-10 07:00", "optical",     "Long-cadence photometry, 385 d transits."),
    ("fatima", "55 Cnc e",       "Spitzer Space Telescope",           "2011-01-06 23:00", "infrared",    "Thermal emission from the dayside of a hot super-Earth."),
]

# --------------------------------------------------------------------------
# Demo projects: owner, title, description, status, start date, bodies
# --------------------------------------------------------------------------
PROJECTS = [
    ("nawail", "Potentially habitable worlds", "Rocky planets near the habitable zone of nearby stars.",
     "active", "2026-09-15", ["TRAPPIST-1 e", "TRAPPIST-1 f", "Proxima Cen b", "Kepler-452 b", "Kepler-186 f", "TOI-700 d", "K2-18 b"]),
    ("nawail", "Hot Jupiters", "Giant planets on very short orbits.",
     "planning", "2026-10-01", ["55 Cnc b", "HD 209458 b", "HD 189733 b", "WASP-12 b", "KELT-9 b"]),
    ("hina", "Black hole mass ladder", "Comparing stellar, intermediate and supermassive black holes.",
     "active", "2026-09-20", ["Cygnus X-1", "Gaia BH1", "HLX-1", "Sagittarius A*", "M87*"]),
    ("hina", "Our cosmic neighbourhood", "Local Group galaxies.",
     "completed", "2026-08-01", ["Milky Way", "Andromeda Galaxy (M31)", "Triangulum Galaxy (M33)", "Large Magellanic Cloud", "Small Magellanic Cloud"]),
    ("dr_omar", "EHT targets", "Bodies imaged by the Event Horizon Telescope.",
     "active", "2026-07-01", ["M87*", "Sagittarius A*", "Messier 87"]),
]


def main():
    rows = list(csv.DictReader(open(os.path.join(HERE, "nasa_exoplanets.csv"), encoding="utf-8")))

    # one row per host star (star columns repeat on every planet row)
    hosts = {}
    for r in rows:
        hosts.setdefault(r["hostname"], r)

    out = []
    w = out.append
    w("-- =====================================================================")
    w("-- File 07: SEED DATA  (GENERATED by database/data/build_seed.py - do not edit by hand)")
    w(f"-- {len(GALAXIES)} galaxies, {len(hosts) + len(EXTRA_STARS)} stars, {len(rows)} exoplanets,")
    w(f"-- {len(BLACK_HOLES)} black holes, {len(FACILITIES)} facilities, {len(USERS)} users,")
    w(f"-- {len(OBSERVATIONS)} observations, {len(PROJECTS)} projects.")
    w("-- Exoplanets and their host stars are real data from the NASA Exoplanet Archive.")
    w("-- Everything runs in ONE transaction: if any row breaks a rule, nothing is loaded.")
    w("-- =====================================================================")
    w("")
    w("BEGIN;")
    w("")
    w("-- small lookup helpers that exist only for this session (pg_temp schema)")
    w("CREATE FUNCTION pg_temp.uid(p TEXT) RETURNS INT LANGUAGE sql AS $$ SELECT user_id FROM app_user WHERE username = p $$;")
    w("CREATE FUNCTION pg_temp.bid(p TEXT) RETURNS INT LANGUAGE sql AS $$ SELECT body_id FROM celestial_body WHERE name = p $$;")
    w("CREATE FUNCTION pg_temp.fid(p TEXT) RETURNS INT LANGUAGE sql AS $$ SELECT facility_id FROM facility WHERE name = p $$;")
    w("CREATE FUNCTION pg_temp.pid(p TEXT) RETURNS INT LANGUAGE sql AS $$ SELECT project_id FROM project WHERE title = p $$;")
    w("")

    w("-- Users (passwords are hashed by fn_register_user)")
    for u in USERS:
        w(f"SELECT fn_register_user({q(u[0])}, {q(u[1])}, {q(u[2])}, {q(u[3])}, {q(u[4])});")
    w("")

    w("-- Facilities")
    w("INSERT INTO facility (name, facility_type, country, operational_since) VALUES")
    w(",\n".join(f"  ({q(k)}, {q(v[0])}, {q(v[1])}, {v[2]})" for k, v in FACILITIES.items()) + ";")
    w("")

    w("-- Galaxies  (CALL sp_add_galaxy(user, name, morphology, redshift, distance_mpc, diameter_kpc, magnitude, out id))")
    for g in GALAXIES:
        w(f"CALL sp_add_galaxy(pg_temp.uid('maria'), {q(g[0])}, {q(g[1])}, {n(g[2])}, {n(g[3])}, {n(g[4])}, {n(g[5])}, NULL);")
    w("")

    w("-- Black holes")
    for b in BLACK_HOLES:
        gal = f"pg_temp.bid({q(b[1])})" if b[1] else "NULL"
        w(f"CALL sp_add_black_hole(pg_temp.uid('maria'), {q(b[0])}, {gal}, {n(b[2])}, {n(b[3])}, NULL);")
    w("")

    w("-- Bright stars without planets in our data")
    for s in EXTRA_STARS:
        w(f"CALL sp_add_star(pg_temp.uid('maria'), {q(s[0])}, pg_temp.bid({q(s[1])}), {q(s[2])}, "
          f"{n(s[3])}, {n(s[4])}, {n(s[5])}, {n(s[6])}, NULL);")
    w("")

    w("-- Host stars from the NASA Exoplanet Archive (all in the Milky Way)")
    for name, r in sorted(hosts.items()):
        w(f"CALL sp_add_star(pg_temp.uid('maria'), {q(name)}, pg_temp.bid('Milky Way'), {q(r['st_spectype'])}, "
          f"{n(r['st_teff'], 1, True)}, {n(r['st_mass'], 4, True)}, {n(r['st_rad'], 4, True)}, {n(r['sy_dist'], 6, True)}, NULL);")
    w("")

    w("-- Exoplanets from the NASA Exoplanet Archive")
    for r in rows:
        fac = r["disc_facility"]
        fac_sql = "NULL" if fac in NO_SINGLE_FACILITY else f"pg_temp.fid({q(fac)})"
        if fac not in NO_SINGLE_FACILITY and fac not in FACILITIES:
            raise SystemExit(f"Unknown facility in CSV: {fac!r} - add it to FACILITIES")
        ecc = "NULL" if r["pl_orbeccen"] == "" else n(min(float(r["pl_orbeccen"]), 0.9999), 4)
        w(f"CALL sp_add_exoplanet(pg_temp.uid('maria'), {q(r['pl_name'])}, pg_temp.bid({q(r['hostname'])}), {fac_sql}, "
          f"{q(r['discoverymethod'])}, {r['disc_year'] or 'NULL'}, {n(r['pl_orbper'], 6, True)}, {n(r['pl_orbsmax'], 6, True)}, "
          f"{ecc}, {n(r['pl_rade'], 4, True)}, {n(r['pl_bmasse'], 4, True)}, NULL);")
    w("")

    w("-- Observations")
    for o in OBSERVATIONS:
        w(f"CALL sp_record_observation(pg_temp.uid({q(o[0])}), pg_temp.bid({q(o[1])}), pg_temp.fid({q(o[2])}), "
          f"{q(o[3] + '+00')}, {q(o[4])}, {q(o[5])}, NULL);")
    w("")

    w("-- Projects and their bodies")
    for p in PROJECTS:
        w(f"INSERT INTO project (owner_id, title, description, status, start_date) VALUES "
          f"(pg_temp.uid({q(p[0])}), {q(p[1])}, {q(p[2])}, {q(p[3])}, {q(p[4])});")
        for body in p[5]:
            w(f"CALL sp_add_body_to_project(pg_temp.uid({q(p[0])}), "
              f"pg_temp.pid({q(p[1])}), pg_temp.bid({q(body)}));")
    w("")

    w("-- Seed loading is not user activity: start the audit log empty")
    w("TRUNCATE activity_log;")
    w("")
    w("COMMIT;")

    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(out) + "\n")
    print(f"wrote {os.path.normpath(OUT)}: {len(rows)} exoplanets, {len(hosts)} host stars")


if __name__ == "__main__":
    main()
