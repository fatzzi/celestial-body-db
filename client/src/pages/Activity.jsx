// Screen 13: Activity Log (admin)   CRUD: R (rows are written only by the audit trigger)
import { Fragment, useEffect, useState } from 'react';
import { get } from '../api.js';
import { Alert, CrudTag, fmtDate, Loading, PageHeader } from '../components/ui.jsx';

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
  const [rows, setRows] = useState(null);
  const [table, setTable] = useState('');
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    get(`/activity${table ? `?table=${table}` : ''}`).then(setRows).catch((e) => setError(e.message));
  }, [table]);

  return (
    <>
      <PageHeader title="Activity log" subtitle="Filled automatically by the audit trigger. The app can read it but cannot change it.">
        <CrudTag ops="R" />
      </PageHeader>
      <Alert>{error}</Alert>
      <div className="filters card">
        <select value={table} onChange={(e) => setTable(e.target.value)} aria-label="Table">
          <option value="">All tables</option>
          {TABLES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      {!rows ? <Loading /> : (
        <section className="card">
          <table>
            <thead><tr><th>When</th><th>Who</th><th>Operation</th><th>Table</th><th className="num">Record</th><th>Change</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.log_id}>
                  <tr onClick={() => setOpen(open === r.log_id ? null : r.log_id)} className="clickable">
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
          </table>
        </section>
      )}
    </>
  );
}
