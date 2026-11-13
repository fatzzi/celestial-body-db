// Screen 3: Dashboard   CRUD: R
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../api.js';
import { useAuth } from '../App.jsx';
import { Alert, BodyLink, CrudTag, fmtDate, Loading, PageHeader, TYPE_LABEL, TypeBadge } from '../components/ui.jsx';

export default function Dashboard() {
  const { user, canEdit } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    get('/dashboard').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title={`Welcome, ${user.username}`} subtitle="Overview of the catalogue">
        <CrudTag ops="R" />
      </PageHeader>

      <div className="stat-grid">
        {data.byType.map((t) => (
          <Link key={t.body_type} to={`/bodies?type=${t.body_type}`} className={`stat card type-${t.body_type}`}>
            <span className="stat-num">{t.active}</span>
            <span className="stat-label">{t.body_type === 'galaxy' ? 'Galaxies' : `${TYPE_LABEL[t.body_type]}s`}</span>
            {t.total > t.active && <span className="small muted">{t.total - t.active} inactive</span>}
          </Link>
        ))}
        <Link to="/observations" className="stat card">
          <span className="stat-num">{data.totals.observations}</span>
          <span className="stat-label">Observations</span>
        </Link>
        <Link to="/facilities" className="stat card">
          <span className="stat-num">{data.totals.facilities}</span>
          <span className="stat-label">Facilities</span>
        </Link>
      </div>

      <div className="two-col">
        <section className="card">
          <h2>Latest observations</h2>
          <table>
            <thead><tr><th>Date</th><th>Body</th><th>Facility</th><th>By</th></tr></thead>
            <tbody>
              {data.recent.map((o) => (
                <tr key={o.observation_id}>
                  <td>{fmtDate(o.observed_at)}</td>
                  <td><BodyLink id={o.body_id} name={o.body_name} /> <TypeBadge type={o.body_type} /></td>
                  <td>{o.facility_name}</td>
                  <td>{o.observer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card">
          <h2>Your activity</h2>
          <p><strong>{data.totals.my_projects}</strong> projects · <strong>{data.totals.my_observations}</strong> observations recorded</p>
          <div className="quick">
            <Link className="btn" to="/bodies">Browse the catalogue</Link>
            <Link className="btn" to="/projects">My projects</Link>
            {canEdit && <Link className="btn primary" to="/bodies/new">Add a body</Link>}
            <Link className="btn" to="/reports">Reports</Link>
          </div>
          <p className="small muted">
            {canEdit
              ? `As ${user.role === 'admin' ? 'an admin' : 'a researcher'} you can add and edit bodies and record observations.`
              : 'As a student you can browse everything and manage your own projects.'}
          </p>
        </section>
      </div>
    </>
  );
}
