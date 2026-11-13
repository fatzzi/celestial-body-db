// Screen 1: Login   CRUD: R (fn_authenticate)
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { post } from '../api.js';
import { useAuth } from '../App.jsx';
import { Alert, Field } from '../components/ui.jsx';

const DEMO = [
  ['admin', 'admin123', 'admin'],
  ['dr_sara', 'research123', 'researcher'],
  ['ali', 'student123', 'student'],
];

export default function Login() {
  const { login } = useAuth();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      login(await post('/auth/login', form));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <div className="brand big"><span className="logo" aria-hidden="true" />Celestial DB</div>
        <p className="muted">Stars, exoplanets, black holes and galaxies in one database.</p>
        <Alert>{error}</Alert>
        <Field label="Username">
          <input autoFocus value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
        </Field>
        <Field label="Password">
          <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </Field>
        <button className="btn primary wide" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="small">No account? <Link to="/register">Register as a student</Link></p>

        <div className="demo-logins">
          <span className="small muted">Demo accounts (click to fill):</span>
          {DEMO.map(([u, p, r]) => (
            <button type="button" key={u} className="btn ghost small" onClick={() => setForm({ username: u, password: p })}>
              {u} <span className={`role role-${r}`}>{r}</span>
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}
