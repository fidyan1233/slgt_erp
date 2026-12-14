import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, fmtDate, fmtDateTime, fmtL, today } from '../../api';
import DateFilter, { describeRange } from '../../components/DateFilter.jsx';
import FormModal from '../../components/FormModal.jsx';
import { Datalist, getMe, setMe, useOilMeta } from './oilShared.jsx';

export default function OilReturn() {
  const [params, setParams] = useSearchParams();
  const { sugg, reload: reloadMeta } = useOilMeta();
  const [openIssues, setOpenIssues] = useState([]);
  const [returns, setReturns] = useState([]);
  const [form, setForm] = useState({ issueId: params.get('issue') || '', quantity: '', date: today(), receivedBy: getMe(), note: '' });
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null); // return ki entry ya null

  // History sirf chuni hui date ki dikhti hai (shuru mein Today ki), taake data zyada hone par page bhari na ho
  const [hist, setHist] = useState({ from: today(), to: today() });

  const loadOpen = useCallback(() => api.get('/oil/issues?open=1').then(setOpenIssues), []);
  const loadHistory = useCallback(() => {
    const p = new URLSearchParams();
    if (hist.from) p.set('from', hist.from);
    if (hist.to) p.set('to', hist.to);
    return api.get('/oil/returns?' + p.toString()).then(setReturns);
  }, [hist]);
  const load = () => Promise.all([loadOpen(), loadHistory()]);

  useEffect(() => { loadOpen().catch((e) => setMsg({ type: 'error', text: e.message })); }, [loadOpen]);
  useEffect(() => { loadHistory().catch((e) => setMsg({ type: 'error', text: e.message })); }, [loadHistory]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const issue = openIssues.find((i) => String(i.id) === String(form.issueId));

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const r = await api.post('/oil/returns', form);
      setMe(form.receivedBy.trim());
      setMsg({
        type: 'success',
        text: `${fmtL(form.quantity)} L ${r.issue.oil} wapis ho gaya (${r.issue.issueNo}). Ab is issue ka net used ${fmtL(r.issue.netUsed)} L hai.`,
      });
      setForm((f) => ({ ...f, issueId: '', quantity: '', note: '' }));
      setParams({});
      setHist({ from: form.date, to: form.date }); // jo return abhi daala wo history mein dikhe (history khud reload hoti hai)
      await Promise.all([loadOpen(), reloadMeta()]);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`${r.returnNo} (${fmtL(r.quantity)} L ${r.oil}) delete karna hai?\nStock bhi us hisaab se kam ho jayega.`)) return;
    try {
      await api.delete('/oil/returns/' + r.id);
      setMsg({ type: 'success', text: `${r.returnNo} delete ho gaya` });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <>
      {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}
      <form className="panel form-grid" onSubmit={submit} autoComplete="off">
        <label className="full">Kis issue ka oil wapis aaya? *
          <select value={form.issueId} onChange={(e) => set('issueId', e.target.value)} required>
            <option value="">-- Issue chunein --</option>
            {openIssues.map((i) => (
              <option key={i.id} value={i.id}>
                {i.issueNo} · {fmtDate(i.date)} · {i.oil} {fmtL(i.quantity)} L · {i.issuedTo} → {i.issuedFor || 'Remaining Crane Number'} · wapis ho sakta: {fmtL(i.returnable)} L
              </option>
            ))}
          </select>
        </label>

        {issue && (
          <div className="full issue-box">
            <div><span>Oil</span><strong>{issue.oil}{issue.category ? ` (${issue.category})` : ''}</strong></div>
            <div><span>Issued To</span><strong>{issue.issuedTo}</strong></div>
            <div><span>Crane</span><strong>{issue.issuedFor || 'baaki'}</strong></div>
            <div><span>Issue hua</span><strong>{fmtL(issue.quantity)} L</strong></div>
            <div><span>Pehle wapis</span><strong>{fmtL(issue.returned)} L</strong></div>
            <div><span>Ab wapis ho sakta</span><strong>{fmtL(issue.returnable)} L</strong></div>
          </div>
        )}

        <label>Quantity wapis aaya (litres) *
          <input type="number" min="0.001" step="0.001" max={issue ? issue.returnable : undefined} value={form.quantity} onChange={(e) => set('quantity', e.target.value)} required />
          {issue && (
            <button type="button" className="btn-sm secondary fill-btn" onClick={() => set('quantity', String(issue.returnable))}>
              Poora {fmtL(issue.returnable)} L
            </button>
          )}
        </label>
        <label>Return Date *
          <input type="date" min={issue ? issue.date : undefined} value={form.date} onChange={(e) => set('date', e.target.value)} required />
        </label>
        <label>Received By (kis ne wapis liya) *
          <input list="ret-people" value={form.receivedBy} onChange={(e) => set('receivedBy', e.target.value)} required />
          <Datalist id="ret-people" items={sugg.people} />
        </label>
        <label>Note
          <input value={form.note} onChange={(e) => set('note', e.target.value)} />
        </label>
        <div className="full"><button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Return Oil'}</button></div>
      </form>

      <h3>Return History</h3>
      <div className="toolbar"><DateFilter from={hist.from} to={hist.to} onChange={setHist} /></div>
      <p className="range-head"><strong>{describeRange(hist.from, hist.to)}</strong>{returns.length >= 1000 ? ' · sirf taaza 1000 dikhaye ja rahe hain, date filter lagayein' : ''}</p>
      <div className="panel">
        <table>
          <thead><tr><th>Return No</th><th>Date</th><th>Issue</th><th>Oil</th><th>Category</th><th className="num">Qty (L)</th><th>Crane</th><th>Issued To</th><th>Received By</th><th>Note</th><th /></tr></thead>
          <tbody>
            {returns.length === 0 && <tr><td colSpan="11" className="muted">Is date par koi return nahi. Doosri date ke liye upar date filter use karein.</td></tr>}
            {returns.map((r) => (
              <tr key={r.id}>
                <td>{r.returnNo}{r.updatedAt && <span className="tag" title={'Edit hua: ' + fmtDateTime(r.updatedAt)}>edited</span>}</td><td>{fmtDate(r.date)}</td><td>{r.issueNo}</td><td>{r.oil}</td><td>{r.category}</td>
                <td className="num">+{fmtL(r.quantity)}</td><td>{r.issuedFor || '—'}</td><td>{r.issuedTo}</td><td>{r.receivedBy}</td><td>{r.note}</td>
                <td className="actions">
                  <button className="btn-sm secondary" onClick={() => setEditing(r)}>Edit</button>
                  <button className="btn-sm danger" onClick={() => remove(r)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <FormModal
          key={editing.id}
          title={`Edit ${editing.returnNo} (${editing.issueNo})`}
          fields={[
            { key: 'date', label: 'Return Date', type: 'date', required: true, min: editing.issueDate },
            { key: 'quantity', label: 'Quantity (litres)', type: 'number', step: '0.001', min: '0.001', required: true },
            { key: 'receivedBy', label: 'Received By', list: 'ed-people', required: true },
            { key: 'note', label: 'Note' },
          ]}
          initial={{ date: editing.date, quantity: String(editing.quantity), receivedBy: editing.receivedBy, note: editing.note }}
          datalists={{ 'ed-people': sugg.people }}
          historyOf={{ type: 'return', id: editing.id }}
          onSave={async (values) => {
            const r = await api.put('/oil/returns/' + editing.id, values);
            setEditing(null);
            setMsg({ type: 'success', text: r.changed ? `${editing.returnNo} update ho gaya` : 'Koi badlav nahi hua' });
            await Promise.all([load(), reloadMeta()]);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
