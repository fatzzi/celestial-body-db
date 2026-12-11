// Screen 8: Projects   CRUD: C, R
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, post } from '../api.js';
import { useAuth } from '../App.jsx';
import { Alert, CrudTag, Field, fmtDate, LoadError, Loading, PageHeader, useBusy, useLoad } from '../components/ui.jsx';

export const STATUSES = ['planning', 'active', 'completed', 'archived'];

export default function Projects() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { data: rows, error: loadError, reload } = useLoad((signal) => get('/projects', { signal }), []);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, run] = useBusy();

  const create = (e) => {
    e.preventDefault();
    return run(async () => {
      try {
        const r = await post('/projects', form);
        navigate(`/projects/${r.project_id}`);
      } catch (err) { setError(err.message); }
    });
  };

  return (
    <>
      <PageHeader title={isAdmin ? 'All projects' : 'My projects'} art="rocket" subtitle="Bodies you are studying, grouped.">
        <CrudTag ops="CRUD" />
        {!form && <button className="btn primary" onClick={() => setForm({ title: '', description: '', status: 'planning' })}>New project</button>}
      </PageHeader>
      <Alert onClose={() => setError('')}>{error}</Alert>

      {form && (
        <form className="card form" onSubmit={create}>
          <h2>New project</h2>
          <div className="grid">
            <Field label="Title *" hint="Unique among your projects">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={150} />
            </Field>
            <Field label="Status">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Description">
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <div className="form-actions">
            <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create'}</button>
            <button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}

      {!rows ? (loadError ? <LoadError message={loadError} onRetry={reload} /> : <Loading />) : (
        <div className="project-grid">
          {rows.map((p) => (
            <Link key={p.project_id} to={`/projects/${p.project_id}`} className="card project-card">
              <div className="row-between"><h3>{p.title}</h3><span className={`status status-${p.status}`}>{p.status}</span></div>
              <p className="muted small">{p.description || 'No description'}</p>
              <p className="small">{p.body_count} bodies · started {fmtDate(p.start_date)}{isAdmin && ` · owner ${p.owner_name}`}</p>
            </Link>
          ))}
          {rows.length === 0 && <p className="muted">No projects yet. Create one, then add bodies from their detail pages.</p>}
        </div>
      )}
    </>
  );
}
