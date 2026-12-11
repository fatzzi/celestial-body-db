// Screen 3: Dashboard   CRUD: R
import { Link } from 'react-router-dom';
import { get } from '../api.js';
import { useAuth } from '../App.jsx';
import { Icon, Orb } from '../components/Art.jsx';
import { BodyLink, CrudTag, fmtDate, LoadError, Loading, useLoad } from '../components/ui.jsx';

const PLURAL = { star: 'stars', exoplanet: 'planets', black_hole: 'black holes', galaxy: 'galaxies' };
const ORDER = ['star', 'exoplanet', 'galaxy', 'black_hole'];

export default function Dashboard() {
  const { user, canEdit } = useAuth();
  const { data, error, reload } = useLoad((signal) => get('/dashboard', { signal }), []);

  if (!data) return error ? <LoadError message={error} onRetry={reload} /> : <Loading />;
  const byType = [...data.byType].sort((a, b) => ORDER.indexOf(a.body_type) - ORDER.indexOf(b.body_type));

  return (
    <div className="dash">
      <header className="hello">
        <h1>Hi, <span>{user.username}</span></h1>
        <p>Where to today?</p>
      </header>

      <nav className="universe" aria-label="Catalogue by type">
        {byType.map((t, i) => (
          <Link key={t.body_type} to={`/bodies?type=${t.body_type}`} className="world" style={{ '--i': i }}>
            <Orb type={t.body_type} size={112} />
            <b>{t.active}</b>
            <span>{PLURAL[t.body_type]}</span>
            {t.total > t.active && <small>+{t.total - t.active} inactive</small>}
          </Link>
        ))}
      </nav>

      <div className="shortcuts">
        <Link to="/observations" className="shortcut">
          <Icon name="telescope" size={56} />
          <span><b>{data.totals.observations}</b> observations</span>
        </Link>
        <Link to="/facilities" className="shortcut">
          <Icon name="dome" size={56} />
          <span><b>{data.totals.facilities}</b> facilities</span>
        </Link>
        <Link to="/projects" className="shortcut">
          <Icon name="rocket" size={56} />
          <span><b>{data.totals.my_projects}</b> my projects</span>
        </Link>
        <Link to="/reports" className="shortcut">
          <Icon name="chart" size={56} />
          <span>reports</span>
        </Link>
        {canEdit && (
          <Link to="/bodies/new" className="shortcut add">
            <Icon name="sparkle" size={56} />
            <span>add a body</span>
          </Link>
        )}
      </div>

      <section className="sightings">
        <h2>Latest sightings</h2>
        <ul>
          {data.recent.map((o) => (
            <li key={o.observation_id} className="card sighting">
              <Orb type={o.body_type} size={52} />
              <BodyLink id={o.body_id} name={o.body_name} />
              <span className="when">{fmtDate(o.observed_at)}</span>
              <span className="by">{o.facility_name}<br />by {o.observer}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="dash-crud"><CrudTag ops="R" /></p>
    </div>
  );
}
