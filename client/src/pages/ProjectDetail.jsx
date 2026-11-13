// Screen 9: Project Detail   CRUD: R, U (edit project), D (delete project / remove body), C (add body)
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { del, get, post, put } from '../api.js';
import { Alert, BodyLink, CrudTag, Field, fmtDate, Loading, PageHeader, TypeBadge } from '../components/ui.jsx';
import { STATUSES } from './Projects.jsx';

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [edit, setEdit] = useState(null);
  const [options, setOptions] = useState([]);
  const [pick, setPick] = useState('');
  const [msg, setMsg] = useState({});

  const load = () => get(`/projects/${id}`).then(setP).catch((e) => setMsg({ error: e.message }));
  useEffect(() => { load(); get('/bodies/options').then(setOptions); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(e) {
    e.preventDefault();
    try { await put(`/projects/${id}`, edit); setEdit(null); load(); }
    catch (err) { setMsg({ error: err.message }); }
  }
  async function removeProject() {
    if (!window.confirm(`Delete project "${p.title}"? Its body links are deleted too (ON DELETE CASCADE).`)) return;
    try { await del(`/projects/${id}`); navigate('/projects'); }
    catch (err) { setMsg({ error: err.message }); }
  }
  async function addBody(e) {
    e.preventDefault();
    try { await post(`/projects/${id}/bodies`, { body_id: Number(pick) }); setPick(''); load(); }
    catch (err) { setMsg({ error: err.message }); }
  }
  async function removeBody(bodyId) {
    try { await del(`/projects/${id}/bodies/${bodyId}`); load(); }
    catch (err) { setMsg({ error: err.message }); }
  }

  if (!p) return msg.error ? <Alert>{msg.error}</Alert> : <Loading />;
  const already = new Set(p.bodies.map((b) => b.body_id));

  return (
    <>
      <p className="crumbs"><Link to="/projects">Projects</Link> / {p.title}</p>
      <PageHeader title={p.title} subtitle={<>owner {p.owner_name} · started {fmtDate(p.start_date)} · <span className={`status status-${p.status}`}>{p.status}</span></>}>
        <CrudTag ops="CRUD" />
        {!edit && <button className="btn" onClick={() => setEdit({ title: p.title, description: p.description || '', status: p.status, start_date: p.start_date })}>Edit</button>}
        <button className="btn danger" onClick={removeProject}>Delete</button>
      </PageHeader>
      <Alert onClose={() => setMsg({})}>{msg.error}</Alert>

      {edit ? (
        <form className="card form" onSubmit={save}>
          <div className="grid">
            <Field label="Title"><input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} required /></Field>
            <Field label="Status">
              <select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Start date"><input type="date" value={edit.start_date} onChange={(e) => setEdit({ ...edit, start_date: e.target.value })} required /></Field>
          </div>
          <Field label="Description"><textarea rows={2} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
          <div className="form-actions">
            <button className="btn primary">Save</button>
            <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </form>
      ) : p.description && <p>{p.description}</p>}

      <section className="card">
        <h2>Bodies in this project ({p.bodies.length})</h2>
        <form className="inline-form" onSubmit={addBody}>
          <select value={pick} onChange={(e) => setPick(e.target.value)} required aria-label="Body to add">
            <option value="">Add a body…</option>
            {options.filter((o) => !already.has(o.body_id)).map((o) => <option key={o.body_id} value={o.body_id}>{o.name} ({o.body_type.replace('_', ' ')})</option>)}
          </select>
          <button className="btn small">Add</button>
        </form>
        <table>
          <thead><tr><th>Name</th><th>Type</th><th>Summary</th><th>Added</th><th /></tr></thead>
          <tbody>
            {p.bodies.map((b) => (
              <tr key={b.body_id} className={b.is_active ? '' : 'inactive'}>
                <td><BodyLink id={b.body_id} name={b.name} /></td>
                <td><TypeBadge type={b.body_type} /></td>
                <td>{b.summary}</td>
                <td>{fmtDate(b.added_on)}</td>
                <td className="row-actions"><button className="btn ghost small danger-text" onClick={() => removeBody(b.body_id)}>Remove</button></td>
              </tr>
            ))}
            {p.bodies.length === 0 && <tr><td colSpan={5} className="muted">Empty project.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}
