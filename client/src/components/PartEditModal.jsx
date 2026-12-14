import { useState } from 'react';
import { api } from '../api';

// Edit ka popup: Parts list aur Part Details dono pages isi ko use karte hain
export default function PartEditModal({ part, categories, onClose, onSaved }) {
  const [form, setForm] = useState({
    partName: part.partName,
    partNumber: part.partNumber,
    category: part.category,
    usedFor: part.usedFor || '',
    location: part.location || '',
    supplier: part.supplier || '',
    description: part.description || '',
    note: part.note || '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { part: updated } = await api.put('/parts/' + part.partId, form);
      onSaved(updated);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h3>Edit {part.partId}</h3>
        {error && <div className="alert error">{error}</div>}
        <div className="form-grid">
          <label>Part Number *
            <input value={form.partNumber} onChange={(e) => set('partNumber', e.target.value)} required />
          </label>
          <label>Part Name *
            <input value={form.partName} onChange={(e) => set('partName', e.target.value)} required />
          </label>
          <label>Category *
            <input list="edit-cat-list" value={form.category} onChange={(e) => set('category', e.target.value)} required />
            <datalist id="edit-cat-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label>Used For
            <input value={form.usedFor} onChange={(e) => set('usedFor', e.target.value)} />
          </label>
          <label>Location (rack / bin)
            <input value={form.location} onChange={(e) => set('location', e.target.value)} />
          </label>
          <label>Supplier
            <input value={form.supplier} onChange={(e) => set('supplier', e.target.value)} />
          </label>
          <label className="full">Description
            <textarea rows="3" value={form.description} onChange={(e) => set('description', e.target.value)} />
          </label>
          <label className="full">Note
            <input value={form.note} onChange={(e) => set('note', e.target.value)} />
          </label>
        </div>
        <p className="muted">
          Current stock: <strong>{part.quantity}</strong>. Stock badalne ke liye Stock In / Stock Out use karein.
        </p>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}
