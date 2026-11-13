// Screen 11: Reports   CRUD: R (analytical queries, each showing a different SQL concept)
import { useEffect, useState } from 'react';
import { get } from '../api.js';
import { Alert, CrudTag, fmt, Loading, PageHeader } from '../components/ui.jsx';

const label = (k) => k.replace(/_/g, ' ');

export default function Reports() {
  const [reports, setReports] = useState(null);
  const [active, setActive] = useState(0);
  const [showSql, setShowSql] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { get('/reports').then(setReports).catch((e) => setError(e.message)); }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!reports) return <Loading />;
  const r = reports[active];
  const cols = r.rows.length ? Object.keys(r.rows[0]) : [];

  return (
    <>
      <PageHeader title="Reports" subtitle="Analytical queries over the catalogue. Each one demonstrates a different SQL feature.">
        <CrudTag ops="R" />
      </PageHeader>

      <div className="report-layout">
        <nav className="report-list card">
          {reports.map((x, i) => (
            <button key={x.key} className={i === active ? 'active' : ''} onClick={() => setActive(i)}>
              <span>{x.title}</span>
              <span className="concept">{x.concept}</span>
            </button>
          ))}
        </nav>

        <section className="card report-body">
          <h2>{r.title}</h2>
          <p><span className="badge concept-badge">{r.concept}</span></p>
          <p className="muted">{r.explanation}</p>
          <label className="check small"><input type="checkbox" checked={showSql} onChange={(e) => setShowSql(e.target.checked)} /> Show query</label>
          {showSql && <pre className="code">{r.sql}</pre>}
          <p className="small muted">{r.rows.length} rows</p>
          <div className="table-scroll">
            <table>
              <thead><tr>{cols.map((c) => <th key={c} className={typeof r.rows[0][c] === 'number' ? 'num' : ''}>{label(c)}</th>)}</tr></thead>
              <tbody>
                {r.rows.map((row, i) => (
                  <tr key={i} className={row.observer === 'ALL OBSERVERS' || row.band === 'all bands' ? 'subtotal' : ''}>
                    {cols.map((c) => <td key={c} className={typeof row[c] === 'number' ? 'num' : ''}>{typeof row[c] === 'number' && !/year|rank/.test(c) ? fmt(row[c]) : row[c] ?? '—'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
