// Screen 5: Body Detail   CRUD: R, D (delete / soft delete), U (restore), C (add to project)
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { del, get, patch, post } from '../api.js';
import { useAuth } from '../App.jsx';
import { DERIVED, FIELDS } from '../bodyFields.js';
import { Alert, BodyLink, CrudTag, fmt, fmtDate, LoadError, Loading, PageHeader, TypeBadge, useBusy, useLoad } from '../components/ui.jsx';

export default function BodyDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, canEdit, isAdmin } = useAuth();
  // Opening another body cancels the request for the previous one, so a
  // slow answer for the old id can never be shown on the new page.
  const { data: b, error, reload } = useLoad((signal) => get(`/bodies/${id}`, { signal }), [id]);
  const { data: allProjects } = useLoad((signal) => get('/projects', { signal }), []);
  const projects = (allProjects || []).filter((p) => p.owner_id === user.user_id);
  const [pick, setPick] = useState('');
  const [msg, setMsg] = useState({});
  const [busy, run] = useBusy();

  const remove = () => run(async () => {
    if (!window.confirm(`Delete ${b.name}? Galaxies, stars with planets and observed bodies are only deactivated.`)) return;
    try {
      const r = await del(`/bodies/${id}`);
      if (r.outcome === 'deleted') navigate('/bodies', { replace: true });
      else { setMsg({ info: r.message }); reload(); }
    } catch (e) { setMsg({ error: e.message }); }
  });

  const restore = () => run(async () => {
    try { await patch(`/bodies/${id}/restore`); setMsg({ info: 'Body reactivated.' }); reload(); }
    catch (e) { setMsg({ error: e.message }); }
  });

  const addToProject = (e) => {
    e.preventDefault();
    return run(async () => {
      try { await post(`/projects/${pick}/bodies`, { body_id: Number(id) }); setMsg({ info: 'Added to project.' }); setPick(''); reload(); }
      catch (err) { setMsg({ error: err.message }); }
    });
  };

  if (!b) return error ? <LoadError message={error} onRetry={reload} /> : <Loading />;
  const r = b.related;
  const inProjects = new Set(r.projects.map((p) => p.project_id));

  return (
    <>
      <p className="crumbs"><Link to="/bodies">Catalogue</Link> / {b.name}</p>
      <PageHeader title={b.name} art={b.body_type} subtitle={<><TypeBadge type={b.body_type} /> {!b.is_active && <span className="badge muted-badge">inactive</span>} added {fmtDate(b.created_at)}</>}>
        <CrudTag ops="CRUD" />
        {canEdit && <Link className="btn" to={`/bodies/${id}/edit`}>Edit</Link>}
        {canEdit && b.is_active && <button className="btn danger" onClick={remove} disabled={busy}>Delete</button>}
        {isAdmin && !b.is_active && <button className="btn" onClick={restore} disabled={busy}>Restore</button>}
      </PageHeader>

      <Alert onClose={() => setMsg({})}>{msg.error}</Alert>
      <Alert kind="info" onClose={() => setMsg({})}>{msg.info}</Alert>

      <div className="two-col">
        <section className="card">
          <h2>Attributes</h2>
          <dl className="attrs">
            {FIELDS[b.body_type].map((f) => (
              <div key={f.key}>
                <dt>{f.label}</dt>
                <dd>
                  {f.key === 'host_star_id' ? <BodyLink id={b.host_star_id} name={b.host_star_name} />
                    : f.key === 'galaxy_id' && b.galaxy_id ? <BodyLink id={b.galaxy_id} name={b.galaxy_name} />
                    : f.display ? b[f.display] || '—'
                    : f.key === 'morphology' ? b.morphology?.replace('_', ' ')
                    : f.key.endsWith('year') ? b[f.key] ?? '—' : fmt(b[f.key])}
                  {f.unit && b[f.key] != null && !f.options && <span className="unit"> {f.unit}</span>}
                </dd>
              </div>
            ))}
          </dl>
          <h3>Derived values</h3>
          <dl className="attrs derived">
            {DERIVED[b.body_type].map((f) => (
              <div key={f.key}>
                <dt>{f.label}</dt>
                <dd>{fmt(b[f.key])}{f.unit && <span className="unit"> {f.unit}</span>}<span className="note">{f.note}</span></dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="card">
          {r.planets && (<>
            <h2>Planets ({r.planets.length})</h2>
            {r.planets.length === 0 ? <p className="muted">No known planets.</p> : (
              <table>
                <thead><tr><th>Planet</th><th className="num">Period (d)</th><th className="num">Radius (R⊕)</th><th>Class</th></tr></thead>
                <tbody>{r.planets.map((p) => (
                  <tr key={p.body_id}><td><BodyLink id={p.body_id} name={p.name} /></td><td className="num">{fmt(p.orbital_period)}</td><td className="num">{fmt(p.planet_radius)}</td><td>{p.size_class}</td></tr>
                ))}</tbody>
              </table>
            )}
          </>)}
          {r.siblings && (<>
            <h2>Other planets of {b.host_star_name}</h2>
            {r.siblings.length === 0 ? <p className="muted">This is the only known planet.</p>
              : <p>{r.siblings.map((s, i) => <span key={s.body_id}>{i > 0 && ', '}<BodyLink id={s.body_id} name={s.name} /></span>)}</p>}
          </>)}
          {r.members && (<>
            <h2>Members in catalogue ({r.members.length})</h2>
            <div className="chips">{r.members.map((m) => (
              <Link key={m.body_id} to={`/bodies/${m.body_id}`} className={`chip type-${m.body_type}`}>{m.name}</Link>
            ))}</div>
          </>)}

          <h2>In projects</h2>
          {r.projects.length === 0 ? <p className="muted">Not in any project.</p> : (
            <ul>{r.projects.map((p) => <li key={p.project_id}>{p.title} <span className="muted small">by {p.owner_name}</span></li>)}</ul>
          )}
          {b.is_active && projects.length > 0 && (
            <form className="inline-form" onSubmit={addToProject}>
              <select value={pick} onChange={(e) => setPick(e.target.value)} required aria-label="Project">
                <option value="">Add to one of my projects…</option>
                {projects.filter((p) => !inProjects.has(p.project_id)).map((p) => <option key={p.project_id} value={p.project_id}>{p.title}</option>)}
              </select>
              <button className="btn small" disabled={busy}>Add</button>
            </form>
          )}
        </section>
      </div>

      <section className="card">
        <PageHeader title={`Observations (${r.observations.length})`}>
          {canEdit && b.is_active && <Link className="btn small" to={`/observations?new=${id}`}>Record observation</Link>}
        </PageHeader>
        {r.observations.length === 0 ? <p className="muted">No observations yet.</p> : (
          <div className="table-scroll"><table>
            <thead><tr><th>Date</th><th>Facility</th><th>Band</th><th>Observer</th><th>Notes</th></tr></thead>
            <tbody>{r.observations.map((o) => (
              <tr key={o.observation_id}><td>{fmtDate(o.observed_at, true)}</td><td>{o.facility_name}</td><td>{o.wavelength_band}</td><td>{o.observer}</td><td>{o.notes}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
