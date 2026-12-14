import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate, today } from '../api';

const empty = { partId: '', quantity: '1', date: today(), issuedTo: '', issuedFor: '' };

export default function StockOut() {
  const [form, setForm] = useState(empty);
  const [parts, setParts] = useState([]);
  const [history, setHistory] = useState([]);
  const [msg, setMsg] = useState(null);

  const load = async () => {
    setParts(await api.get('/parts'));
    setHistory(await api.get('/stock-out'));
  };
  useEffect(() => { load().catch((e) => setMsg({ type: 'error', text: e.message })); }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const selected = parts.find((p) => p.partId === form.partId);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      const { part } = await api.post('/stock-out', form);
      setMsg({ type: 'success', text: `${part.partId} – ${part.partName}: ab ${part.quantity} bacha hai` });
      setForm({ ...empty, date: today() });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <>
      <h2>Stock Out</h2>
      {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}
      <form className="panel form-grid" onSubmit={submit}>
        <label className="full">Select Part *
          <select value={form.partId} onChange={(e) => set('partId', e.target.value)} required>
            <option value="">-- Part chunein --</option>
            {parts.map((p) => (
              <option key={p._id} value={p.partId} disabled={p.quantity === 0}>
                {p.partId} – {p.partName} ({p.partNumber}) – stock: {p.quantity}
              </option>
            ))}
          </select>
        </label>
        <label>Part Name<input value={selected?.partName || ''} readOnly /></label>
        <label>Part Number<input value={selected?.partNumber || ''} readOnly /></label>
        <label>Category<input value={selected?.category || ''} readOnly /></label>
        <label>Quantity *
          <input type="number" min="1" max={selected?.quantity || undefined} value={form.quantity} onChange={(e) => set('quantity', e.target.value)} required />
        </label>
        <label>Date *
          <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} required />
        </label>
        <label>Issued To *
          <input value={form.issuedTo} onChange={(e) => set('issuedTo', e.target.value)} required />
        </label>
        <label>Issued For
          <input value={form.issuedFor} onChange={(e) => set('issuedFor', e.target.value)} />
        </label>
        <div className="full"><button type="submit">Issue Part</button></div>
      </form>

      <h3>Stock Out History</h3>
      <div className="panel">
        <table>
          <thead><tr><th>Date</th><th>Part ID</th><th>Name</th><th>Part No.</th><th>Category</th><th>Qty</th><th>Issued To</th><th>Issued For</th></tr></thead>
          <tbody>
            {history.length === 0 && <tr><td colSpan="8" className="muted">Abhi koi entry nahi.</td></tr>}
            {history.map((r) => (
              <tr key={r._id}>
                <td>{fmtDate(r.date)}</td><td><Link to={'/parts/' + r.partId}>{r.partId}</Link></td><td>{r.partName}</td><td>{r.partNumber}</td>
                <td>{r.category}</td><td>-{r.quantity}</td><td>{r.issuedTo}</td><td>{r.issuedFor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
