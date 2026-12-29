import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, fmtCreated, fmtDate, imageUrl, resizeImage, uploadImage } from '../api';
import PartEditModal from '../components/PartEditModal.jsx';
import { useImageViewer } from '../context/ImageViewerContext.jsx';

const LOW = 5;
const MAX_IMAGES = 10;

export default function PartDetails() {
  const { partId } = useParams();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const cameraRef = useRef(null);
  const { openImage } = useImageViewer();

  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState(null);
  const [activeImg, setActiveImg] = useState(null);
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.get('/parts/' + partId);
      setData(d);
      setError('');
      // jo photo khuli hai wo rahe, warna pehli photo
      setActiveImg((cur) => (d.images.some((i) => i.id === cur) ? cur : d.images[0]?.id ?? null));
    } catch (e) {
      setError(e.message);
    }
  }, [partId]);

  useEffect(() => {
    load();
    api.get('/parts/categories').then(setCategories).catch(() => { });
  }, [load]);

  const onFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setUploading(true);
    setMsg(null);
    let ok = 0;
    let lastErr = '';
    for (const f of files) {
      try {
        const blob = await resizeImage(f);
        await uploadImage(partId, blob);
        ok++;
      } catch (err) {
        lastErr = `${f.name}: ${err.message}`;
      }
    }
    setUploading(false);
    setMsg(
      lastErr
        ? { type: 'error', text: lastErr + (ok ? ` (${ok} photo upload ho gayi)` : '') }
        : { type: 'success', text: `${ok} photo upload ho gayi` }
    );
    await load();
  };

  const removeImage = async (id) => {
    if (!window.confirm('Ye photo delete karni hai?')) return;
    try {
      await api.delete('/images/' + id);
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  const removePart = async () => {
    const { part } = data;
    const ok = window.confirm(
      `${part.partId} – ${part.partName} delete karna hai?\n\n` +
      `Is part ki photos aur poori Stock In / Stock Out history bhi delete ho jayegi.\nYe wapis nahi ho sakta.`
    );
    if (!ok) return;
    try {
      await api.delete('/parts/' + part.partId);
      navigate('/parts');
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  if (error) {
    return (
      <>
        <div className="alert error">{error}</div>
        <Link to="/parts">← Parts list par wapis</Link>
      </>
    );
  }
  if (!data) return <p>Loading...</p>;

  const { part, images, stockIn, stockOut, totals } = data;
  const rows = [
    ['Part ID', part.partId],
    ['Part Number', part.partNumber],
    ['Category', part.category],
    ['Used For', part.usedFor],
    ['Location', part.location],
    ['Supplier', part.supplier],
    ['Added On', fmtCreated(part.createdAt)],
  ];

  return (
    <>
      <p><Link to="/parts">← Parts Stock</Link></p>
      <div className="page-head">
        <h2>{part.partName}</h2>
        <div className="actions">
          <button className="secondary" onClick={() => setEditing(true)}>Edit</button>
          <button className="danger" onClick={removePart}>Delete</button>
        </div>
      </div>
      {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}

      <div className="details-grid">
        <div className="panel gallery">
          {activeImg ? (
            <img
              className="main-img"
              src={imageUrl(activeImg)}
              alt={part.partName}
              title="Click to view image"
              style={{ cursor: 'zoom-in' }}
              onClick={() => {
                const allImages = images.map((img) => ({
                  src: imageUrl(img.id),
                  alt: part.partName,
                }));

                const selectedIndex = images.findIndex(
                  (img) => img.id === activeImg
                );

                openImage(allImages, selectedIndex >= 0 ? selectedIndex : 0);
              }}
            />
          ) : (
            <div className="no-img">Photo nahi hai</div>
          )}

          {images.length > 0 && (
            <div className="thumbs">
              {images.map((i) => (
                <div key={i.id} className={'thumb' + (i.id === activeImg ? ' active' : '')}>
                  <img
                    src={imageUrl(i.id)}
                    alt={part.partName}
                    style={{ cursor: 'zoom-in' }}
                    onClick={() => {
                      setActiveImg(i.id);

                      const allImages = images.map((img) => ({
                        src: imageUrl(img.id),
                        alt: part.partName,
                      }));

                      const selectedIndex = images.findIndex(
                        (img) => img.id === i.id
                      );

                      openImage(allImages, selectedIndex >= 0 ? selectedIndex : 0);
                    }}
                  />
                  <button type="button" className="thumb-del" title="Photo delete karein" onClick={() => removeImage(i.id)}>×</button>
                </div>
              ))}
            </div>
          )}

          {/* Direct Camera Capture */}
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={onFiles}
          />

          {/* Gallery Upload */}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={onFiles}
          />

          <div className="image-upload-actions">
            <button
              type="button"
              disabled={uploading || images.length >= MAX_IMAGES}
              onClick={() => cameraRef.current?.click()}
            >
              {uploading ? 'Uploading...' : '📷 Take Photo'}
            </button>

            <button
              type="button"
              className="secondary"
              disabled={uploading || images.length >= MAX_IMAGES}
              onClick={() => fileRef.current?.click()}
            >
              🖼 Choose from Gallery
            </button>
          </div>
          <p className="muted">First photo will be displayed in the Parts List. Max {MAX_IMAGES} Images.</p>
        </div>

        <div>
          <div className="cards three">
            <div className="card">
              <span>Current Stock</span>
              <strong><span className={'badge ' + (part.quantity <= LOW ? 'low' : 'ok')}>{part.quantity}</span></strong>
            </div>
            <div className="card"><span>Total Stock In</span><strong>{totals.totalIn}</strong></div>
            <div className="card"><span>Total Stock Out</span><strong>{totals.totalOut}</strong></div>
          </div>

          <div className="panel">
            <dl className="detail-list">
              {rows.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>
              ))}
            </dl>
            <h4>Description</h4>
            <p className="pre">{part.description || '—'}</p>
            <h4>Note</h4>
            <p className="pre">{part.note || '—'}</p>
          </div>
        </div>
      </div>

      <h3>Stock In History</h3>
      <div className="panel">
        <table>
          <thead><tr><th>Date</th><th>Qty</th><th>Used For</th><th>Note</th></tr></thead>
          <tbody>
            {stockIn.length === 0 && <tr><td colSpan="4" className="muted">No entries yet.</td></tr>}
            {stockIn.map((r) => (
              <tr key={r._id}><td>{fmtDate(r.date)}</td><td>+{r.quantity}</td><td>{r.usedFor}</td><td>{r.note}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Stock Out History</h3>
      <div className="panel">
        <table>
          <thead><tr><th>Date</th><th>Qty</th><th>Issued To</th><th>Issued For</th></tr></thead>
          <tbody>
            {stockOut.length === 0 && <tr><td colSpan="4" className="muted">No entries yet.</td></tr>}
            {stockOut.map((r) => (
              <tr key={r._id}><td>{fmtDate(r.date)}</td><td>-{r.quantity}</td><td>{r.issuedTo}</td><td>{r.issuedFor}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <PartEditModal
          part={part}
          categories={categories}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            setMsg({ type: 'success', text: 'Details update ho gayin' });
            await load();
            api.get('/parts/categories').then(setCategories).catch(() => { });
          }}
        />
      )}
    </>
  );
}
