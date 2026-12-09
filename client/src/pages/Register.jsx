// Screen 2: Register   CRUD: C (fn_register_user)
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { post } from '../api.js';
import { useAuth } from '../App.jsx';
import { Alert, Field, useBusy } from '../components/ui.jsx';

export default function Register() {
  const { login } = useAuth();
  const [form, setForm] = useState({ username: '', email: '', password: '', institution: '' });
  const [error, setError] = useState('');
  const [busy, run] = useBusy();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    return run(async () => {
      setError('');
      try {
        login(await post('/auth/register', form));
      } catch (err) {
        setError(err.message);
      }
    });
  };

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <h1>Create a student account</h1>
        <p className="muted small">Researcher and admin accounts are created by an admin.</p>
        <Alert>{error}</Alert>
        <Field label="Username" hint="At least 3 characters">
          <input value={form.username} onChange={set('username')} required minLength={3} />
        </Field>
        <Field label="Email">
          <input type="email" value={form.email} onChange={set('email')} required />
        </Field>
        <Field label="Password" hint="At least 6 characters; stored as a bcrypt hash">
          <input type="password" value={form.password} onChange={set('password')} required minLength={6} />
        </Field>
        <Field label="Institution (optional)">
          <input value={form.institution} onChange={set('institution')} />
        </Field>
        <button className="btn primary wide" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button>
        <p className="small">Already registered? <Link to="/login">Log in</Link></p>
      </form>
    </div>
  );
}
