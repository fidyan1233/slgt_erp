import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate, fmtL } from '../api';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [oils, setOils] = useState([]);
  const [pendingCrane, setPendingCrane] = useState(0);

  useEffect(() => {
    api.get('/dashboard').then(setData).catch((e) => setError(e.message));
    api.get('/oil/types').then(setOils).catch(() => {});
    api.get('/oil/issues?pending=1').then((r) => setPendingCrane(r.length)).catch(() => {});
  }, []);

  if (error) return <div className="alert error">{error}</div>;
  if (!data) return <p>Loading...</p>;

  return (
    <>
      <h2>Dashboard</h2>
      {pendingCrane > 0 && (
        <div className="alert warn">
          {pendingCrane} oil issue mein crane abhi batana baaki hai. <Link to="/oil?pending=1">Dekhein aur update karein</Link>
        </div>
      )}
      <div className="cards">
        <div className="card"><span>Total Parts</span><strong>{data.totalParts}</strong></div>
        <div className="card"><span>Total Quantity in Stock</span><strong>{data.totalQuantity}</strong></div>
        <div className="card warn"><span>Low Stock (≤ {data.lowStockLimit})</span><strong>{data.lowStock.length}</strong></div>
      </div>

      <div className="two-col">
        <section className="panel">
          <h3>Low Stock Parts</h3>
          {data.lowStock.length === 0 ? <p className="muted">Sab parts ka stock theek hai.</p> : (
            <table>
              <thead><tr><th>Part ID</th><th>Name</th><th>Qty</th></tr></thead>
              <tbody>
                {data.lowStock.map((p) => (
                  <tr key={p._id}><td><Link to={'/parts/' + p.partId}>{p.partId}</Link></td><td>{p.partName}</td><td><span className="badge low">{p.quantity}</span></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel">
          <h3>Recent Stock In</h3>
          {data.recentIn.length === 0 ? <p className="muted">Abhi koi entry nahi.</p> : (
            <table>
              <thead><tr><th>Date</th><th>Part</th><th>Qty</th></tr></thead>
              <tbody>
                {data.recentIn.map((r) => (
                  <tr key={r._id}><td>{fmtDate(r.date)}</td><td>{r.partId} – {r.partName}</td><td>+{r.quantity}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          <h3 style={{ marginTop: 20 }}>Recent Stock Out</h3>
          {data.recentOut.length === 0 ? <p className="muted">Abhi koi entry nahi.</p> : (
            <table>
              <thead><tr><th>Date</th><th>Part</th><th>Qty</th><th>To</th></tr></thead>
              <tbody>
                {data.recentOut.map((r) => (
                  <tr key={r._id}><td>{fmtDate(r.date)}</td><td>{r.partId} – {r.partName}</td><td>-{r.quantity}</td><td>{r.issuedTo}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Oil Stock (litres)</h3>
        <table>
          <thead><tr><th>Oil</th><th className="num">Stock</th><th className="num">Issued</th><th className="num">Returned</th></tr></thead>
          <tbody>
            {oils.map((o) => (
              <tr key={o.id}>
                <td><Link to="/oil">{o.name}</Link></td>
                <td className="num"><strong>{fmtL(o.stock)}</strong></td>
                <td className="num">{fmtL(o.issued)}</td>
                <td className="num">{fmtL(o.returned)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
