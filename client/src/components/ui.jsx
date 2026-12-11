// Small shared UI pieces
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Art, Icon, Orb } from './Art.jsx';

export const TYPE_LABEL = {
  star: 'Star',
  exoplanet: 'Exoplanet',
  black_hole: 'Black hole',
  galaxy: 'Galaxy',
};

export function TypeBadge({ type }) {
  return (
    <span className={`badge type-${type}`}>
      <Orb type={type} size={18} />{TYPE_LABEL[type] || type}
    </span>
  );
}

export function BodyLink({ id, name }) {
  return <Link to={`/bodies/${id}`}>{name}</Link>;
}

export function Alert({ kind = 'error', children, onClose }) {
  if (!children) return null;
  return (
    <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onClose && <button className="close" onClick={onClose} aria-label="Dismiss">×</button>}
    </div>
  );
}

export function Loading() {
  return (
    <p className="loading" role="status">
      <Icon name="sparkle" size={28} /> Loading…
    </p>
  );
}

// Shown when a page's data could not be loaded, with a way to try again.
export function LoadError({ message, onRetry }) {
  return (
    <div className="alert error" role="alert">
      <span>Could not load this page: {message}</span>
      {onRetry && <button className="btn small" onClick={onRetry}>Try again</button>}
    </div>
  );
}

// useLoad(signal => get(...), [deps])  ->  { data, error, reload, setData }
// * When the deps change (e.g. another body id), the previous request is
//   cancelled, so a slow old answer can never replace the new one.
// * reload() fetches again with the same deps (after a save, or "Try again").
export function useLoad(load, deps) {
  const key = JSON.stringify(deps);
  // state.key records which deps the data belongs to. Data for other deps
  // is never returned, not even for the one render before the new request
  // starts, so another body's details can never flash on screen.
  const [state, setState] = useState({ key: null, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => setState({ key, data, error: '' }))
      .catch((e) => {
        if (e.name !== 'AbortError') {
          setState((s) => ({ key, data: s.key === key ? s.data : null, error: e.message }));
        }
      });
    return () => controller.abort();
  }, [key, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = state.key === key;
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const setData = useCallback((data) => setState({ key, data, error: '' }), [key]);
  return { data: current ? state.data : null, error: current ? state.error : '', reload, setData };
}

// const [busy, run] = useBusy();   onSubmit={() => run(async () => ...)}
// While a save is running, further clicks are ignored and buttons can be
// disabled with {busy}, so a double click cannot save twice.
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async (fn) => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    try {
      return await fn();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return [busy, run];
}

export function fmt(v, digits = 3) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v !== 'number') return v;
  if (v !== 0 && (Math.abs(v) >= 1e6 || Math.abs(v) < 1e-3)) return v.toExponential(2);
  return Number(v.toFixed(digits)).toLocaleString();
}

export function fmtDate(v, withTime = false) {
  if (!v) return '—';
  const d = new Date(v);
  return withTime
    ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : d.toLocaleDateString(undefined, { dateStyle: 'medium' });
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

// art: a body type ('star', 'galaxy'...) or an icon name ('telescope'...)
export function PageHeader({ title, subtitle, art, children }) {
  return (
    <div className="page-header">
      <div className="page-title">
        {art && <span className="page-art"><Art name={art} /></span>}
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}

export function CrudTag({ ops }) {
  return (
    <span className="crud" title="CRUD operations on this screen">
      {['C', 'R', 'U', 'D'].map((o) => (
        <span key={o} className={ops.includes(o) ? 'on' : ''}>{o}</span>
      ))}
    </span>
  );
}
