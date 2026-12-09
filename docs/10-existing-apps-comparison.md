# 10. Comparison with existing applications (DRAFT)

> **Draft for the report (section 2).** Check every statement against each site before submitting,
> and add anything your interviewee said about these tools. Keep only what you can defend in the viva.

The people we designed for currently move between several separate, read-only services. Three are the most relevant:

| | NASA Exoplanet Archive | SIMBAD | NED (NASA/IPAC Extragalactic Database) | **Our Celestial Body Database** |
|---|---|---|---|---|
| Run by | NASA / Caltech-IPAC | CDS, Strasbourg | NASA / Caltech-IPAC | Course project |
| Covers | Confirmed exoplanets and their host stars | Astronomical objects outside the Solar System, with identifiers and references | Galaxies and other extragalactic objects | Stars, exoplanets, black holes and galaxies in **one** schema |
| Strengths | Curated planet parameters, downloadable tables, query interface | Very broad object coverage, cross-identification of names, literature links | Redshifts, distances and cross-matched extragalactic data | One place for all four kinds of body, linked to each other (planet → host star → galaxy) |
| Users can record their own observations | No | No | No | **Yes**: each observation links a user, a facility and a body, with checks (no future dates, facility must have existed) |
| Personal projects / working lists | No | No | No | **Yes**: projects group bodies; only the owner or an admin can change them |
| Roles and editing | Read-only for the public | Read-only for the public | Read-only for the public | Admin / researcher / student roles, enforced in the API **and** in the database |
| History of changes | Release notes / versions | Not visible to users | Not visible to users | Audit log: who changed what, before and after |
| Limitation of our app compared with them | Far less data: 246 planets and their hosts, not the full archive | Not a reference service and has no literature links | Few galaxies, hand-entered | We do not replace these services; we combine a slice of their data with features they lack (observations, projects, roles, audit) |

## How this shaped our design

* Because users already depend on these archives for raw data, we **load real data** from the NASA Exoplanet Archive (`database/data/nasa_exoplanets.csv`) instead of inventing it.
* The gap all three share is that they are **read-only catalogues**. Our app's distinguishing entities are therefore OBSERVATION and PROJECT, plus user roles.
* Because exoplanet, star and galaxy data live in separate services, we used a **supertype/subtype** design (`celestial_body` and four subtypes), so one observation or project can refer to any kind of body.
