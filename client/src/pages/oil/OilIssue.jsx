import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtL, today } from '../../api';
import { Datalist, getMe, setMe, useOilMeta } from './oilShared.jsx';

const blank = () => ({
  date: today(), oilId: '', category: '', quantity: '',
  approvedBy: '', issuedFor: '', issuedTo: '', issuedBy: getMe(), note: '',
});

export default function OilIssue() {
  const { oils, sugg, reload } = useOilMeta();
  const [form, setForm] = useState(blank);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const oil = oils.find((o) => String(o.id) === String(form.oilId));
  const tooMuch = oil && Number(form.quantity) > oil.stock;

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const r = await api.post('/oil/issues', form);
      setMe(form.issuedBy.trim());
      setMsg({
        type: 'success',
        date: r.issue.date,
        text: `${r.issue.issueNo}: ${fmtL(r.issue.quantity)} L ${r.issue.oil} – ${r.issue.issuedTo} ko${r.issue.issuedFor ? `, ${r.issue.issuedFor} ke liye` : ''}. ${r.issue.oil} ka stock ab ${fmtL(r.stockAfter)} L hai.${r.issue.issuedFor ? '' : ' Crane abhi baaki hai, baad mein Register se daal dein.'}`,
      });
      // date aur "issued by" wahi rehte hain, baaki khali (approved by jaan-boojh kar khali, taake har baar sochkar bharein)
      setForm((f) => ({ ...blank(), date: f.date, issuedBy: f.issuedBy }));
      reload();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {msg && <div className={'alert ' + msg.type}>{msg.text} {msg.type === 'success' && <Link to={'/oil?date=' + msg.date}>Register dekhein</Link>}</div>}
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
        <label>Category (grade / brand)
          <input list="oil-cat" placeholder="jaise 15W-40, ISO 68" value={form.category} onChange={(e) => set('category', e.target.value)} />
          <Datalist id="oil-cat" items={sugg.categories} />
        </label>
        <label>Quantity (litres) *
          <input type="number" min="0.001" step="0.001" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} required />
          {oil && <span className={'hint' + (tooMuch ? ' warn' : '')}>{tooMuch ? `Stock kam hai, sirf ${fmtL(oil.stock)} L available` : `Available: ${fmtL(oil.stock)} L`}</span>}
        </label>
        <label>Approved By *
          <input list="oil-people" value={form.approvedBy} onChange={(e) => set('approvedBy', e.target.value)} required />
        </label>
        <label>Issued For (Crane)
          <input list="oil-cranes" placeholder="jaise Crane 3" value={form.issuedFor} onChange={(e) => set('issuedFor', e.target.value)} />
          <Datalist id="oil-cranes" items={sugg.cranes} />
          <span className="hint">Abhi pata na ho to khali chhod dein, baad mein Register se update kar sakte hain</span>
        </label>
        <label>Issued To *
          <input list="oil-people" value={form.issuedTo} onChange={(e) => set('issuedTo', e.target.value)} required />
        </label>
        <label>Issued By *
          <input list="oil-people" value={form.issuedBy} onChange={(e) => set('issuedBy', e.target.value)} required />
          <Datalist id="oil-people" items={sugg.people} />
        </label>
        <label className="full">Note
          <input value={form.note} onChange={(e) => set('note', e.target.value)} />
        </label>
        <div className="full"><button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Issue Oil'}</button></div>
      </form>
    </>
  );
}
