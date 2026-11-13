// Screen 10: Facilities   CRUD: R for all; C, U, D for admin
import { useEffect, useState } from 'react';
import { del, get, post, put } from '../api.js';
import { useAuth } from '../App.jsx';
import { Alert, CrudTag, Field, Loading, PageHeader } from '../components/ui.jsx';

const TYPES = ['space_telescope', 'ground_observatory', 'radio_array', 'survey'];
const empty = { name: '', facility_type: 'ground_observatory', country: '', operational_since: '' };

export default function Facilities() {
  const { isAdmin } = useAuth();
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [msg, setMsg] = useState({});

  const load = () => get('/facilities').then(setRows).catch((e) => setMsg({ error: e.message }));
  useEffect(() => { load(); }, []);

  async function save(e) {
    e.preventDefault();
    try {
      if (editingId) await put(`/facilities/${editingId}`, form);
      else await post('/facilities', form);
      setForm(null); setEditingId(null); load();
    } catch (err) { setMsg({ error: err.message }); }
  }
  async function remove(f) {
    if (!window.confirm(`Delete ${f.name}?`)) return;
    try { await del(`/facilities/${f.facility_id}`); load(); setMsg({ info: `${f.name} deleted. Planets it discovered now have no facility (ON DELETE SET NULL).` }); }
    catch (err) { setMsg({ error: err.message }); }   // ON DELETE RESTRICT when observations exist
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Facilities" subtitle="Telescopes, observatories and survey missions.">
        <CrudTag ops={isAdmin ? 'CRUD' : 'R'} />
        {isAdmin && !form && <button className="btn primary" onClick={() => { setForm(empty); setEditingId(null); }}>Add facility</button>}
      </PageHeader>
      <Alert onClose={() => setMsg({})}>{msg.error}</Alert>
      <Alert kind="info" onClose={() => setMsg({})}>{msg.info}</Alert>

      {form && (
        <form className="card form" onSubmit={save}>
          <h2>{editingId ? 'Edit facility' : 'New facility'}</h2>
          <div className="grid">
            <Field label="Name *"><input value={form.name} onChange={set('name')} required /></Field>
            <Field label="Type">
              <select value={form.facility_type} onChange={set('facility_type')}>
                {TYPES.map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}
              </select>
            </Field>
            <Field label="Country"><input value={form.country || ''} onChange={set('country')} /></Field>
            <Field label="Operational since" hint="Year, 1600 to 2100"><input type="number" value={form.operational_since ?? ''} onChange={set('operational_since')} /></Field>
          </div>
          <div className="form-actions">
            <button className="btn primary">Save</button>
            <button type="button" className="btn ghost" onClick={() => { setForm(null); setEditingId(null); }}>Cancel</button>
          </div>
        </form>
      )}

      {!rows ? <Loading /> : (
        <section className="card">
          <table>
            <thead><tr><th>Name</th><th>Type</th><th>Country</th><th className="num">Since</th><th className="num">Discoveries</th><th className="num">Observations</th>{isAdmin && <th />}</tr></thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.facility_id}>
                  <td>{f.name}</td>
                  <td>{f.facility_type.replace('_', ' ')}</td>
                  <td>{f.country || '—'}</td>
                  <td className="num">{f.operational_since || '—'}</td>
                  <td className="num">{f.discoveries}</td>
                  <td className="num">{f.observations}</td>
                  {isAdmin && (
                    <td className="row-actions">
                      <button className="btn ghost small" onClick={() => { setForm(f); setEditingId(f.facility_id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>
                      <button className="btn ghost small danger-text" onClick={() => remove(f)}>Delete</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
