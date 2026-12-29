
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase';

const today = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const emptyItem = () => ({
  id: null,
  itemName: '',
  partNumber: '',
  quantity: '1',
  description: '',
  images: [],
  existingImages: [],
  removedImageIds: [],
});

const emptyBox = () => ({
  id: null,
  trackingLabel: '',
  labelImage: null,
  existingLabelImages: [],
  removedLabelImageIds: [],
  items: [emptyItem()],
});

const emptyForm = () => ({
  receivedDate: today(),
  sender: '',
  courier: '',
  trackingNumber: '',
  receivedBy: '',
  remarks: '',
  boxes: [emptyBox()],
  documents: [],
  existingDocuments: [],
  removedDocumentIds: [],
});

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export default function ParcelRegister() {
  const { isAdmin } = useAuth();

  const [parcels, setParcels] = useState([]);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm());

  const loadParcels = async () => {
    try {
      setLoading(true);

      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());

      const result = await api.get('/parcels?' + params.toString());
      setParcels(Array.isArray(result) ? result : []);
      setMsg(null);
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadParcels, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const updateForm = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateBox = (boxIndex, field, value) => {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((box, i) =>
        i === boxIndex ? { ...box, [field]: value } : box
      ),
    }));
  };

  const addBox = () => {
    setForm((prev) => ({
      ...prev,
      boxes: [...prev.boxes, emptyBox()],
    }));
  };

  const removeBox = (boxIndex) => {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.filter((_, i) => i !== boxIndex),
    }));
  };

  const updateItem = (boxIndex, itemIndex, field, value) => {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((box, bi) => {
        if (bi !== boxIndex) return box;

        return {
          ...box,
          items: box.items.map((item, ii) =>
            ii === itemIndex ? { ...item, [field]: value } : item
          ),
        };
      }),
    }));
  };

  const addItem = (boxIndex) => {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((box, i) =>
        i === boxIndex
          ? { ...box, items: [...box.items, emptyItem()] }
          : box
      ),
    }));
  };

  const removeItem = (boxIndex, itemIndex) => {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((box, bi) =>
        bi === boxIndex
          ? {
              ...box,
              items: box.items.filter((_, ii) => ii !== itemIndex),
            }
          : box
      ),
    }));
  };

  const removeExistingBoxImage = (boxIndex, imageId) => {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((box, i) =>
        i === boxIndex
          ? {
              ...box,
              existingLabelImages: box.existingLabelImages.filter(
                (id) => id !== imageId
              ),
              removedLabelImageIds: [
                ...box.removedLabelImageIds,
                imageId,
              ],
            }
          : box
      ),
    }));
  };

  const removeExistingItemImage = (boxIndex, itemIndex, imageId) => {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((box, bi) =>
        bi !== boxIndex
          ? box
          : {
              ...box,
              items: box.items.map((item, ii) =>
                ii !== itemIndex
                  ? item
                  : {
                      ...item,
                      existingImages: item.existingImages.filter(
                        (id) => id !== imageId
                      ),
                      removedImageIds: [
                        ...item.removedImageIds,
                        imageId,
                      ],
                    }
              ),
            }
      ),
    }));
  };

  const updateDocuments = (files) => {
    setForm((prev) => ({
      ...prev,
      documents: [
        ...prev.documents,
        ...files.map((file) => ({
          file,
          documentName: file.name.replace(/\.[^.]+$/, ''),
          documentType: 'Other',
        })),
      ],
    }));
  };

  const updateDocument = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      documents: prev.documents.map((doc, i) =>
        i === index ? { ...doc, [field]: value } : doc
      ),
    }));
  };

  const removeDocument = (index) => {
    setForm((prev) => ({
      ...prev,
      documents: prev.documents.filter((_, i) => i !== index),
    }));
  };

  const removeExistingDocument = (documentId) => {
    setForm((prev) => ({
      ...prev,
      existingDocuments: prev.existingDocuments.filter(
        (doc) => doc.id !== documentId
      ),
      removedDocumentIds: [
        ...prev.removedDocumentIds,
        documentId,
      ],
    }));
  };

  const resetForm = () => {
    setForm(emptyForm());
    setEditingId(null);
  };

  const getSessionToken = async () => {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session?.access_token) {
      throw new Error('Admin session nahi mila. Dobara login karein.');
    }

    return session.access_token;
  };

  const uploadRaw = async (url, file, token) => {
    const response = await fetch(`${API_BASE}${url}`, {
      method: 'POST',
      headers: {
        'Content-Type': file.type,
        Authorization: `Bearer ${token}`,
      },
      body: file,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || 'Upload failed');
    }

    return response.json();
  };

  const validateForm = () => {
    if (!form.receivedDate) {
      return 'Received date zaroori hai.';
    }

    if (!form.boxes.length) {
      return 'Kam se kam ek box add karein.';
    }

    for (let bi = 0; bi < form.boxes.length; bi++) {
      const box = form.boxes[bi];

      if (!box.items.length) {
        return `Box ${bi + 1} mein kam se kam ek part add karein.`;
      }

      if (
        box.labelImage &&
        (
          !['image/jpeg', 'image/png', 'image/webp'].includes(box.labelImage.type) ||
          box.labelImage.size > 4 * 1024 * 1024
        )
      ) {
        return `Box ${bi + 1}: Label photo JPG, PNG ya WEBP aur maximum 4 MB honi chahiye.`;
      }

      for (let ii = 0; ii < box.items.length; ii++) {
        const item = box.items[ii];

        if (!item.itemName.trim()) {
          return `Box ${bi + 1}, Part ${ii + 1}: Part name zaroori hai.`;
        }

        if (
          !Number.isInteger(Number(item.quantity)) ||
          Number(item.quantity) <= 0
        ) {
          return `Box ${bi + 1}, Part ${ii + 1}: Quantity valid honi chahiye.`;
        }

        if (
          item.images.some(
            (file) =>
              !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
              file.size > 4 * 1024 * 1024
          )
        ) {
          return `Box ${bi + 1}, Part ${ii + 1}: Photos JPG, PNG ya WEBP aur maximum 4 MB each honi chahiye.`;
        }
      }
    }

    for (const doc of form.documents) {
      if (!doc.documentName.trim()) {
        return 'Document name zaroori hai.';
      }

      if (
        ![
          'application/pdf',
          'image/jpeg',
          'image/png',
          'image/webp',
        ].includes(doc.file.type)
      ) {
        return 'Documents ke liye PDF, JPG, PNG ya WEBP allowed hain.';
      }

      if (doc.file.size > 10 * 1024 * 1024) {
        return 'Har document maximum 10 MB hona chahiye.';
      }
    }

    return null;
  };

  // Open a fresh Add Parcel form.
  const openAddForm = () => {
    resetForm();
    setSelected(null);
    setShowForm(true);
    setMsg(null);
  };

  // Load an existing parcel into the edit form.
  const openEdit = async (parcel) => {
    if (!isAdmin) return;

    try {
      setSaving(true);
      setMsg(null);

      const result = await api.get(`/parcels/${parcel.id}`);
      const p = result.parcel;

      setForm({
        receivedDate: p.receivedDate
          ? String(p.receivedDate).slice(0, 10)
          : today(),
        sender: p.sender || '',
        courier: p.courier || '',
        trackingNumber: p.trackingNumber || '',
        receivedBy: p.receivedBy || '',
        remarks: p.remarks || '',
        boxes: (result.boxes || []).map((box) => ({
          id: box.id,
          trackingLabel: box.trackingLabel || '',
          labelImage: null,
          existingLabelImages: box.labelImages || [],
          removedLabelImageIds: [],
          items: (box.items || []).map((item) => ({
            id: item.id,
            itemName: item.itemName || '',
            partNumber: item.partNumber || '',
            quantity: String(item.quantity ?? 1),
            description: item.description || '',
            images: [],
            existingImages: item.images || [],
            removedImageIds: [],
          })),
        })),
        documents: [],
        existingDocuments: result.documents || [],
        removedDocumentIds: [],
      });

      setEditingId(parcel.id);
      setSelected(null);
      setShowForm(true);
    } catch (error) {
      setMsg({ type: 'error', text: error.message });
    } finally {
      setSaving(false);
    }
  };

  // Delete a complete parcel.
  const deleteParcel = async (parcel) => {
    if (!isAdmin) return;

    const confirmed = window.confirm(
      `Kya aap ${parcel.parcelId} ko permanently delete karna chahte hain?\n\nIske boxes, parts, photos aur documents bhi delete ho jayenge.`
    );

    if (!confirmed) return;

    try {
      setSaving(true);
      setMsg(null);

      await api.delete(`/parcels/${parcel.id}`);

      if (selected?.parcel?.id === parcel.id) {
        setSelected(null);
      }

      await loadParcels();

      setMsg({
        type: 'success',
        text: `${parcel.parcelId} successfully delete ho gaya.`,
      });
    } catch (error) {
      setMsg({ type: 'error', text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const saveParcel = async (e) => {
    e.preventDefault();

    if (!isAdmin) return;

    const validationError = validateForm();

    if (validationError) {
      setMsg({ type: 'error', text: validationError });
      return;
    }

    try {
      setSaving(true);
      setMsg(null);

      const payload = {
        receivedDate: form.receivedDate,
        sender: form.sender,
        courier: form.courier,
        trackingNumber: form.trackingNumber,
        receivedBy: form.receivedBy,
        remarks: form.remarks,
        boxes: form.boxes.map((box) => ({
          ...(box.id ? { id: box.id } : {}),
          trackingLabel: box.trackingLabel,
          items: box.items.map((item) => ({
            ...(item.id ? { id: item.id } : {}),
            itemName: item.itemName,
            partNumber: item.partNumber,
            quantity: Number(item.quantity),
            description: item.description,
          })),
        })),
      };

      // Step 1: Create new parcel or update existing parcel.
      const result = editingId
        ? await api.put(`/parcels/${editingId}`, payload)
        : await api.post('/parcels', payload);

      const parcelId = editingId || result.id;

      if (!parcelId || !Array.isArray(result.boxes)) {
        throw new Error('Parcel save response incomplete hai.');
      }

      const token = await getSessionToken();
      let uploadErrors = 0;

      // Step 2: Remove selected existing box and part photos.
      // Photos belonging to deleted boxes/parts are already removed
      // automatically by the database foreign-key cascade.
      if (editingId) {
        for (const box of form.boxes) {
          if (!box.id) continue;

          for (const imageId of box.removedLabelImageIds) {
            try {
              await api.delete(`/parcels/box-images/${imageId}`);
            } catch (error) {
              console.error('Box image delete error:', error);
              uploadErrors++;
            }
          }

          for (const item of box.items) {
            if (!item.id) continue;

            for (const imageId of item.removedImageIds) {
              try {
                await api.delete(`/parcels/item-images/${imageId}`);
              } catch (error) {
                console.error('Part image delete error:', error);
                uploadErrors++;
              }
            }
          }
        }

        // Remove selected existing documents.
        for (const documentId of form.removedDocumentIds) {
          try {
            await api.delete(`/parcels/documents/${documentId}`);
          } catch (error) {
            console.error('Document delete error:', error);
            uploadErrors++;
          }
        }
      }

      // Step 3: Upload new photos using saved box and part IDs.
      for (let bi = 0; bi < form.boxes.length; bi++) {
        const formBox = form.boxes[bi];
        const savedBox = result.boxes[bi];

        if (!savedBox?.boxId) {
          uploadErrors++;
          continue;
        }

        if (formBox.labelImage) {
          try {
            await uploadRaw(
              `/api/parcels/${parcelId}/boxes/${savedBox.boxId}/images`,
              formBox.labelImage,
              token
            );
          } catch (error) {
            console.error('Box label upload error:', error);
            uploadErrors++;
          }
        }

        for (let ii = 0; ii < formBox.items.length; ii++) {
          const item = formBox.items[ii];
          const itemId = savedBox.itemIds?.[ii];

          if (!itemId) {
            uploadErrors += item.images.length;
            continue;
          }

          for (const file of item.images) {
            try {
              await uploadRaw(
                `/api/parcels/${parcelId}/items/${itemId}/images`,
                file,
                token
              );
            } catch (error) {
              console.error('Part image upload error:', error);
              uploadErrors++;
            }
          }
        }
      }

      // Step 4: Upload newly added documents.
      for (const doc of form.documents) {
        try {
          const params = new URLSearchParams({
            documentName: doc.documentName,
            documentType: doc.documentType,
            fileName: doc.file.name,
          });

          await uploadRaw(
            `/api/parcels/${parcelId}/documents?${params.toString()}`,
            doc.file,
            token
          );
        } catch (error) {
          console.error('Document upload error:', error);
          uploadErrors++;
        }
      }

      const savedParcelId = result.parcelId || 'Parcel';

      resetForm();
      setShowForm(false);
      await loadParcels();

      setMsg({
        type: uploadErrors ? 'error' : 'success',
        text: uploadErrors
          ? `${savedParcelId} save ho gaya, lekin ${uploadErrors} photo/document actions complete nahi hue.`
          : `${savedParcelId} successfully ${editingId ? 'update' : 'save'} ho gaya.`,
      });
    } catch (error) {
      setMsg({ type: 'error', text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (parcel) => {
    try {
      setDetailsLoading(true);
      setSelected({
        parcel,
        boxes: [],
        documents: [],
        loading: true,
      });

      const result = await api.get(`/parcels/${parcel.id}`);

      setSelected({
        parcel: result.parcel,
        boxes: result.boxes || [],
        documents: result.documents || [],
      });
    } catch (error) {
      setSelected(null);
      setMsg({ type: 'error', text: error.message });
    } finally {
      setDetailsLoading(false);
    }
  };

  const formatDate = (date) => {
    if (!date) return '-';

    const value = String(date).slice(0, 10);
    const parts = value.split('-');

    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    return new Date(date).toLocaleDateString('en-GB');
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Parcel Register</h2>
          <p className="muted">
            Received parcels, boxes and attached documents
          </p>
        </div>

        {isAdmin && (
          <button onClick={openAddForm}>
            + Add Parcel
          </button>
        )}
      </div>

      {msg && (
        <div className={'alert ' + msg.type}>
          {msg.text}
        </div>
      )}

      <div className="toolbar">
        <input
          placeholder="Search Parcel ID, sender, courier or tracking number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="panel">
        <table>
          <thead>
            <tr>
              <th>Parcel ID</th>
              <th>Received Date</th>
              <th>Sender</th>
              <th>Courier / Transport</th>
              <th>Tracking Number</th>
              <th>Received By</th>
              <th>Items</th>
              <th>Documents</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading && (
              <tr>
                <td colSpan="9" className="muted">
                  Loading parcels...
                </td>
              </tr>
            )}

            {!loading && parcels.length === 0 && (
              <tr>
                <td colSpan="9" className="muted">
                  Koi parcel nahi mila.
                </td>
              </tr>
            )}

            {!loading && parcels.map((parcel) => (
              <tr key={parcel.id}>
                <td><strong>{parcel.parcelId}</strong></td>
                <td>{formatDate(parcel.receivedDate)}</td>
                <td>{parcel.sender || '-'}</td>
                <td>{parcel.courier || '-'}</td>
                <td>{parcel.trackingNumber || '-'}</td>
                <td>{parcel.receivedBy || '-'}</td>
                <td>{parcel.itemCount}</td>
                <td>{parcel.documentCount}</td>
                <td className="actions">
                  <button
                    className="btn-sm secondary"
                    onClick={() => openDetails(parcel)}
                  >
                    Details
                  </button>

                  {isAdmin && (
                    <>
                      <button
                        className="btn-sm secondary"
                        disabled={saving}
                        onClick={() => openEdit(parcel)}
                      >
                        Edit
                      </button>

                      <button
                        className="btn-sm danger"
                        disabled={saving}
                        onClick={() => deleteParcel(parcel)}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ADD / EDIT PARCEL FORM */}
      {showForm && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header">
              <h3>{editingId ? 'Edit Parcel' : 'Add New Parcel'}</h3>

              <button
                type="button"
                className="secondary"
                disabled={saving}
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
              >
                Close
              </button>
            </div>

            <form onSubmit={saveParcel}>
              <h4>Parcel Details</h4>

              <div className="form-grid">
                <label>
                  Received Date *
                  <input
                    type="date"
                    required
                    value={form.receivedDate}
                    onChange={(e) =>
                      updateForm('receivedDate', e.target.value)
                    }
                  />
                </label>

                <label>
                  Sender / Supplier
                  <input
                    value={form.sender}
                    onChange={(e) =>
                      updateForm('sender', e.target.value)
                    }
                    placeholder="Sender name"
                  />
                </label>

                <label>
                  Courier / Transport Company
                  <input
                    value={form.courier}
                    onChange={(e) =>
                      updateForm('courier', e.target.value)
                    }
                    placeholder="Company name"
                  />
                </label>

                <label>
                  Parcel Tracking Number (Optional)
                  <input
                    value={form.trackingNumber}
                    onChange={(e) =>
                      updateForm('trackingNumber', e.target.value)
                    }
                    placeholder="Parcel tracking number"
                  />
                </label>

                <label>
                  Received By
                  <input
                    value={form.receivedBy}
                    onChange={(e) =>
                      updateForm('receivedBy', e.target.value)
                    }
                    placeholder="Person name"
                  />
                </label>
              </div>

              <label>
                Remarks
                <textarea
                  rows="2"
                  value={form.remarks}
                  onChange={(e) =>
                    updateForm('remarks', e.target.value)
                  }
                  placeholder="Additional details..."
                />
              </label>

              <hr />

              <div className="modal-header">
                <h4>Parcel Boxes ({form.boxes.length})</h4>

                <button
                  type="button"
                  className="secondary"
                  onClick={addBox}
                  disabled={saving}
                >
                  + Add Another Box
                </button>
              </div>

              {form.boxes.map((box, boxIndex) => (
                <div className="panel" key={box.id || `new-box-${boxIndex}`}>
                  <div className="modal-header">
                    <strong>Box {boxIndex + 1}</strong>

                    {form.boxes.length > 1 && (
                      <button
                        type="button"
                        className="btn-sm danger"
                        disabled={saving}
                        onClick={() => removeBox(boxIndex)}
                      >
                        Remove Box
                      </button>
                    )}
                  </div>

                  <label>
                    Box Tracking Label / Number
                    <input
                      value={box.trackingLabel}
                      onChange={(e) =>
                        updateBox(boxIndex, 'trackingLabel', e.target.value)
                      }
                      placeholder="Enter box label or tracking number"
                    />
                  </label>

                  {box.existingLabelImages.length > 0 && (
                    <div>
                      <strong>Existing Label Photos</strong>

                      <div className="form-grid">
                        {box.existingLabelImages.map((imageId) => (
                          <div key={imageId}>
                            <img
                              src={`${API_BASE}/api/parcels/box-images/${imageId}`}
                              alt="Existing box label"
                              style={{
                                maxWidth: '180px',
                                maxHeight: '140px',
                                objectFit: 'contain',
                              }}
                            />

                            <button
                              type="button"
                              className="btn-sm danger"
                              disabled={saving}
                              onClick={() =>
                                removeExistingBoxImage(boxIndex, imageId)
                              }
                            >
                              Remove Photo
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <label>
                    {box.existingLabelImages.length
                      ? 'Add New Tracking Label Photo'
                      : 'Tracking Label Photo'} (JPG, PNG, WEBP — max 4 MB)

                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) =>
                        updateBox(
                          boxIndex,
                          'labelImage',
                          e.target.files?.[0] || null
                        )
                      }
                    />

                    {box.labelImage && (
                      <small>{box.labelImage.name}</small>
                    )}
                  </label>

                  <hr />

                  <div className="modal-header">
                    <strong>Parts in Box ({box.items.length})</strong>

                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={() => addItem(boxIndex)}
                    >
                      + Add Part to Box
                    </button>
                  </div>

                  {box.items.map((item, itemIndex) => (
                    <div
                      className="panel"
                      key={item.id || `new-item-${boxIndex}-${itemIndex}`}
                    >
                      <div className="modal-header">
                        <strong>Part {itemIndex + 1}</strong>

                        {box.items.length > 1 && (
                          <button
                            type="button"
                            className="btn-sm danger"
                            disabled={saving}
                            onClick={() => removeItem(boxIndex, itemIndex)}
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="form-grid">
                        <label>
                          Part Name *
                          <input
                            required
                            value={item.itemName}
                            onChange={(e) =>
                              updateItem(
                                boxIndex,
                                itemIndex,
                                'itemName',
                                e.target.value
                              )
                            }
                            placeholder="Enter part name"
                          />
                        </label>

                        <label>
                          Part Number (Optional)
                          <input
                            value={item.partNumber}
                            onChange={(e) =>
                              updateItem(
                                boxIndex,
                                itemIndex,
                                'partNumber',
                                e.target.value
                              )
                            }
                            placeholder="Part number"
                          />
                        </label>

                        <label>
                          Quantity *
                          <input
                            type="number"
                            min="1"
                            step="1"
                            required
                            value={item.quantity}
                            onChange={(e) =>
                              updateItem(
                                boxIndex,
                                itemIndex,
                                'quantity',
                                e.target.value
                              )
                            }
                          />
                        </label>
                      </div>

                      <label>
                        Description
                        <textarea
                          rows="2"
                          value={item.description}
                          onChange={(e) =>
                            updateItem(
                              boxIndex,
                              itemIndex,
                              'description',
                              e.target.value
                            )
                          }
                          placeholder="Part details..."
                        />
                      </label>

                      {item.existingImages.length > 0 && (
                        <div>
                          <strong>Existing Part Photos</strong>

                          <div className="form-grid">
                            {item.existingImages.map((imageId) => (
                              <div key={imageId}>
                                <img
                                  src={`${API_BASE}/api/parcels/item-images/${imageId}`}
                                  alt={item.itemName}
                                  style={{
                                    maxWidth: '180px',
                                    maxHeight: '140px',
                                    objectFit: 'contain',
                                  }}
                                />

                                <button
                                  type="button"
                                  className="btn-sm danger"
                                  disabled={saving}
                                  onClick={() =>
                                    removeExistingItemImage(
                                      boxIndex,
                                      itemIndex,
                                      imageId
                                    )
                                  }
                                >
                                  Remove Photo
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <label>
                        Add Part Photos (JPG, PNG, WEBP — max 4 MB each)

                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={(e) =>
                            updateItem(
                              boxIndex,
                              itemIndex,
                              'images',
                              [
                                ...item.images,
                                ...Array.from(e.target.files || []),
                              ]
                            )
                          }
                        />

                        {item.images.length > 0 && (
                          <small>
                            {item.images.length} new photo(s) selected
                          </small>
                        )}
                      </label>
                    </div>
                  ))}
                </div>
              ))}

              <hr />

              <h4>Parcel Documents</h4>
              <p className="muted">
                PDF, JPG, PNG or WEBP — maximum 10 MB each.
              </p>

              {form.existingDocuments.length > 0 && (
                <>
                  <strong>Existing Documents</strong>

                  {form.existingDocuments.map((doc) => (
                    <div className="panel" key={doc.id}>
                      <div className="modal-header">
                        <div>
                          <strong>{doc.documentName}</strong>
                          <p className="muted">
                            {doc.documentType || 'Other'} — {doc.fileName}
                          </p>

                          <a
                            href={`${API_BASE}/api/parcels/documents/${doc.id}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            View / Download
                          </a>
                        </div>

                        <button
                          type="button"
                          className="btn-sm danger"
                          disabled={saving}
                          onClick={() =>
                            removeExistingDocument(doc.id)
                          }
                        >
                          Remove Document
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}

              <label>
                Add New Documents

                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => {
                    updateDocuments(Array.from(e.target.files || []));
                    e.target.value = '';
                  }}
                />
              </label>

              {form.documents.map((doc, index) => (
                <div className="panel" key={index}>
                  <div className="modal-header">
                    <strong>{doc.file.name}</strong>

                    <button
                      type="button"
                      className="btn-sm danger"
                      disabled={saving}
                      onClick={() => removeDocument(index)}
                    >
                      Remove
                    </button>
                  </div>

                  <div className="form-grid">
                    <label>
                      Document Name *
                      <input
                        required
                        value={doc.documentName}
                        onChange={(e) =>
                          updateDocument(
                            index,
                            'documentName',
                            e.target.value
                          )
                        }
                        placeholder="Invoice, Delivery Challan..."
                      />
                    </label>

                    <label>
                      Document Type

                      <select
                        value={doc.documentType}
                        onChange={(e) =>
                          updateDocument(
                            index,
                            'documentType',
                            e.target.value
                          )
                        }
                      >
                        <option value="Invoice">Invoice / Bill</option>
                        <option value="Delivery Challan">Delivery Challan</option>
                        <option value="Purchase Order">Purchase Order</option>
                        <option value="Stamp Duty Paper">Stamp Duty Paper</option>
                        <option value="Customs Document">Customs Document</option>
                        <option value="Transport Receipt">Transport Receipt</option>
                        <option value="Other">Other</option>
                      </select>
                    </label>
                  </div>
                </div>
              ))}

              <div className="modal-header">
                <button
                  type="button"
                  className="secondary"
                  disabled={saving}
                  onClick={() => {
                    setShowForm(false);
                    resetForm();
                  }}
                >
                  Cancel
                </button>

                <button type="submit" disabled={saving}>
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Update Parcel'
                      : 'Save Parcel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PARCEL DETAILS */}
      {selected && (
        <div
          className="modal-backdrop"
          onClick={() => setSelected(null)}
        >
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>{selected.parcel?.parcelId}</h3>

              <button
                className="secondary"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>

            {detailsLoading || selected.loading ? (
              <p>Loading parcel details...</p>
            ) : (
              <>
                {isAdmin && (
                  <div className="actions">
                    <button
                      className="btn-sm secondary"
                      onClick={() => openEdit(selected.parcel)}
                    >
                      Edit Parcel
                    </button>

                    <button
                      className="btn-sm danger"
                      disabled={saving}
                      onClick={() => deleteParcel(selected.parcel)}
                    >
                      Delete Parcel
                    </button>
                  </div>
                )}

                <h4>Parcel Information</h4>
                <p><strong>Sender:</strong> {selected.parcel?.sender || '-'}</p>
                <p><strong>Courier:</strong> {selected.parcel?.courier || '-'}</p>
                <p><strong>Tracking Number:</strong> {selected.parcel?.trackingNumber || '-'}</p>
                <p><strong>Received Date:</strong> {formatDate(selected.parcel?.receivedDate)}</p>
                <p><strong>Received By:</strong> {selected.parcel?.receivedBy || '-'}</p>
                <p><strong>Remarks:</strong> {selected.parcel?.remarks || '-'}</p>

                <hr />

                <h4>Boxes ({selected.boxes.length})</h4>

                {selected.boxes.map((box, index) => (
                  <div className="panel" key={box.id}>
                    <h4>Box {index + 1}</h4>

                    <p>
                      <strong>Tracking Label:</strong> {box.trackingLabel || '-'}
                    </p>

                    {box.labelImages?.length > 0 && (
                      <div>
                        <strong>Label Photos</strong>

                        <div className="form-grid">
                          {box.labelImages.map((imageId) => (
                            <img
                              key={imageId}
                              src={`${API_BASE}/api/parcels/box-images/${imageId}`}
                              alt="Box tracking label"
                              style={{
                                maxWidth: '180px',
                                maxHeight: '160px',
                                objectFit: 'contain',
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <strong>Parts</strong>

                    {box.items?.length ? box.items.map((item) => (
                      <div className="panel" key={item.id}>
                        <p><strong>{item.itemName}</strong></p>
                        <p>Part Number: {item.partNumber || '-'}</p>
                        <p>Quantity: {item.quantity}</p>
                        <p>Description: {item.description || '-'}</p>

                        {item.images?.length > 0 && (
                          <div className="form-grid">
                            {item.images.map((imageId) => (
                              <img
                                key={imageId}
                                src={`${API_BASE}/api/parcels/item-images/${imageId}`}
                                alt={item.itemName}
                                style={{
                                  maxWidth: '180px',
                                  maxHeight: '160px',
                                  objectFit: 'contain',
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )) : (
                      <p className="muted">No parts in this box.</p>
                    )}
                  </div>
                ))}

                <hr />

                <h4>Parcel Documents ({selected.documents.length})</h4>

                {selected.documents.length === 0 && (
                  <p className="muted">No documents attached.</p>
                )}

                {selected.documents.map((doc) => (
                  <div className="panel" key={doc.id}>
                    <p><strong>{doc.documentName}</strong></p>
                    <p>Type: {doc.documentType || '-'}</p>
                    <p>File: {doc.fileName}</p>

                    <a
                      href={`${API_BASE}/api/parcels/documents/${doc.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View / Download Document
                    </a>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
