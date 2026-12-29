import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate, fmtTime, localDateOf, today } from '../api';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n) => String(n).padStart(2, '0');

const monthOf = (date) => date.slice(0, 7); // "2026-12-05" -> "2026-12"
const monthLabel = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
};
const shiftMonth = (m, delta) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const lastDayOf = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo, 0).getDate();
};

// Calendar ke cells (Monday se shuru). Khali jagah = null
function buildCells(month) {
  const [y, mo] = month.split('-').map(Number);
  const startOffset = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= lastDayOf(month); d++) cells.push(`${month}-${pad(d)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function downloadCsv(filename, transactions) {
  const header = ['Date', 'Time', 'Type', 'Part ID', 'Part Name', 'Part Number', 'Category', 'Quantity', 'Issued To', 'For / Used For', 'Note'];
  const rows = transactions.map((r) => [
    r.date, fmtTime(r.createdAt), r.type === 'IN' ? 'Stock In' : 'Stock Out',
    r.partId, r.partName, r.partNumber, r.category, r.quantity,
    r.issuedTo, r.type === 'IN' ? r.usedFor : r.issuedFor, r.note,
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = filename;
  a.click();
}

export default function Activity() {
  const todayStr = today();
  const [month, setMonth] = useState(monthOf(todayStr));
  const [selected, setSelected] = useState(todayStr);
  const [days, setDays] = useState({}); // { '2026-12-05': {inCount, outCount, inQty, outQty} }
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');

  // Calendar ka mahine ka summary
  useEffect(() => {
    let cancelled = false;
    api.get('/activity/calendar?month=' + month)
      .then((r) => {
        if (cancelled) return;
        const map = {};
        r.days.forEach((d) => { map[d.date] = d; });
        setDays(map);
        setError('');
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, [month]);

  // Chune hue din ki transactions
  useEffect(() => {
    let cancelled = false;
    setDetail(null);
    api.get('/activity?from=' + selected)
      .then((r) => !cancelled && setDetail(r))
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, [selected]);

  const cells = useMemo(() => buildCells(month), [month]);

  const monthTotals = useMemo(() => {
    const t = { count: 0, inQty: 0, outQty: 0, activeDays: 0 };
    Object.values(days).forEach((d) => {
      t.count += d.inCount + d.outCount;
      t.inQty += d.inQty;
      t.outQty += d.outQty;
      t.activeDays += 1;
    });
    return t;
  }, [days]);

  const goToDate = (date) => {
    if (!date) return;
    setSelected(date);
    setMonth(monthOf(date));
  };

  const changeMonth = (delta) => {
    const m = shiftMonth(month, delta);
    setMonth(m);
    setSelected(m === monthOf(todayStr) ? todayStr : `${m}-01`);
  };

  const exportMonth = async () => {
    try {
      const r = await api.get(`/activity?from=${month}-01&to=${month}-${pad(lastDayOf(month))}`);
      downloadCsv(`activity-${month}.csv`, r.transactions);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <>
      <div className="page-head">
        <h2>Activity</h2>
        <div className="actions">
          <button className="secondary" onClick={() => goToDate(todayStr)}>Today</button>
          <input type="date" value={selected} onChange={(e) => goToDate(e.target.value)} aria-label="Date chunein" />
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}

      <div className="panel">
        <div className="cal-head">
          <button className="secondary btn-sm" onClick={() => changeMonth(-1)} aria-label="Pichhla mahina">‹</button>
          <h3 className="cal-title">{monthLabel(month)}</h3>
          <button className="secondary btn-sm" onClick={() => changeMonth(1)} aria-label="Agla mahina">›</button>
          <span className="cal-summary muted">
            {monthTotals.count} transactions · {monthTotals.activeDays} active days · In {monthTotals.inQty} · Out {monthTotals.outQty}
          </span>
          <button className="secondary btn-sm cal-export" onClick={exportMonth}>Export month CSV</button>
        </div>

        <div className="cal-grid">
          {WEEKDAYS.map((w) => <div key={w} className="cal-wd">{w}</div>)}
          {cells.map((d, i) => {
            if (!d) return <div key={'e' + i} className="cal-cell empty" />;
            const s = days[d];
            const total = s ? s.inCount + s.outCount : 0;
            const lvl = total === 0 ? '' : total <= 2 ? ' lvl-1' : total <= 5 ? ' lvl-2' : ' lvl-3';
            return (
              <button
                key={d}
                type="button"
                className={'cal-cell' + lvl + (d === todayStr ? ' today' : '') + (d === selected ? ' selected' : '')}
                onClick={() => setSelected(d)}
                title={s ? `${total} transactions (In qty ${s.inQty}, Out qty ${s.outQty})` : 'Koi activity nahi'}
              >
                <span className="cal-day">{Number(d.slice(8))}</span>
                {s && (
                  <span className="cal-pills">
                    {s.inCount > 0 && <span className="pill in">In {s.inCount}</span>}
                    {s.outCount > 0 && <span className="pill out">Out {s.outCount}</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="muted cal-legend">Transaction count (In / Out). Click on any day to view its complete transaction list.</p>
      </div>

      <div className="page-head day-head">
        <h3>{new Date(selected + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
        {detail && detail.transactions.length > 0 && (
          <button className="secondary btn-sm" onClick={() => downloadCsv(`activity-${selected}.csv`, detail.transactions)}>
            Export day CSV
          </button>
        )}
      </div>

      {!detail ? <p>Loading...</p> : (
        <>
          <div className="cards">
            <div className="card"><span>Transactions</span><strong>{detail.summary.count}</strong></div>
            <div className="card"><span>Stock In (qty)</span><strong>{detail.summary.inQty}</strong></div>
            <div className="card"><span>Stock Out (qty)</span><strong>{detail.summary.outQty}</strong></div>
          </div>

          <div className="panel">
            <table>
              <thead>
                <tr><th>Time</th><th>Type</th><th>Part</th><th>Part No.</th><th>Category</th><th>Qty</th><th>Issued To</th><th>For / Used For</th><th>Note</th></tr>
              </thead>
              <tbody>
                {detail.transactions.length === 0 && (
                  <tr><td colSpan="9" className="muted">No transactions were recorded on this day.</td></tr>
                )}
                {detail.transactions.map((r) => {
                  const entered = localDateOf(r.createdAt);
                  return (
                    <tr key={r.type + r.id}>
                      <td>
                        {fmtTime(r.createdAt)}
                        {entered && entered !== r.date && (
                          <span className="tag" title={`Ye entry ${fmtDate(entered)} ko ki gayi thi`}>back-dated</span>
                        )}
                      </td>
                      <td><span className={'badge ' + (r.type === 'IN' ? 'in' : 'out')}>{r.type === 'IN' ? 'IN' : 'OUT'}</span></td>
                      <td><Link to={'/parts/' + r.partId}>{r.partId}</Link> – {r.partName}</td>
                      <td>{r.partNumber}</td>
                      <td>{r.category}</td>
                      <td>{r.type === 'IN' ? '+' : '-'}{r.quantity}</td>
                      <td>{r.issuedTo}</td>
                      <td>{r.type === 'IN' ? r.usedFor : r.issuedFor}</td>
                      <td>{r.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
