import { useEffect, useState } from 'react';
import { api, fmtDateTime } from '../api';
import { Datalist } from '../pages/oil/oilShared.jsx';

const show = (v) => (v === '' || v == null ? '(khali)' : String(v));

// Edit ka popup jo kisi bhi form ke liye chalta hai.
// fields: [{ key, label, type, required, list, options, step, min, full }]
// historyOf: { type: 'issue' | 'return' | 'stockin', id } -> pehle ke badlav neeche dikhte hain
export default function FormModal({ title, fields, initial, onSave, onClose, focusKey, historyOf, datalists = {}, note, submitLabel = 'Save' }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!historyOf) return;
    api.get(`/oil/log?type=${historyOf.type}&id=${historyOf.id}`).then(setHistory).catch(() => {});
  }, [historyOf?.type, historyOf?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave(form); // kamyab ho to parent popup band kar deta hai
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit} autoComplete="off">
        <h3>{title}</h3>
        {error && <div className="alert error">{error}</div>}
        <div className="form-grid">
          {fields.map((f) => (
            <label key={f.key} className={f.full ? 'full' : ''}>
              {f.label}{f.required ? ' *' : ''}
              {f.type === 'select' ? (
                <select value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} required={f.required}>
                  {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : (
                <input
                  type={f.type || 'text'}
                  list={f.list}
                  step={f.step}
                  min={f.min}
                  value={form[f.key]}
                  onChange={(e) => set(f.key, e.target.value)}
                  required={f.required}
                  autoFocus={f.key === focusKey}
                />
              )}
            </label>
          ))}
        </div>
        {Object.entries(datalists).map(([id, items]) => <Datalist key={id} id={id} items={items} />)}
        {note && <p className="muted">{note}</p>}

        {history.length > 0 && (
          <div className="edit-history">
            <h4>Pehle ke badlav</h4>
            <ul>
              {history.map((h) => (
                <li key={h.id}>
                  <span className="muted">{fmtDateTime(h.changedAt)}</span>{' '}
                  {Object.entries(h.changes).map(([k, [a, b]]) => (
                    <span key={k} className="chg"><b>{k}:</b> {show(a)} → {show(b)}</span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={saving}>{saving ? 'Saving...' : submitLabel}</button>
        </div>
      </form>
    </div>
  );
}
