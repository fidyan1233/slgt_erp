
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate } from '../api';

export default function PartsOverview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/dashboard')
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="alert error">{error}</div>;
  if (!data) return <p>Loading...</p>;

  return (
    <>
      <div className="cards">
        <div className="card">
          <span>Total Parts</span>
          <strong>{data.totalParts}</strong>
        </div>

        <div className="card">
          <span>Total Quantity in Stock</span>
          <strong>{data.totalQuantity}</strong>
        </div>

        <div className="card warn">
          <span>Low Stock (≤ {data.lowStockLimit})</span>
          <strong>{data.lowStock.length}</strong>
        </div>
      </div>

      <div className="two-col">
        <section className="panel">
          <h3>Low Stock Parts</h3>

          {data.lowStock.length === 0 ? (
          <p className="muted">All parts are sufficiently stocked.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Part ID</th>
                  <th>Name</th>
                  <th>Qty</th>
                </tr>
              </thead>
              <tbody>
                {data.lowStock.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <Link to={'/parts/' + p.partId}>{p.partId}</Link>
                    </td>
                    <td>{p.partName}</td>
                    <td>
                      <span className="badge low">{p.quantity}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel">
          <h3>Recent Stock In</h3>

          {data.recentIn.length === 0 ? (
            <p className="muted">No entries yet.</p>
          ) : (
            <table>
              <thead>
                <tr><th>Date</th><th>Part</th><th>Qty</th></tr>
              </thead>
              <tbody>
                {data.recentIn.map((r) => (
                  <tr key={r._id}>
                    <td>{fmtDate(r.date)}</td>
                    <td>{r.partId} – {r.partName}</td>
                    <td>+{r.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h3 style={{ marginTop: 20 }}>Recent Stock Out</h3>

          {data.recentOut.length === 0 ? (
            <p className="muted">No entries yet.</p>
          ) : (
            <table>
              <thead>
                <tr><th>Date</th><th>Part</th><th>Qty</th><th>To</th></tr>
              </thead>
              <tbody>
                {data.recentOut.map((r) => (
                  <tr key={r._id}>
                    <td>{fmtDate(r.date)}</td>
                    <td>{r.partId} – {r.partName}</td>
                    <td>-{r.quantity}</td>
                    <td>{r.issuedTo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
