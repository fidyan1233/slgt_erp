import { useEffect, useMemo, useState } from 'react';
import { api, downloadCsv, fmtL } from '../../api';

const round3 = (n) => Math.round(n * 1000) / 1000;

export default function OilByCrane() {
  const [oils, setOils] = useState([]);
  const [rows, setRows] = useState([]);
  const [range, setRange] = useState({ from: '', to: '' });
  const [error, setError] = useState('');

  useEffect(() => { api.get('/oil/types').then(setOils).catch(() => { }); }, []);

  useEffect(() => {
    const p = new URLSearchParams();
    if (range.from) p.set('from', range.from);
    if (range.to) p.set('to', range.to);
    api.get('/oil/by-crane?' + p.toString()).then((r) => { setRows(r); setError(''); }).catch((e) => setError(e.message));
  }, [range]);

  // Crane ke naam ko capital / small ka farq kiye baghair milana ("Crane 3" = "crane 3")
  const { cranes, colTotals, grand } = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => {
      const key = r.crane.trim().toLowerCase();
      if (!map.has(key)) map.set(key, { name: r.crane, cells: {}, total: 0 });
      const c = map.get(key);
      const cell = c.cells[r.oilId] || { issued: 0, returned: 0, netUsed: 0 };
      cell.issued += r.issued; cell.returned += r.returned; cell.netUsed += r.netUsed;
      c.cells[r.oilId] = cell;
      c.total += r.netUsed;
    });
    const list = [...map.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    const colTotals = {};
    let grand = 0;
    list.forEach((c) => {
      Object.entries(c.cells).forEach(([id, cell]) => { colTotals[id] = (colTotals[id] || 0) + cell.netUsed; });
      grand += c.total;
    });
    return { cranes: list, colTotals, grand };
  }, [rows]);

  const exportCsv = () =>
    downloadCsv(
      'oil-by-crane.csv',
      ['Crane', ...oils.map((o) => o.name + ' (net L)'), 'Total (net L)'],
      cranes.map((c) => [c.name || '(Remaining Crane Number)', ...oils.map((o) => round3(c.cells[o.id]?.netUsed || 0)), round3(c.total)])
    );

  return (
    <>
      <div className="toolbar">
        <label className="inline">From <input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></label>
        <label className="inline">To <input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></label>
        {(range.from || range.to) && <button className="secondary" onClick={() => setRange({ from: '', to: '' })}>Clear</button>}
        <button className="secondary" onClick={exportCsv}>Export CSV</button>
      </div>
      {error && <div className="alert error">{error}</div>}

      <div className="panel">
        <table>
          <thead>
            <tr><th>Crane</th>{oils.map((o) => <th key={o.id} className="num">{o.name}</th>)}<th className="num">Total</th></tr>
          </thead>
          <tbody>
            {cranes.length === 0 && <tr><td colSpan={oils.length + 2} className="muted">No records found.</td></tr>}
            {cranes.map((c) => (
              <tr key={c.name || 'pending'}>
                <td>{c.name || <span className="tag">(Remaining Crane Number)</span>}</td>
                {oils.map((o) => {
                  const cell = c.cells[o.id];
                  return (
                    <td key={o.id} className="num" title={cell ? `Issue ${fmtL(cell.issued)} L − Wapis ${fmtL(cell.returned)} L` : ''}>
                      {cell ? fmtL(round3(cell.netUsed)) : '—'}
                    </td>
                  );
                })}
                <td className="num"><strong>{fmtL(round3(c.total))}</strong></td>
              </tr>
            ))}
          </tbody>
          {cranes.length > 0 && (
            <tfoot>
              <tr className="table-foot">
                <td>Total</td>
                {oils.map((o) => <td key={o.id} className="num">{fmtL(round3(colTotals[o.id] || 0))}</td>)}
                <td className="num">{fmtL(round3(grand))}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="muted">
        Net Used (Litres) = Oil Issued − Oil Returned. The date filter is based on the issue date. Hover over any number to view issued and returned quantities separately.
      </p>    </>
  );
}
