import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, downloadCsv, fmtDate, fmtDateTime, fmtL, today } from '../../api';
import DateFilter, { describeRange } from '../../components/DateFilter.jsx';
import FormModal from '../../components/FormModal.jsx';
import { useOilMeta } from './oilShared.jsx';

const round3 = (n) => Math.round(n * 1000) / 1000;
const LIMIT = 1000; // server ek baar mein itne hi records bhejta hai

export default function OilRegister() {
  const { oils, sugg, reload: reloadMeta } = useOilMeta();
  const [searchParams] = useSearchParams();
  const [issues, setIssues] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [editing, setEditing] = useState(null); // { issue, focusKey }
  const [msg, setMsg] = useState(null);

  // Shuru mein sirf Today ki date ke records (page halka rahe). Purane ke liye date filter.
  //   /oil?pending=1   -> crane-baaki wale (All dates mein, kyunke wo purane bhi ho sakte hain)
  //   /oil?date=YYYY-MM-DD -> us date ke records
  const [filters, setFilters] = useState(() => {
    const qDate = searchParams.get('date');
    if (searchParams.get('pending') === '1') return { from: '', to: '', oilId: '', search: '', pending: '1' };
    if (/^\d{4}-\d{2}-\d{2}$/.test(qDate || '')) return { from: qDate, to: qDate, oilId: '', search: '', pending: '' };
    return { from: today(), to: today(), oilId: '', search: '', pending: '' };
  });

  const loadIssues = useCallback(() => {
    const p = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v) p.set(k, v); });
    return api.get('/oil/issues?' + p.toString()).then(setIssues).catch((e) => setMsg({ type: 'error', text: e.message }));
  }, [filters]);
  const loadPending = useCallback(() => api.get('/oil/issues?pending=1').then((r) => setPendingCount(r.length)).catch(() => {}), []);

  useEffect(() => { loadIssues(); }, [loadIssues]);
  useEffect(() => { loadPending(); }, [loadPending]);

  const refreshAll = () => Promise.all([loadIssues(), reloadMeta(), loadPending()]);
  const setF = (k, v) => setFilters((f) => ({ ...f, [k]: v }));
  const setDates = ({ from, to }) => setFilters((f) => ({ ...f, from, to }));

  // "Remaining Crane Number" chalu karne par All dates dikhti hain (purane issues chhup na jayein); band karne par wapis Today
  const togglePending = () =>
    setFilters((f) => (f.pending ? { ...f, pending: '', from: today(), to: today() } : { ...f, pending: '1', from: '', to: '' }));

  const isDefault = filters.from === today() && filters.to === today() && !filters.oilId && !filters.search && !filters.pending;

  const totals = useMemo(() => {
    const t = { quantity: 0, returned: 0, netUsed: 0 };
    issues.forEach((i) => { t.quantity += i.quantity; t.returned += i.returned; t.netUsed += i.netUsed; });
    return { quantity: round3(t.quantity), returned: round3(t.returned), netUsed: round3(t.netUsed) };
  }, [issues]);

  const remove = async (i) => {
    const ok = window.confirm(
      `${i.issueNo} delete karna hai?\n${fmtL(i.quantity)} L ${i.oil} – ${i.issuedTo} ko\n\n` +
      `Is ke saare returns bhi delete ho jayenge aur stock theek ho jayega.\nYe wapis nahi ho sakta.`
    );
    if (!ok) return;
    try {
      await api.delete('/oil/issues/' + i.id);
      setMsg({ type: 'success', text: `${i.issueNo} delete ho gaya` });
      await refreshAll();
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
    }
  };

  const save = async (values) => {
    const r = await api.put('/oil/issues/' + editing.issue.id, values);
    setEditing(null);
    setMsg({ type: 'success', text: r.changed ? `${r.issue.issueNo} update ho gaya` : 'Koi badlav nahi hua' });
    await refreshAll();
  };

  const exportCsv = () =>
    downloadCsv(
      'oil-register.csv',
      ['Issue No', 'Date', 'Oil', 'Category', 'Quantity (L)', 'Returned (L)', 'Net Used (L)', 'Approved By', 'Issued For (Crane)', 'Issued To', 'Issued By', 'Note'],
      issues.map((i) => [i.issueNo, i.date, i.oil, i.category, i.quantity, i.returned, i.netUsed, i.approvedBy, i.issuedFor, i.issuedTo, i.issuedBy, i.note])
    );

  const issueFields = [
    { key: 'date', label: 'Date', type: 'date', required: true },
    { key: 'oilId', label: 'Oil', type: 'select', required: true, options: oils.map((o) => ({ value: String(o.id), label: o.name })) },
    { key: 'category', label: 'Category (grade / brand)', list: 'ed-cat' },
    { key: 'quantity', label: 'Quantity (litres)', type: 'number', step: '0.001', min: '0.001', required: true },
    { key: 'approvedBy', label: 'Approved By', list: 'ed-people', required: true },
    { key: 'issuedFor', label: 'Issued For (Crane)', list: 'ed-cranes' },
    { key: 'issuedTo', label: 'Issued To', list: 'ed-people', required: true },
    { key: 'issuedBy', label: 'Issued By', list: 'ed-people', required: true },
    { key: 'note', label: 'Note', full: true },
  ];

  return (
    <>
      <div className="oil-cards">
        {oils.map((o) => (
          <div key={o.id} className="card oil-card">
            <span>{o.name}</span>
            <strong>{fmtL(o.stock)} <small>L</small></strong>
            <em>Issued {fmtL(o.issued)} · Returned {fmtL(o.returned)}</em>
          </div>
        ))}
      </div>

      {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}

      <div className="toolbar">
        <DateFilter from={filters.from} to={filters.to} onChange={setDates} />
      </div>
      <div className="toolbar">
        <select value={filters.oilId} onChange={(e) => setF('oilId', e.target.value)}>
          <option value="">All oils</option>
          {oils.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <input placeholder="Search crane, name, category, issue no..." value={filters.search} onChange={(e) => setF('search', e.target.value)} />
        <button
          className={filters.pending ? 'pending-on' : pendingCount > 0 ? 'warn' : 'secondary'}
          onClick={togglePending}
          title="Jin issues mein crane abhi batana baaki hai (All dates mein)"
        >
          Remaining Crane Number ({pendingCount})
        </button>
        {!isDefault && (
          <button className="secondary" onClick={() => setFilters({ from: today(), to: today(), oilId: '', search: '', pending: '' })}>
            Reset (Today)
          </button>
        )}
        <button className="secondary" onClick={exportCsv}>Export CSV</button>
      </div>

      <p className="range-head">
        <strong>{describeRange(filters.from, filters.to)}</strong>
        {filters.pending ? ' · sirf Remaining Crane Number' : ''}
        {issues.length >= LIMIT ? ` · sirf taaza ${LIMIT} records dikhaye ja rahe hain, date filter lagayein` : ''}
      </p>

      <div className="panel">
        <table className="compact">
          <thead>
            <tr>
              <th>Issue No</th><th>Date</th><th>Oil</th><th>Category</th>
              <th className="num">Qty (L)</th><th className="num">Returned</th><th className="num">Net Used</th>
              <th>Approved By</th><th>Issued For</th><th>Issued To</th><th>Issued By</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {issues.length === 0 && (
              <tr>
                <td colSpan="12" className="muted">
                  {filters.from || filters.to ? 'Is date par koi record nahi. Doosri date ke liye upar date filter use karein.' : 'Koi record nahi mila.'}
                </td>
              </tr>
            )}
            {issues.map((i) => (
              <tr key={i.id} className={i.issuedFor ? '' : 'row-pending'}>
                <td>
                  {i.issueNo}
                  {i.updatedAt && <span className="tag" title={'Edit hua: ' + fmtDateTime(i.updatedAt)}>edited</span>}
                </td>
                <td>{fmtDate(i.date)}</td>
                <td>{i.oil}</td>
                <td>{i.category}</td>
                <td className="num">{fmtL(i.quantity)}</td>
                <td className="num">{i.returned > 0 ? <span className="badge in">{fmtL(i.returned)}</span> : '—'}</td>
                <td className="num">{fmtL(i.netUsed)}</td>
                <td>{i.approvedBy}</td>
                <td>
                  {i.issuedFor || (
                    <button className="btn-sm warn" onClick={() => setEditing({ issue: i, focusKey: 'issuedFor' })}>+ Enter Crane Number</button>
                  )}
                </td>
                <td>{i.issuedTo}</td>
                <td>{i.issuedBy}</td>
                <td className="actions">
                  <button className="btn-sm secondary" onClick={() => setEditing({ issue: i })}>Edit</button>
                  {i.returnable > 0 && <Link className="btn-sm btn-link secondary" to={'/oil/return?issue=' + i.id}>Return</Link>}
                  <button className="btn-sm danger" onClick={() => remove(i)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
          {issues.length > 0 && (
            <tfoot>
              <tr className="table-foot">
                <td colSpan="4">Total ({issues.length} records)</td>
                <td className="num">{fmtL(totals.quantity)}</td>
                <td className="num">{fmtL(totals.returned)}</td>
                <td className="num">{fmtL(totals.netUsed)}</td>
                <td colSpan="5" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="muted">
        Net Used = Issue kiya hua oil − wapis aaya hua oil. Peele rang ki rows mein crane abhi batana baaki hai: <b>+ Enter Crane Number</b> dabayein.
      </p>

      {editing && (
        <FormModal
          key={editing.issue.id}
          title={`Edit ${editing.issue.issueNo}`}
          fields={issueFields}
          focusKey={editing.focusKey}
          initial={{
            date: editing.issue.date,
            oilId: String(editing.issue.oilId),
            category: editing.issue.category,
            quantity: String(editing.issue.quantity),
            approvedBy: editing.issue.approvedBy,
            issuedFor: editing.issue.issuedFor,
            issuedTo: editing.issue.issuedTo,
            issuedBy: editing.issue.issuedBy,
            note: editing.issue.note,
          }}
          datalists={{ 'ed-cat': sugg.categories, 'ed-people': sugg.people, 'ed-cranes': sugg.cranes }}
          historyOf={{ type: 'issue', id: editing.issue.id }}
          note="Oil ya quantity badalne se stock ka hisaab badal jata hai. Agar stock minus hota ho, ya quantity wapis aaye oil se kam ho, to edit nahi hoga."
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
