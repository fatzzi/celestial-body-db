// Field definitions for each body type: used by the Add/Edit form and
// the Body Detail screen, so labels and units live in one place.
// "options" refers to a dropdown source loaded from the API.

export const MORPHOLOGIES = ['spiral', 'barred_spiral', 'elliptical', 'lenticular', 'irregular', 'dwarf'];
export const METHODS = [
  'Transit', 'Radial Velocity', 'Imaging', 'Microlensing', 'Astrometry',
  'Transit Timing Variations', 'Eclipse Timing Variations',
  'Orbital Brightness Modulation', 'Pulsar Timing', 'Other',
];

export const FIELDS = {
  star: [
    { key: 'galaxy_id', label: 'Galaxy', options: 'galaxy', display: 'galaxy_name' },
    { key: 'spectral_type', label: 'Spectral type', type: 'text', placeholder: 'e.g. G2V' },
    { key: 'effective_temp', label: 'Effective temperature', unit: 'K', type: 'number', min: 0 },
    { key: 'stellar_mass', label: 'Mass', unit: 'solar masses', type: 'number', min: 0 },
    { key: 'stellar_radius', label: 'Radius', unit: 'solar radii', type: 'number', min: 0 },
    { key: 'distance_pc', label: 'Distance', unit: 'parsecs', type: 'number', min: 0 },
  ],
  exoplanet: [
    { key: 'host_star_id', label: 'Host star', options: 'star', display: 'host_star_name', required: true },
    { key: 'discovered_by_facility_id', label: 'Discovered by', options: 'facility', display: 'facility_name' },
    { key: 'discovery_method', label: 'Discovery method', choices: METHODS },
    { key: 'discovery_year', label: 'Discovery year', type: 'number', min: 1989, max: 2100, step: 1 },
    { key: 'orbital_period', label: 'Orbital period', unit: 'days', type: 'number', min: 0 },
    { key: 'semi_major_axis', label: 'Semi-major axis', unit: 'AU', type: 'number', min: 0 },
    { key: 'eccentricity', label: 'Eccentricity', unit: '0 to <1', type: 'number', min: 0, max: 0.9999 },
    { key: 'planet_radius', label: 'Radius', unit: 'Earth radii', type: 'number', min: 0 },
    { key: 'planet_mass', label: 'Mass', unit: 'Earth masses', type: 'number', min: 0 },
  ],
  black_hole: [
    { key: 'galaxy_id', label: 'Galaxy', options: 'galaxy', display: 'galaxy_name' },
    { key: 'mass_solar', label: 'Mass', unit: 'solar masses', type: 'number', min: 0, required: true },
    { key: 'spin', label: 'Spin', unit: '0 to 1', type: 'number', min: 0, max: 1 },
  ],
  galaxy: [
    { key: 'morphology', label: 'Morphology', choices: MORPHOLOGIES, required: true },
    { key: 'redshift', label: 'Redshift (z)', type: 'number' },
    { key: 'distance_mpc', label: 'Distance', unit: 'Mpc', type: 'number', min: 0 },
    { key: 'diameter_kpc', label: 'Diameter', unit: 'kpc', type: 'number', min: 0 },
    { key: 'apparent_magnitude', label: 'Apparent magnitude', type: 'number' },
  ],
};

// Read-only attributes computed by views (shown on the detail screen only)
export const DERIVED = {
  star: [
    { key: 'distance_ly', label: 'Distance', unit: 'light years', note: 'computed in v_star_details' },
    { key: 'planet_count', label: 'Known planets', note: 'COUNT over LEFT JOIN' },
  ],
  exoplanet: [{ key: 'size_class', label: 'Size class', note: 'CASE expression in v_exoplanet_details' }],
  black_hole: [
    { key: 'bh_class', label: 'Class', note: 'fn_bh_class(mass): derived, not stored (3NF)' },
    { key: 'event_horizon_radius_km', label: 'Event horizon radius', unit: 'km', note: 'fn_schwarzschild_radius_km(mass)' },
  ],
  galaxy: [
    { key: 'star_count', label: 'Stars in catalogue', note: 'scalar subquery' },
    { key: 'black_hole_count', label: 'Black holes in catalogue', note: 'scalar subquery' },
  ],
};
