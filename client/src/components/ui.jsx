// Small shared UI pieces
import { Link } from 'react-router-dom';

export const TYPE_LABEL = {
  star: 'Star',
  exoplanet: 'Exoplanet',
  black_hole: 'Black hole',
  galaxy: 'Galaxy',
};

export function TypeBadge({ type }) {
  return <span className={`badge type-${type}`}>{TYPE_LABEL[type] || type}</span>;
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
  return <p className="muted">Loading…</p>;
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

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-header">
      <div>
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
