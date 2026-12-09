// Screen 6: Add / Edit Body   CRUD: C (CALL sp_add_*), U (UPDATE in a transaction)
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, put } from '../api.js';
import { useAuth } from '../App.jsx';
import { FIELDS } from '../bodyFields.js';
import { Alert, CrudTag, Field, LoadError, Loading, PageHeader, TYPE_LABEL, useBusy } from '../components/ui.jsx';

export default function BodyForm() {
  const { id } = useParams();            // undefined = new body
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { canEdit } = useAuth();
  const [form, setForm] = useState({ body_type: 'star', name: '' });
  const [opts, setOpts] = useState({ star: [], galaxy: [], facility: [] });
  const [error, setError] = useState('');
  const [ready, setReady] = useState(!editing);
  const [attempt, setAttempt] = useState(0);
  const [busy, run] = useBusy();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError('');
    Promise.all([get('/bodies/options?type=star', { signal }), get('/bodies/options?type=galaxy', { signal }), get('/facilities', { signal })])
      .then(([star, galaxy, facility]) =>
        setOpts({
          star: star.map((s) => [s.body_id, s.name]),
          galaxy: galaxy.map((g) => [g.body_id, g.name]),
          facility: facility.map((f) => [f.facility_id, f.name]),
        }))
      .catch((e) => { if (e.name !== 'AbortError') setError(e.message); });
    if (editing) {
      setReady(false);
      get(`/bodies/${id}`, { signal })
        .then((b) => { setForm(b); setReady(true); })
        .catch((e) => { if (e.name !== 'AbortError') setError(e.message); });
    }
    return () => controller.abort();   // leaving the page or opening another body
  }, [id, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!canEdit) return <Alert>Only admins and researchers can add or edit bodies.</Alert>;
  if (!ready) return error ? <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} /> : <Loading />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    return run(async () => {
      setError('');
      try {
        if (editing) {
          await put(`/bodies/${id}`, form);
          navigate(`/bodies/${id}`);
        } else {
          const r = await post('/bodies', form);
          navigate(`/bodies/${r.body_id}`);
        }
      } catch (err) {
        setError(err.message);   // e.g. a CHECK constraint or trigger message from PostgreSQL
      }
    });
  };

  return (
    <>
      <p className="crumbs"><Link to="/bodies">Catalogue</Link> / {editing ? form.name : 'New body'}</p>
      <PageHeader
        title={editing ? `Edit ${form.name}` : 'Add a celestial body'}
        subtitle={editing ? 'Saves the name and the type-specific values together in one transaction.' : 'One stored-procedure call creates both the body and its type record.'}>
        <CrudTag ops={editing ? 'RU' : 'CR'} />
      </PageHeader>

      <form className="card form" onSubmit={submit} noValidate={false}>
        <Alert>{error}</Alert>
        <div className="grid">
          <Field label="Type" hint={editing ? 'The type of a body cannot change (trigger trg_body_type_locked)' : undefined}>
            <select value={form.body_type} onChange={set('body_type')} disabled={editing}>
              {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Name" hint="Must be unique">
            <input value={form.name || ''} onChange={set('name')} required maxLength={100} />
          </Field>

          {FIELDS[form.body_type].map((f) => (
            <Field key={f.key} label={f.label + (f.unit ? ` (${f.unit})` : '') + (f.required ? ' *' : '')}>
              {f.options ? (
                <select value={form[f.key] ?? ''} onChange={set(f.key)} required={f.required}>
                  <option value="">{f.required ? 'Choose…' : 'None / unknown'}</option>
                  {opts[f.options].map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  {/* the current link may point to a body that has since been deactivated:
                      keep it selectable so the rest of the record can still be edited */}
                  {form[f.key] != null && form[f.key] !== '' && form[f.display]
                    && !opts[f.options].some(([v]) => String(v) === String(form[f.key]))
                    && <option value={form[f.key]}>{form[f.display]} (inactive)</option>}
                </select>
              ) : f.choices ? (
                <select value={form[f.key] ?? ''} onChange={set(f.key)} required={f.required}>
                  <option value="">{f.required ? 'Choose…' : 'Unknown'}</option>
                  {f.choices.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
                </select>
              ) : (
                <input
                  type={f.type}
                  value={form[f.key] ?? ''}
                  onChange={set(f.key)}
                  placeholder={f.placeholder}
                  step={f.step || 'any'}
                  required={f.required}
                />
              )}
            </Field>
          ))}
        </div>
        <p className="small muted">Ranges are checked by the database (CHECK constraints), so even a wrong value sent directly to the API is rejected.</p>
        <div className="form-actions">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create body'}</button>
          <Link className="btn ghost" to={editing ? `/bodies/${id}` : '/bodies'}>Cancel</Link>
        </div>
      </form>
    </>
  );
}
