import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate, fmtDateTime, fmtL, today } from '../../api';
import DateFilter, { describeRange } from '../../components/DateFilter.jsx';
import FormModal from '../../components/FormModal.jsx';
import { Datalist, getMe, setMe, useOilMeta } from './oilShared.jsx';

export default function OilReceive() {
  const { oils, sugg, reload } = useOilMeta();
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState({ date: today(), oilId: '', quantity: '', receivedBy: getMe(), supplier: '', note: '' });
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);

  // History sirf chuni hui date ki dikhti hai (shuru mein Today ki)
  const [hist, setHist] = useState({ from: today(), to: today() });
  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (hist.from) p.set('from', hist.from);
    if (hist.to) p.set('to', hist.to);
    return api.get('/oil/stock-in?' + p.toString()).then(setHistory);
  }, [hist]);
  useEffect(() => { load().catch((e) => setMsg({ type: 'error', text: e.message })); }, [load]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const r = await api.post('/oil/stock-in', form);
      setMe(form.receivedBy.trim());
      setMsg({ type: 'success', text: `${r.oil}: stock ab ${fmtL(r.stock)} L hai` });
      setForm((f) => ({ ...f, oilId: '', quantity: '', supplier: '', note: '' }));
      setHist({ from: form.date, to: form.date }); // jo entry abhi daali wo history mein dikhe (history khud reload hoti hai)
      await reload();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (h) => {
    if (!window.confirm(`${fmtL(h.quantity)} L ${h.oil} (${fmtDate(h.date)}) ki ye entry delete karni hai?\nStock bhi us hisaab se kam ho jayega.`)) return;
    try {
      await api.delete('/oil/stock-in/' + h.id);
      setMsg({ type: 'success', text: 'Entry delete ho gayi' });
      await Promise.all([load(), reload()]);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <>
      {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}
      <form className="panel form-grid" onSubmit={submit} autoComplete="off">
        <label>Date *
          <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} required />
        </label>
        <label>Oil *
          <select value={form.oilId} onChange={(e) => set('oilId', e.target.value)} required>
            <option value="">-- Oil chunein --</option>
            {oils.map((o) => <option key={o.id} value={o.id}>{o.name} (stock: {fmtL(o.stock)} L)</option>)}
          </select>
        </label>
        <label>Quantity (litres) *
          <input type="number" min="0.001" step="0.001" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} required />
        </label>
        <label>Received By *
          <input list="rcv-people" value={form.receivedBy} onChange={(e) => set('receivedBy', e.target.value)} required />
          <Datalist id="rcv-people" items={sugg.people} />
        </label>
        <label>Supplier
          <input list="rcv-sup" value={form.supplier} onChange={(e) => set('supplier', e.target.value)} />
          <Datalist id="rcv-sup" items={sugg.suppliers} />
        </label>
        <label>Note
          <input value={form.note} onChange={(e) => set('note', e.target.value)} />
        </label>
        <div className="full">
          <p className="muted">Pehli baar shuru kar rahe hain to pehle apna maujooda oil stock yahan se add karein, warna Issue Oil mein "stock kam hai" ka error aayega.</p>
          <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Add Stock'}</button>
        </div>
      </form>

      <h3>Receive History</h3>
      <div className="toolbar"><DateFilter from={hist.from} to={hist.to} onChange={setHist} /></div>
      <p className="range-head"><strong>{describeRange(hist.from, hist.to)}</strong>{history.length >= 1000 ? ' · sirf taaza 1000 dikhaye ja rahe hain, date filter lagayein' : ''}</p>
      <div className="panel">
        <table>
          <thead><tr><th>Date</th><th>Oil</th><th className="num">Qty (L)</th><th>Received By</th><th>Supplier</th><th>Note</th><th /></tr></thead>
          <tbody>
            {history.length === 0 && <tr><td colSpan="7" className="muted">Is date par koi entry nahi. Doosri date ke liye upar date filter use karein.</td></tr>}
            {history.map((h) => (
              <tr key={h.id}>
                <td>{fmtDate(h.date)}{h.updatedAt && <span className="tag" title={'Edit hua: ' + fmtDateTime(h.updatedAt)}>edited</span>}</td><td>{h.oil}</td><td className="num">+{fmtL(h.quantity)}</td>
                <td>{h.receivedBy}</td><td>{h.supplier}</td><td>{h.note}</td>
                <td className="actions">
                  <button className="btn-sm secondary" onClick={() => setEditing(h)}>Edit</button>
                  <button className="btn-sm danger" onClick={() => remove(h)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <FormModal
          key={editing.id}
          title={`Edit stock entry (${fmtDate(editing.date)})`}
          fields={[
            { key: 'date', label: 'Date', type: 'date', required: true },
            { key: 'oilId', label: 'Oil', type: 'select', required: true, options: oils.map((o) => ({ value: String(o.id), label: o.name })) },
            { key: 'quantity', label: 'Quantity (litres)', type: 'number', step: '0.001', min: '0.001', required: true },
            { key: 'receivedBy', label: 'Received By', list: 'ed-people', required: true },
            { key: 'supplier', label: 'Supplier', list: 'ed-sup' },
            { key: 'note', label: 'Note' },
          ]}
          initial={{ date: editing.date, oilId: String(editing.oilId), quantity: String(editing.quantity), receivedBy: editing.receivedBy, supplier: editing.supplier, note: editing.note }}
          datalists={{ 'ed-people': sugg.people, 'ed-sup': sugg.suppliers }}
          historyOf={{ type: 'stockin', id: editing.id }}
          note="Quantity ya oil badalne se stock ka hisaab badal jata hai. Agar stock minus hota ho to edit nahi hoga."
          onSave={async (values) => {
            const r = await api.put('/oil/stock-in/' + editing.id, values);
            setEditing(null);
            setMsg({ type: 'success', text: r.changed ? 'Entry update ho gayi' : 'Koi badlav nahi hua' });
            await Promise.all([load(), reload()]);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
