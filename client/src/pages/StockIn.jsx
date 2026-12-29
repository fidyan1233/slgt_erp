import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate, today } from '../api';

const empty = { partName: '', partNumber: '', category: '', quantity: '', usedFor: '', note: '', date: today() };

export default function StockIn() {
  const [form, setForm] = useState(empty);
  const [parts, setParts] = useState([]);
  const [history, setHistory] = useState([]);
  const [msg, setMsg] = useState(null);

  const load = async () => {
    setParts(await api.get('/parts'));
    setHistory(await api.get('/stock-in'));
  };
  useEffect(() => { load().catch((e) => setMsg({ type: 'error', text: e.message })); }, []);

  const categories = [...new Set(parts.map((p) => p.category))];
  const existing = parts.find((p) => p.partNumber === form.partNumber.trim().toUpperCase());

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // Agar part number pehle se hai to baqi fields khud bhar jati hain
  const onPartNumber = (v) => {
    const found = parts.find((p) => p.partNumber === v.trim().toUpperCase());
    setForm((f) => ({
      ...f,
      partNumber: v,
      ...(found ? { partName: found.partName, category: found.category, usedFor: found.usedFor || '' } : {}),
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      const { part } = await api.post('/stock-in', form);
      setMsg({ type: 'success', text: `${part.partId} – ${part.partName}: stock ab ${part.quantity} hai` });
      setForm({ ...empty, date: today() });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <>
      <h2>Stock In</h2>
      {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}
      <form className="panel form-grid" onSubmit={submit}>
        <label>Part Number *
          <input list="pn-list" value={form.partNumber} onChange={(e) => onPartNumber(e.target.value)} required />
          <datalist id="pn-list">{parts.map((p) => <option key={p._id} value={p.partNumber}>{p.partName}</option>)}</datalist>
        </label>
        <label>Part Name *
          <input value={form.partName} onChange={(e) => set('partName', e.target.value)} required />
        </label>
        <label>Category *
          <input list="cat-list" value={form.category} onChange={(e) => set('category', e.target.value)} required />
          <datalist id="cat-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label>Quantity *
          <input type="number" min="1" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} required />
        </label>
        <label>Date
          <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
        </label>
        <label>Used For
          <input value={form.usedFor} onChange={(e) => set('usedFor', e.target.value)} />
        </label>
        <label className="full">Note
          <input value={form.note} onChange={(e) => set('note', e.target.value)} />
        </label>
        <div className="full">
          <p className="muted">
            {existing
              ? `This part already exists (${existing.partId}). Stock will be added to the existing part.`
              : 'This will be a new part, and a Part ID will be generated automatically (PART-000X).'}
          </p>
          <button type="submit">Add Stock</button>
        </div>
      </form>

      <h3>Stock In History</h3>
      <div className="panel">
        <table>
          <thead><tr><th>Date</th><th>Part ID</th><th>Name</th><th>Part No.</th><th>Category</th><th>Qty</th><th>Used For</th><th>Note</th></tr></thead>
          <tbody>
            {history.length === 0 && <tr><td colSpan="8" className="muted">No entries yet.</td></tr>}
            {history.map((r) => (
              <tr key={r._id}>
                <td>{fmtDate(r.date)}</td><td><Link to={'/parts/' + r.partId}>{r.partId}</Link></td><td>{r.partName}</td><td>{r.partNumber}</td>
                <td>{r.category}</td><td>+{r.quantity}</td><td>{r.usedFor}</td><td>{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
