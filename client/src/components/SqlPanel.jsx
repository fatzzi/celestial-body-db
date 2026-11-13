import { useEffect, useState } from 'react';
import { onSql } from '../api.js';

// Floating "SQL" drawer: shows the exact statements the server ran for the
// latest requests. Lets us point at any screen in the demo and say
// "this is the query behind it".

const KEYWORDS =
  /\b(SELECT|FROM|WHERE|AND|OR|NOT|IN|IS|NULL|JOIN|LEFT|INNER|ON|USING|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|AS|INSERT INTO|VALUES|RETURNING|UPDATE|SET|DELETE|CALL|BEGIN|COMMIT|ROLLBACK|WITH|UNION ALL|DISTINCT|COUNT|SUM|AVG|MIN|MAX|EXISTS|CASE|WHEN|THEN|ELSE|END|OVER|FILTER|COALESCE|LIKE|BETWEEN|FOR UPDATE|DESC|ASC|NULLS LAST)\b/g;

function highlight(sql) {
  const parts = [];
  let last = 0;
  for (const m of sql.matchAll(KEYWORDS)) {
    if (m.index > last) parts.push(sql.slice(last, m.index));
    parts.push(<b key={m.index}>{m[0]}</b>);
    last = m.index + m[0].length;
  }
  parts.push(sql.slice(last));
  return parts;
}

// remove the common leading indentation so multi-line SQL lines up
function dedent(sql) {
  const lines = sql.split('\n');
  const indents = lines.slice(1).filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return [lines[0].trim(), ...lines.slice(1).map((l) => l.slice(cut))].join('\n');
}

export default function SqlPanel() {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState([]);

  useEffect(
    () => onSql((e) => setEntries((prev) => [e, ...prev].slice(0, 12))),
    []
  );

  return (
    <>
      <button className="sql-toggle" onClick={() => setOpen(!open)} title="Show the SQL behind this screen">
        {open ? 'Close SQL' : `SQL${entries.length ? ` (${entries.length})` : ''}`}
      </button>
      {open && (
        <aside className="sql-panel">
          <div className="sql-head">
            <h3>SQL run by the server</h3>
            <button className="btn ghost small" onClick={() => setEntries([])}>Clear</button>
          </div>
          <p className="muted small">Newest request first. Values are sent separately as parameters ($1, $2 ...), which prevents SQL injection.</p>
          {entries.length === 0 && <p className="muted">Use the app and the queries will appear here.</p>}
          {entries.map((e, i) => (
            <div key={i} className={`sql-entry ${e.ok ? '' : 'failed'}`}>
              <div className="sql-req">
                <span className="method">{e.method}</span> /api{e.path}
                {!e.ok && <span className="err"> rejected: {e.error}</span>}
              </div>
              {e.statements.map((s, j) => (
                <div key={j} className="sql-stmt">
                  <pre>{highlight(dedent(s.sql))}</pre>
                  {s.params && (
                    <div className="params">
                      params: {s.params.map((p, k) => (
                        <code key={k}>${k + 1} = {p === null ? 'NULL' : JSON.stringify(p)}</code>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </aside>
      )}
    </>
  );
}
