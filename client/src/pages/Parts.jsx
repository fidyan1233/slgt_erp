import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, imageUrl } from '../api';
import PartEditModal from '../components/PartEditModal.jsx';

import { useImageViewer } from '../context/ImageViewerContext.jsx';

const LOW = 5;

export default function Parts() {
  const [parts, setParts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [msg, setMsg] = useState(null);
  const [editing, setEditing] = useState(null); // part object ya null
  const { openImage } = useImageViewer();

  const loadCategories = () => api.get('/parts/categories').then(setCategories).catch(() => { });

  const loadParts = () => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category) params.set('category', category);
    return api.get('/parts?' + params.toString()).then(setParts).catch((e) => setMsg({ type: 'error', text: e.message }));
  };

  useEffect(() => { loadCategories(); }, []);
  useEffect(() => { loadParts(); }, [search, category]);

  const onSaved = async (part) => {
    setEditing(null);
    setMsg({ type: 'success', text: `${part.partId} – ${part.partName} update ho gaya` });
    await Promise.all([loadParts(), loadCategories()]);
  };

  const remove = async (p) => {
    const ok = window.confirm(
      `${p.partId} – ${p.partName} delete karna hai?\n\n` +
      `Is part ki photos aur poori Stock In / Stock Out history bhi delete ho jayegi.\nYe wapis nahi ho sakta.`
    );
    if (!ok) return;
    try {
      const r = await api.delete('/parts/' + p.partId);
      setMsg({
        type: 'success',
        text: `${p.partId} delete ho gaya (Stock In: ${r.stockInDeleted}, Stock Out: ${r.stockOutDeleted} entries, Photos: ${r.imagesDeleted})`,
      });
      await Promise.all([loadParts(), loadCategories()]);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  const exportCsv = () => {
    const header = ['Part ID', 'Part Name', 'Part Number', 'Category', 'Quantity', 'Location', 'Supplier', 'Used For', 'Description', 'Note'];
    const rows = parts.map((p) => [p.partId, p.partName, p.partNumber, p.category, p.quantity, p.location, p.supplier, p.usedFor, p.description, p.note]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'parts-stock.csv';
    a.click();
  };

  return (
    <>
      <h2>Parts Stock</h2>
      {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}
      <div className="toolbar">
        <input placeholder="Search id, name, number, category, location, supplier..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button className="secondary" onClick={exportCsv}>Export CSV</button>
      </div>
      <div className="panel">
        <table>
          <thead>
            <tr><th>Photo</th><th>Part ID</th><th>Part Name</th><th>Part Number</th><th>Category</th><th>Qty</th><th>Location</th><th>Used For</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {parts.length === 0 && <tr><td colSpan="9" className="muted">Koi part nahi mila.</td></tr>}
            {parts.map((p) => (
              <tr key={p._id}>
                <td>
                  {p.coverImageId ? (
                    <img
                      className="thumb-sm"
                      src={imageUrl(p.coverImageId)}
                      alt={p.partName}
                      loading="lazy"
                      title="Click to view image"
                      style={{ cursor: 'zoom-in' }}
                      onClick={() =>
                        openImage({
                          src: imageUrl(p.coverImageId),
                          alt: p.partName,
                        })
                      }
                    />
                  ) : (
                    <div className="thumb-sm empty" />
                  )}
                </td>
                <td><Link to={'/parts/' + p.partId}>{p.partId}</Link></td>
                <td><Link to={'/parts/' + p.partId}>{p.partName}</Link></td>
                <td>{p.partNumber}</td><td>{p.category}</td>
                <td><span className={'badge ' + (p.quantity <= LOW ? 'low' : 'ok')}>{p.quantity}</span></td>
                <td>{p.location}</td><td>{p.usedFor}</td>
                <td className="actions">
                  <Link className="btn-sm btn-link secondary" to={'/parts/' + p.partId}>Details</Link>
                  <button className="btn-sm secondary" onClick={() => setEditing(p)}>Edit</button>
                  <button className="btn-sm danger" onClick={() => remove(p)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <PartEditModal part={editing} categories={categories} onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </>
  );
}
