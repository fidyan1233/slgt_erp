import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, downloadCsv, fmtDate, fmtDateTime, fmtL, today } from '../../api';
import DateFilter, { describeRange } from '../../components/DateFilter.jsx';
import FormModal from '../../components/FormModal.jsx';
import { useOilMeta } from './oilShared.jsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const round3 = (n) => Math.round(n * 1000) / 1000;
const LIMIT = 1000; // server ek baar mein itne hi records bhejta hai


async function createSlgtLogo() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 40 40">
      <defs>
        <linearGradient id="slgt-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#3b82f6"/>
          <stop offset="1" stop-color="#7c3aed"/>
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#slgt-grad)"/>
      <path d="M28 10 H16 a5 5 0 0 0 0 10 H24 a5 5 0 0 1 0 10 H12"
        fill="none" stroke="#fff" stroke-width="4"
        stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  const url = URL.createObjectURL(
    new Blob([svg], { type: 'image/svg+xml' })
  );

  try {
    const img = new Image();
    img.src = url;

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, 320, 320);

    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function createOilReportPdf(summary, month,issueRecords) {
  const doc = new jsPDF('landscape', 'mm', 'a4');
  const logo = await createSlgtLogo();

 const pageWidth = doc.internal.pageSize.getWidth();
  const [year, monthNumber] = month.split('-').map(Number);

  const monthName = new Date(year, monthNumber - 1, 1)
    .toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    });

  const lastDay = new Date(year, monthNumber, 0).getDate();
  const generatedDate = new Date().toLocaleDateString('en-GB');

  // PAGE 1: MONTHLY SUMMARY
  doc.addImage(logo, 'PNG', 14, 10, 18, 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(35, 42, 55);
  doc.text('SLGT', 37, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Parts Inventory', 37, 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('MONTHLY OIL STOCK REPORT', pageWidth - 14, 17, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(monthName, pageWidth - 14, 24, {
    align: 'right',
  });

  doc.line(14, 34, pageWidth - 14, 34);

  doc.text(
    `Report Period: 01 ${monthName} - ${lastDay} ${monthName}`,
    14,
    43
  );

  doc.text(`Generated On: ${generatedDate}`, pageWidth - 14, 43, {
    align: 'right',
  });

  const summaryRows = summary.map((s) => [
    s.oil,
    fmtL(s.opening) + ' L',
    fmtL(s.received) + ' L',
    fmtL(s.opening + s.received) + ' L',
    fmtL(s.issued) + ' L',
    fmtL(s.returned) + ' L',
    fmtL(s.closing) + ' L',
  ]);

  autoTable(doc, {
    startY: 51,
    head: [[
      'Oil Type',
      'Opening Stock',
      'Received',
      'Total Available',
      'Issued',
      'Returned',
      'Closing Stock',
    ]],
    body: summaryRows,
    theme: 'grid',
    styles: {
      fontSize: 9,
      cellPadding: 5,
    },
    headStyles: {
      fillColor: [40, 48, 65],
      textColor: 255,
      halign: 'center',
    },
    margin: { left: 14, right: 14 },
  });

  doc.setFontSize(9);
  doc.text(
    'Closing Stock = Opening + Received + Returned - Issued',
    14,
    doc.lastAutoTable.finalY + 12
  );

  // PAGE 2: MONTHLY OIL REGISTER
  doc.addPage();

  doc.addImage(logo, 'PNG', 14, 9, 14, 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(35, 42, 55);
  doc.text('SLGT - MONTHLY OIL REGISTER', 33, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Month: ${monthName} | Total Records: ${issueRecords.length}`,
    14,
    30
  );

  const registerRows = issueRecords.map((i) => [
   i.issueNo || '-',
  i.date ? fmtDate(i.date.slice(0, 10)) : '-',
  i.oil || '-',
  i.category || '-',
  fmtL(i.quantity),
  fmtL(i.returned),
  fmtL(i.netUsed),
  i.approvedBy || '-',
  i.issuedFor || '-',
  i.issuedTo || '-',
  i.issuedBy || '-',
  ]);

  autoTable(doc, {
    startY: 36,
    head: [[
      'Issue No',
      'Date',
      'Oil',
      'Category',
      'Qty (L)',
      'Returned',
      'Net Used',
      'Approved By',
      'Issued For',
      'Issued To',
      'Issued By',
    ]],
    body: registerRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 2.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [40, 48, 65],
      textColor: 255,
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 21 },
      1: { cellWidth: 20 },
      2: { cellWidth: 24 },
      3: { cellWidth: 20 },
      4: { cellWidth: 15, halign: 'right' },
      5: { cellWidth: 17, halign: 'right' },
      6: { cellWidth: 17, halign: 'right' },
      7: { cellWidth: 23 },
      8: { cellWidth: 22 },
      9: { cellWidth: 22 },
      10: { cellWidth: 22 },
    },
    margin: { left: 14, right: 14, bottom: 18 },
    showHead: 'everyPage',
    didDrawPage: () => {
      const pageHeight = doc.internal.pageSize.getHeight();

      doc.setFontSize(8);
      doc.setTextColor(100, 105, 115);

      doc.text(
        'SLGT | Parts Inventory Management System',
        14,
        pageHeight - 8
      );

      doc.text(
        `Monthly Oil Register - ${monthName}`,
        pageWidth - 14,
        pageHeight - 8,
        { align: 'right' }
      );
    },
  });

  // REGISTER TOTALS
  const totalQuantity = issueRecords.reduce(
    (sum, i) => sum + Number(i.quantity || 0), 0
  );

  const totalReturned = issueRecords.reduce(
    (sum, i) => sum + Number(i.returned || 0), 0
  );

  const totalNetUsed = issueRecords.reduce(
    (sum, i) => sum + Number(i.netUsed || 0), 0
  );

  const finalY = doc.lastAutoTable.finalY;

  if (finalY > doc.internal.pageSize.getHeight() - 45) {
    doc.addPage();
  }

  const totalY = finalY > doc.internal.pageSize.getHeight() - 45
    ? 25
    : finalY + 12;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(35, 42, 55);

  doc.text(`Total Records: ${issueRecords.length}`, 14, totalY);
  doc.text(`Total Issued: ${fmtL(totalQuantity)} L`, 85, totalY);
  doc.text(`Total Returned: ${fmtL(totalReturned)} L`, 155, totalY);
  doc.text(`Net Used: ${fmtL(totalNetUsed)} L`, 230, totalY);

  return doc;
}


export default function OilRegister() {
  const { oils, sugg, reload: reloadMeta } = useOilMeta();
  const [searchParams] = useSearchParams();
  const [issues, setIssues] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [editing, setEditing] = useState(null); // { issue, focusKey }
  const [msg, setMsg] = useState(null);
  // Monthly Oil Summary
  const [summaryMonth, setSummaryMonth] = useState(today().slice(0, 7));
  const [monthlySummary, setMonthlySummary] = useState([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [reportPreviewUrl, setReportPreviewUrl] = useState('');
  const [reportGenerating, setReportGenerating] = useState(false);
  const [reportError, setReportError] = useState('');


  const getMonthlyIssueRecords = async () => {
  const [year, month] = summaryMonth.split('-').map(Number);

  const from = `${summaryMonth}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const to = `${summaryMonth}-${String(lastDay).padStart(2, '0')}`;

  return api.get(
    `/oil/issues?from=${from}&to=${to}`
  );
};

const previewOilReport = async () => {
  try {
    setReportGenerating(true);
    setReportError('');

    const data = await getMonthlyIssueRecords();

    const records = Array.isArray(data)
      ? data
      : (data.issues || []);

    const doc = await createOilReportPdf(
      monthlySummary,
      summaryMonth,
      records
    );

    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);

    if (reportPreviewUrl) {
      URL.revokeObjectURL(reportPreviewUrl);
    }

    setReportPreviewUrl(url);
  } catch (e) {
    setReportError(e.message || 'Report preview nahi ban saki');
  } finally {
    setReportGenerating(false);
  }
};

