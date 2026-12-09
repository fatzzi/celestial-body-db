// Screen 7: Observations   CRUD: C (CALL sp_record_observation), R, U, D (own rows, or any for admin)
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { del, get, post, put } from '../api.js';
import { useAuth } from '../App.jsx';
import { Alert, BodyLink, CrudTag, Field, fmtDate, LoadError, Loading, PageHeader, TypeBadge, useBusy, useLoad } from '../components/ui.jsx';

const BANDS = ['radio', 'microwave', 'infrared', 'optical', 'ultraviolet', 'x-ray', 'gamma-ray'];
const empty = { body_id: '', facility_id: '', observed_at: '', wavelength_band: 'optical', notes: '' };

// <input type="datetime-local"> wants "YYYY-MM-DDTHH:MM" in local time
const toLocalInput = (v) => {
  const d = new Date(v);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function Observations() {
  const { user, canEdit, isAdmin } = useAuth();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState({ mine: false, band: '' });
  const [form, setForm] = useState(params.get('new') ? { ...empty, body_id: params.get('new') } : null);
  const [editingId, setEditingId] = useState(null);
  const [msg, setMsg] = useState({});
  const [busy, run] = useBusy();

  // Changing a filter cancels the previous request (see useLoad).
  const qs = new URLSearchParams({ mine: filter.mine, ...(filter.band ? { band: filter.band } : {}) }).toString();
  const { data: rows, error, reload: load } = useLoad((signal) => get(`/observations?${qs}`, { signal }), [qs]);
  const noList = () => Promise.resolve([]);
  const { data: bodies } = useLoad((signal) => (canEdit ? get('/bodies/options', { signal }) : noList()), [canEdit]);
  const { data: facilities } = useLoad((signal) => (canEdit ? get('/facilities', { signal }) : noList()), [canEdit]);

  // run() ignores a second click while the first save is still running,
  // so a double click cannot record the same observation twice.
  const save = (e) => {
    e.preventDefault();
    return run(async () => {
      try {
        const body = { ...form, observed_at: form.observed_at ? new Date(form.observed_at).toISOString() : null };
        if (editingId) await put(`/observations/${editingId}`, body);
        else await post('/observations', body);
        setMsg({ info: editingId ? 'Observation updated.' : 'Observation recorded.' });
        setForm(null);
        setEditingId(null);
        load();
      } catch (err) {
        setMsg({ error: err.message });   // trigger messages: future date, inactive body, facility year
      }
    });
  };

  const remove = (o) => run(async () => {
    if (!window.confirm('Delete this observation?')) return;
    try { await del(`/observations/${o.observation_id}`); load(); }
    catch (err) { setMsg({ error: err.message }); }
  });

  function edit(o) {
    setEditingId(o.observation_id);
    setForm({ body_id: o.body_id, body_name: o.body_name, facility_id: o.facility_id, observed_at: toLocalInput(o.observed_at), wavelength_band: o.wavelength_band, notes: o.notes || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Observations" subtitle="Each observation links one body, one facility and one user.">
        <CrudTag ops={canEdit ? 'CRUD' : 'R'} />
        {canEdit && !form && <button className="btn primary" onClick={() => { setForm(empty); setEditingId(null); }}>Record observation</button>}
      </PageHeader>

      <Alert onClose={() => setMsg({})}>{msg.error}</Alert>
      <Alert kind="info" onClose={() => setMsg({})}>{msg.info}</Alert>

      {form && (
        <form className="card form" onSubmit={save}>
          <h2>{editingId ? 'Edit observation' : 'New observation'}</h2>
          <div className="grid">
            <Field label="Body *">
              <select value={form.body_id} onChange={set('body_id')} required>
                <option value="">Choose…</option>
                {(bodies || []).map((b) => <option key={b.body_id} value={b.body_id}>{b.name} ({b.body_type.replace('_', ' ')})</option>)}
                {/* editing an observation of a body that was deactivated later */}
                {form.body_name && bodies && !bodies.some((b) => String(b.body_id) === String(form.body_id))
                  && <option value={form.body_id}>{form.body_name} (inactive)</option>}
              </select>
            </Field>
            <Field label="Facility *">
              <select value={form.facility_id} onChange={set('facility_id')} required>
                <option value="">Choose…</option>
                {(facilities || []).map((f) => <option key={f.facility_id} value={f.facility_id}>{f.name}{f.operational_since ? ` (since ${f.operational_since})` : ''}</option>)}
              </select>
            </Field>
            <Field label="Observed at *" hint="Cannot be in the future, or before the facility existed (trigger)">
              <input type="datetime-local" value={form.observed_at} onChange={set('observed_at')} required />
            </Field>
            <Field label="Wavelength band *">
              <select value={form.wavelength_band} onChange={set('wavelength_band')}>
                {BANDS.map((b) => <option key={b}>{b}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Notes">
            <textarea rows={2} value={form.notes} onChange={set('notes')} />
          </Field>
          <div className="form-actions">
            <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save' : 'Record'}</button>
            <button type="button" className="btn ghost" onClick={() => { setForm(null); setEditingId(null); }}>Cancel</button>
          </div>
        </form>
      )}

      <div className="filters card">
        <label className="check"><input type="checkbox" checked={filter.mine} onChange={(e) => setFilter({ ...filter, mine: e.target.checked })} /> Only mine</label>
        <select value={filter.band} onChange={(e) => setFilter({ ...filter, band: e.target.value })} aria-label="Band">
          <option value="">All bands</option>
          {BANDS.map((b) => <option key={b}>{b}</option>)}
        </select>
      </div>

      {!rows ? (error ? <LoadError message={error} onRetry={load} /> : <Loading />) : (
        <section className="card">
          <div className="table-scroll"><table>
            <thead><tr><th>Date</th><th>Body</th><th>Facility</th><th>Band</th><th>Observer</th><th>Notes</th><th /></tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.observation_id}>
                  <td>{fmtDate(o.observed_at, true)}</td>
                  <td><BodyLink id={o.body_id} name={o.body_name} /> <TypeBadge type={o.body_type} /></td>
                  <td>{o.facility_name}</td>
                  <td>{o.wavelength_band}</td>
                  <td>{o.observer}</td>
                  <td className="notes">{o.notes}</td>
                  <td className="row-actions">
                    {canEdit && (o.user_id === user.user_id || isAdmin) && (<>
                      <button className="btn ghost small" onClick={() => edit(o)}>Edit</button>
                      <button className="btn ghost small danger-text" onClick={() => remove(o)} disabled={busy}>Delete</button>
                    </>)}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={7} className="muted">No observations.</td></tr>}
            </tbody>
          </table></div>
        </section>
      )}
    </>
  );
}
