// Screen 4: Catalogue (list of bodies)   CRUD: R
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { get } from '../api.js';
import { useAuth } from '../App.jsx';
import { Orb } from '../components/Art.jsx';
import { CrudTag, LoadError, Loading, PageHeader, TYPE_LABEL, TypeBadge, useLoad } from '../components/ui.jsx';

export default function Catalogue() {
  const { canEdit } = useAuth();
  const [params, setParams] = useSearchParams();
  const type = params.get('type') || '';
  const status = params.get('status') || 'active';
  const page = Number(params.get('page') || 1);
  const [q, setQ] = useState(params.get('q') || '');

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };

  // A new search cancels the previous one, so results always match the filters shown.
  const qs = new URLSearchParams({ type, status, page, q: params.get('q') || '' }).toString();
  const { data, error, reload } = useLoad((signal) => get(`/bodies?${qs}`, { signal }), [qs]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageHeader title="Catalogue" art="galaxy" subtitle="Pick a body to explore.">
        <CrudTag ops="R" />
        {canEdit && <Link className="btn primary" to="/bodies/new">Add body</Link>}
      </PageHeader>

      <div className="orb-picker" role="group" aria-label="Type">
        {['', ...Object.keys(TYPE_LABEL)].map((k) => (
          <button key={k || 'all'} type="button" className={type === k ? 'on' : ''} aria-pressed={type === k}
            onClick={() => update({ type: k })}>
            {k ? <Orb type={k} size={56} /> : <span className="orb-all"><Orb type="star" size={26} /><Orb type="exoplanet" size={26} /><Orb type="black_hole" size={26} /><Orb type="galaxy" size={26} /></span>}
            <span>{k ? (k === 'galaxy' ? 'Galaxies' : `${TYPE_LABEL[k]}s`) : 'Everything'}</span>
          </button>
        ))}
      </div>

      <form className="filters card" onSubmit={(e) => { e.preventDefault(); update({ q }); }}>
        <input placeholder="Search by name…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => update({ status: e.target.value })} aria-label="Status">
          <option value="active">Active</option>
          <option value="inactive">Inactive (soft deleted)</option>
          <option value="all">All</option>
        </select>
        <button className="btn">Search</button>
      </form>

      {!data ? (error ? <LoadError message={error} onRetry={reload} /> : <Loading />) : (
        <section className="card">
          <p className="found"><b>{data.total}</b> found</p>
          <table>
            <thead><tr><th>Name</th><th>Type</th><th>Summary</th><th>Galaxy</th><th className="num">Obs.</th></tr></thead>
            <tbody>
              {data.rows.map((b) => (
                <tr key={b.body_id} className={b.is_active ? '' : 'inactive'}>
                  <td><Link to={`/bodies/${b.body_id}`}>{b.name}</Link>{!b.is_active && <span className="badge muted-badge">inactive</span>}</td>
                  <td><TypeBadge type={b.body_type} /></td>
                  <td>{b.summary}</td>
                  <td>{b.galaxy_name || '—'}</td>
                  <td className="num">{b.observation_count}</td>
                </tr>
              ))}
              {data.rows.length === 0 && <tr><td colSpan={5} className="muted">No bodies match.</td></tr>}
            </tbody>
          </table>
          {pages > 1 && (
            <div className="pager">
              <button className="btn small" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>Previous</button>
              <span>Page {page} of {pages}</span>
              <button className="btn small" disabled={page >= pages} onClick={() => update({ page: page + 1 })}>Next</button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