const downloadOilReport = async () => {
  try {
    setReportGenerating(true);
    setReportError('');

    const data = await getMonthlyIssueRecords();

    const records = Array.isArray(data)
      ? data
      : (data.issues || []);

    const doc = await createOilReportPdf(
      monthlySummary,
      summaryMonth,
      records
    );

    doc.save(`SLGT-Oil-Report-${summaryMonth}.pdf`);
  } catch (e) {
    setReportError(e.message || 'PDF download nahi hui');
  } finally {
    setReportGenerating(false);
  }
};

  // Shuru mein sirf Today ki date ke records (page halka rahe). Purane ke liye date filter.
  //   /oil?pending=1   -> crane-baaki wale (All dates mein, kyunke wo purane bhi ho sakte hain)
  //   /oil?date=YYYY-MM-DD -> us date ke records
  const [filters, setFilters] = useState(() => {
    const qDate = searchParams.get('date');
    if (searchParams.get('pending') === '1') return { from: '', to: '', oilId: '', search: '', pending: '1' };
    if (/^\d{4}-\d{2}-\d{2}$/.test(qDate || '')) return { from: qDate, to: qDate, oilId: '', search: '', pending: '' };
    return { from: today(), to: today(), oilId: '', search: '', pending: '' };
  });

  const loadIssues = useCallback(() => {
    const p = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v) p.set(k, v); });
    return api.get('/oil/issues?' + p.toString()).then(setIssues).catch((e) => setMsg({ type: 'error', text: e.message }));
  }, [filters]);
  const loadPending = useCallback(() => api.get('/oil/issues?pending=1').then((r) => setPendingCount(r.length)).catch(() => { }), []);

  useEffect(() => { loadIssues(); }, [loadIssues]);
  useEffect(() => { loadPending(); }, [loadPending]);

  useEffect(() => {
    let active = true;

    setSummaryLoading(true);
    setSummaryError('');

    api.get('/oil/summary?month=' + summaryMonth)
      .then((data) => {
        if (active) setMonthlySummary(data);
      })
      .catch((e) => {
        if (active) setSummaryError(e.message);
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [summaryMonth]);

  const refreshAll = () => Promise.all([loadIssues(), reloadMeta(), loadPending()]);
  const setF = (k, v) => setFilters((f) => ({ ...f, [k]: v }));
  const setDates = ({ from, to }) => setFilters((f) => ({ ...f, from, to }));

  // "Remaining Crane Number" chalu karne par All dates dikhti hain (purane issues chhup na jayein); band karne par wapis Today
  const togglePending = () =>
    setFilters((f) => (f.pending ? { ...f, pending: '', from: today(), to: today() } : { ...f, pending: '1', from: '', to: '' }));

  const isDefault = filters.from === today() && filters.to === today() && !filters.oilId && !filters.search && !filters.pending;

  const totals = useMemo(() => {
    const t = { quantity: 0, returned: 0, netUsed: 0 };
    issues.forEach((i) => { t.quantity += i.quantity; t.returned += i.returned; t.netUsed += i.netUsed; });
    return { quantity: round3(t.quantity), returned: round3(t.returned), netUsed: round3(t.netUsed) };
  }, [issues]);

  const remove = async (i) => {
    const ok = window.confirm(
      `${i.issueNo} delete karna hai?\n${fmtL(i.quantity)} L ${i.oil} – ${i.issuedTo} ko\n\n` +
      `Is ke saare returns bhi delete ho jayenge aur stock theek ho jayega.\nYe wapis nahi ho sakta.`
    );
    if (!ok) return;
    try {
      await api.delete('/oil/issues/' + i.id);
      setMsg({ type: 'success', text: `${i.issueNo} delete ho gaya` });
      await refreshAll();
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
    }
  };

  const save = async (values) => {
    const r = await api.put('/oil/issues/' + editing.issue.id, values);
    setEditing(null);
    setMsg({ type: 'success', text: r.changed ? `${r.issue.issueNo} update ho gaya` : 'Koi badlav nahi hua' });
    await refreshAll();
  };

  const exportCsv = () =>
    downloadCsv(
      'oil-register.csv',
      ['Issue No', 'Date', 'Oil', 'Category', 'Quantity (L)', 'Returned (L)', 'Net Used (L)', 'Approved By', 'Issued For (Crane)', 'Issued To', 'Issued By', 'Note'],
      issues.map((i) => [i.issueNo, i.date, i.oil, i.category, i.quantity, i.returned, i.netUsed, i.approvedBy, i.issuedFor, i.issuedTo, i.issuedBy, i.note])
    );

  const issueFields = [
    { key: 'date', label: 'Date', type: 'date', required: true },
    { key: 'oilId', label: 'Oil', type: 'select', required: true, options: oils.map((o) => ({ value: String(o.id), label: o.name })) },
    { key: 'category', label: 'Category (grade / brand)', list: 'ed-cat' },
    { key: 'quantity', label: 'Quantity (litres)', type: 'number', step: '0.001', min: '0.001', required: true },
    { key: 'approvedBy', label: 'Approved By', list: 'ed-people', required: true },
    { key: 'issuedFor', label: 'Issued For (Crane)', list: 'ed-cranes' },
    { key: 'issuedTo', label: 'Issued To', list: 'ed-people', required: true },
    { key: 'issuedBy', label: 'Issued By', list: 'ed-people', required: true },
    { key: 'note', label: 'Note', full: true },
  ];

  return (
    <>
      <div className="oil-cards monthly-summary-cards">
        {oils.map((o) => (
          <div key={o.id} className="card oil-card">
            <span>{o.name}</span>
            <strong>{fmtL(o.stock)} <small>L</small></strong>
            <em>Issued {fmtL(o.issued)} · Returned {fmtL(o.returned)}</em>
          </div>
        ))}
      </div>



      {/* MONTHLY OIL REPORT */}
      <div className="panel" style={{ padding: '18px', marginBottom: '20px' }}>

        <div className="toolbar" style={{ justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: 0 }}>Monthly Oil Report</h3>
            <p className="muted" style={{ margin: '5px 0 0' }}>
              Generate professional monthly PDF report
            </p>
          </div>

          <input
            type="month"
            value={summaryMonth}
            onChange={(e) => {
              setSummaryMonth(e.target.value);
              if (reportPreviewUrl) {
                URL.revokeObjectURL(reportPreviewUrl);
                setReportPreviewUrl('');
              }
            }}
            style={{ maxWidth: '180px' }}
          />
        </div>

        {summaryLoading && (
          <p className="muted">Loading monthly data...</p>
        )}

        {summaryError && (
          <div className="alert error">{summaryError}</div>
        )}

        {reportError && (
          <div className="alert error">{reportError}</div>
        )}

        {!summaryLoading && !summaryError && (
          <>
            <div className="toolbar" style={{ marginTop: '16px' }}>
              <button
                onClick={previewOilReport}
                disabled={reportGenerating || monthlySummary.length === 0}
              >
                {reportGenerating ? 'Generating...' : 'Preview Report'}
              </button>

              <button
                className="secondary"
                onClick={downloadOilReport}
                disabled={reportGenerating || monthlySummary.length === 0}
              >
                Download PDF
              </button>
            </div>

            <p className="muted">
              Report includes opening stock, received, available,
              issued, returned and closing stock for each oil separately.
            </p>
          </>
        )}

        {reportPreviewUrl && (
          <div style={{ marginTop: '18px' }}>
            <h3>Report Preview</h3>

            <iframe
              src={reportPreviewUrl}
              title="Monthly Oil Report Preview"
              style={{
                width: '100%',
                height: '650px',
                border: '1px solid var(--border, #444)',
                borderRadius: '8px',
                background: '#fff',
              }}
            />

            <button
              className="secondary"
              style={{ marginTop: '12px' }}
              onClick={() => {
                URL.revokeObjectURL(reportPreviewUrl);
                setReportPreviewUrl('');
              }}
            >
              Close Preview
            </button>
          </div>
        )}
      </div>



      {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}

      <div className="toolbar">
        <DateFilter from={filters.from} to={filters.to} onChange={setDates} />
      </div>
      <div className="toolbar">
        <select value={filters.oilId} onChange={(e) => setF('oilId', e.target.value)}>
          <option value="">All oils</option>
          {oils.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <input placeholder="Search crane, name, category, issue no..." value={filters.search} onChange={(e) => setF('search', e.target.value)} />
        <button
          className={filters.pending ? 'pending-on' : pendingCount > 0 ? 'warn' : 'secondary'}
          onClick={togglePending}
          title="Jin issues mein crane abhi batana baaki hai (All dates mein)"
        >
          Remaining Crane Number ({pendingCount})
        </button>
        {!isDefault && (
          <button className="secondary" onClick={() => setFilters({ from: today(), to: today(), oilId: '', search: '', pending: '' })}>
            Reset (Today)
          </button>
        )}
        <button className="secondary" onClick={exportCsv}>Export CSV</button>
      </div>

      <p className="range-head">
        <strong>{describeRange(filters.from, filters.to)}</strong>
        {filters.pending ? ' · sirf Remaining Crane Number' : ''}
        {issues.length >= LIMIT ? ` · sirf taaza ${LIMIT} records dikhaye ja rahe hain, date filter lagayein` : ''}
      </p>

      <div className="panel">
        <table className="compact">
          <thead>
            <tr>
              <th>Issue No</th><th>Date</th><th>Oil</th><th>Category</th>
              <th className="num">Qty (L)</th><th className="num">Returned</th><th className="num">Net Used</th>
              <th>Approved By</th><th>Issued For</th><th>Issued To</th><th>Issued By</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {issues.length === 0 && (
              <tr>
                <td colSpan="12" className="muted">
                  {filters.from || filters.to ? 'Is date par koi record nahi. Doosri date ke liye upar date filter use karein.' : 'Koi record nahi mila.'}
                </td>
              </tr>
            )}
            {issues.map((i) => (
              <tr key={i.id} className={i.issuedFor ? '' : 'row-pending'}>
                <td>
                  {i.issueNo}
                  {i.updatedAt && <span className="tag" title={'Edit hua: ' + fmtDateTime(i.updatedAt)}>edited</span>}
                </td>
                <td>{fmtDate(i.date)}</td>
                <td>{i.oil}</td>
                <td>{i.category}</td>
                <td className="num">{fmtL(i.quantity)}</td>
                <td className="num">{i.returned > 0 ? <span className="badge in">{fmtL(i.returned)}</span> : '—'}</td>
                <td className="num">{fmtL(i.netUsed)}</td>
                <td>{i.approvedBy}</td>
                <td>
                  {i.issuedFor || (
                    <button className="btn-sm warn" onClick={() => setEditing({ issue: i, focusKey: 'issuedFor' })}>+ Enter Crane Number</button>
                  )}
                </td>
                <td>{i.issuedTo}</td>
                <td>{i.issuedBy}</td>
                <td className="actions">
                  <button className="btn-sm secondary" onClick={() => setEditing({ issue: i })}>Edit</button>
                  {i.returnable > 0 && <Link className="btn-sm btn-link secondary" to={'/oil/return?issue=' + i.id}>Return</Link>}
                  <button className="btn-sm danger" onClick={() => remove(i)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
          {issues.length > 0 && (
            <tfoot>
              <tr className="table-foot">
                <td colSpan="4">Total ({issues.length} records)</td>
                <td className="num">{fmtL(totals.quantity)}</td>
                <td className="num">{fmtL(totals.returned)}</td>
                <td className="num">{fmtL(totals.netUsed)}</td>
                <td colSpan="5" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="muted">
        Net Used = Issue kiya hua oil − wapis aaya hua oil. Peele rang ki rows mein crane abhi batana baaki hai: <b>+ Enter Crane Number</b> dabayein.
      </p>

      {editing && (
        <FormModal
          key={editing.issue.id}
          title={`Edit ${editing.issue.issueNo}`}
          fields={issueFields}
          focusKey={editing.focusKey}
          initial={{
            date: editing.issue.date,
            oilId: String(editing.issue.oilId),
            category: editing.issue.category,
            quantity: String(editing.issue.quantity),
            approvedBy: editing.issue.approvedBy,
            issuedFor: editing.issue.issuedFor,
            issuedTo: editing.issue.issuedTo,
            issuedBy: editing.issue.issuedBy,
            note: editing.issue.note,
          }}
          datalists={{ 'ed-cat': sugg.categories, 'ed-people': sugg.people, 'ed-cranes': sugg.cranes }}
          historyOf={{ type: 'issue', id: editing.issue.id }}
          note="Oil ya quantity badalne se stock ka hisaab badal jata hai. Agar stock minus hota ho, ya quantity wapis aaye oil se kam ho, to edit nahi hoga."
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
