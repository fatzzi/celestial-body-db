// Screen 12: Users (admin)   CRUD: C, R, U (role), D
import { useState } from 'react';
import { del, get, patch, post } from '../api.js';
import { useAuth } from '../App.jsx';
import { Alert, CrudTag, Field, fmtDate, LoadError, Loading, PageHeader, useBusy, useLoad } from '../components/ui.jsx';

const ROLES = ['admin', 'researcher', 'student'];

export default function Users() {
  const { user } = useAuth();
  const { data: rows, error, reload: load } = useLoad((signal) => get('/users', { signal }), []);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState({});
  const [busy, run] = useBusy();

  const create = (e) => {
    e.preventDefault();
    return run(async () => {
      try { await post('/users', form); setForm(null); load(); setMsg({ info: 'User created.' }); }
      catch (err) { setMsg({ error: err.message }); }
    });
  };
  const changeRole = (u, role) => run(async () => {
    try { await patch(`/users/${u.user_id}/role`, { role }); load(); }
    catch (err) { setMsg({ error: err.message }); }   // e.g. "At least one admin must remain"
  });
  const remove = (u) => run(async () => {
    if (!window.confirm(`Delete ${u.username}? Their projects are deleted too.`)) return;
    try { await del(`/users/${u.user_id}`); load(); }
    catch (err) { setMsg({ error: err.message }); }   // RESTRICT when they have observations
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Users" subtitle="Every user has exactly one role (Rule 1).">
        <CrudTag ops="CRUD" />
        {!form && <button className="btn primary" onClick={() => setForm({ username: '', email: '', password: '', role: 'researcher', institution: '' })}>Add user</button>}
      </PageHeader>
      <Alert onClose={() => setMsg({})}>{msg.error}</Alert>
      <Alert kind="info" onClose={() => setMsg({})}>{msg.info}</Alert>

      {form && (
        <form className="card form" onSubmit={create}>
          <h2>New user</h2>
          <div className="grid">
            <Field label="Username *"><input value={form.username} onChange={set('username')} required /></Field>
            <Field label="Email *"><input type="email" value={form.email} onChange={set('email')} required /></Field>
            <Field label="Password *"><input type="password" value={form.password} onChange={set('password')} required /></Field>
            <Field label="Role">
              <select value={form.role} onChange={set('role')}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
            </Field>
            <Field label="Institution"><input value={form.institution} onChange={set('institution')} /></Field>
          </div>
          <div className="form-actions">
            <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create'}</button>
            <button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}

      {!rows ? (error ? <LoadError message={error} onRetry={load} /> : <Loading />) : (
        <section className="card">
          <div className="table-scroll"><table>
            <thead><tr><th>Username</th><th>Email</th><th>Institution</th><th>Role</th><th className="num">Observations</th><th className="num">Projects</th><th>Joined</th><th /></tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.user_id}>
                  <td>{u.username}</td>
                  <td>{u.email}</td>
                  <td>{u.institution || '—'}</td>
                  <td>
                    <select value={u.role} disabled={busy || u.user_id === user.user_id} onChange={(e) => changeRole(u, e.target.value)} aria-label={`Role of ${u.username}`}>
                      {ROLES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="num">{u.observations}</td>
                  <td className="num">{u.projects}</td>
                  <td>{fmtDate(u.created_at)}</td>
                  <td className="row-actions">
                    {u.user_id !== user.user_id && <button className="btn ghost small danger-text" onClick={() => remove(u)} disabled={busy}>Delete</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>
      )}
    </>
  );
}
