import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../App.jsx';
import { Navigate } from 'react-router-dom';

export default function OwnerRequests() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [actingId, setActingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setError('');
    setLoading(true);
    try {
      setRequests(await api.getIncomingRequests());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { if (user) load(); }, [user]);
  if (!user) return <Navigate to="/login" />;

  const pendingCount = requests.filter((request) => request.status === 'pending').length;
  const act = async (fn, id) => {
    setError('');
    setActingId(id);
    try { await fn(id); await load(); } catch (err) { setError(err.message); }
    finally { setActingId(null); }
  };

  return (
    <div>
      <h1>Approve or reject borrowing requests</h1>
      <p className="muted">
        Requests from other members for items you own appear here. Review the dates, then choose
        Approve or Reject. {pendingCount} pending request{pendingCount === 1 ? '' : 's'}.
      </p>
      <p className="muted">Approving creates the loan and holds the deposit in one database transaction.</p>
      {error && <p className="error">{error}</p>}
      <table className="table">
        <thead><tr><th>Item</th><th>Borrower</th><th>From</th><th>To</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {requests.map((r) => {
            const isSelfRequest = Number(r.borrower_id) === Number(user.id);
            return (
              <tr key={r.id}>
                <td>{r.item_name}</td><td>{r.borrower_name}</td><td>{r.from_date}</td><td>{r.to_date}</td>
                <td>{isSelfRequest ? 'Self-request' : r.status}</td>
                <td>
                  {r.status === 'pending' && !isSelfRequest && (
                    <>
                      <button onClick={() => act(api.approveRequest, r.id)} disabled={actingId !== null}>
                        {actingId === r.id ? 'Approving…' : 'Approve request'}
                      </button>{' '}
                      <button onClick={() => act(api.rejectRequest, r.id)} className="secondary" disabled={actingId !== null}>
                        {actingId === r.id ? 'Working…' : 'Reject request'}
                      </button>
                    </>
                  )}
                  {isSelfRequest && <span className="muted small">You cannot approve your own request.</span>}
                </td>
              </tr>
            );
          })}
          {loading && <tr><td colSpan="6">Loading requests…</td></tr>}
          {!loading && requests.length === 0 && (
            <tr><td colSpan="6">No requests yet. A different member must request one of your listed items.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}