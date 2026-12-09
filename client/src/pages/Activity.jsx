// Screen 13: Activity Log (admin)   CRUD: R (rows are written only by the audit trigger)
import { Fragment, useState } from 'react';
import { get } from '../api.js';
import { CrudTag, fmtDate, LoadError, Loading, PageHeader, useLoad } from '../components/ui.jsx';

const TABLES = ['celestial_body', 'star', 'exoplanet', 'galaxy', 'black_hole', 'observation', 'facility', 'project', 'project_body', 'app_user'];

// show only the columns that changed in an UPDATE
function changes(row) {
  if (row.operation !== 'UPDATE') return null;
  return Object.keys(row.new_data)
    .filter((k) => JSON.stringify(row.old_data[k]) !== JSON.stringify(row.new_data[k]))
    .map((k) => `${k}: ${JSON.stringify(row.old_data[k])} → ${JSON.stringify(row.new_data[k])}`)
    .join('; ');
}

export default function Activity() {
  const [table, setTable] = useState('');
  const [open, setOpen] = useState(null);
  const { data: rows, error, reload } = useLoad(
    (signal) => get(`/activity${table ? `?table=${table}` : ''}`, { signal }),
    [table]
  );
  const toggle = (id) => setOpen(open === id ? null : id);

  return (
    <>
      <PageHeader title="Activity log" subtitle="Filled automatically by the audit trigger. The app can read it but cannot change it.">
        <CrudTag ops="R" />
      </PageHeader>
      <div className="filters card">
        <select value={table} onChange={(e) => setTable(e.target.value)} aria-label="Table">
          <option value="">All tables</option>
          {TABLES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      {!rows ? (error ? <LoadError message={error} onRetry={reload} /> : <Loading />) : (
        <section className="card">
          <p className="small muted">Click a row, or select it and press Enter, to see the full before/after data.</p>
          <div className="table-scroll"><table>
            <thead><tr><th>When</th><th>Who</th><th>Operation</th><th>Table</th><th className="num">Record</th><th>Change</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.log_id}>
                  <tr
                    className="clickable"
                    tabIndex={0}
                    aria-expanded={open === r.log_id}
                    onClick={() => toggle(r.log_id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(r.log_id); }
                    }}
                  >
                    <td>{fmtDate(r.changed_at, true)}</td>
                    <td>{r.changed_by}</td>
                    <td><span className={`op op-${r.operation}`}>{r.operation}</span></td>
                    <td>{r.table_name}</td>
                    <td className="num">{r.record_id}</td>
                    <td className="small">{changes(r) || (r.new_data?.name || r.old_data?.name || r.new_data?.title || r.old_data?.title || '')}</td>
                  </tr>
                  {open === r.log_id && (
                    <tr><td colSpan={6}>
                      <div className="json-pair">
                        <div><b>old_data</b><pre className="code">{JSON.stringify(r.old_data, null, 2) || 'NULL'}</pre></div>
                        <div><b>new_data</b><pre className="code">{JSON.stringify(r.new_data, null, 2) || 'NULL'}</pre></div>
                      </div>
                    </td></tr>
                  )}
                </Fragment>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="muted">No activity yet. Add, edit or delete something and it will appear here.</td></tr>}
            </tbody>
          </table></div>
        </section>
      )}
    </>
  );
}
