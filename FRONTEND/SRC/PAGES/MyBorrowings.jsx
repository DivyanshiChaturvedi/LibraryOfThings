import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../App.jsx';
import { Navigate } from 'react-router-dom';

export default function MyBorrowings() {
  const { user } = useAuth();
  const [loans, setLoans] = useState([]);
  const [requests, setRequests] = useState([]);
  const [reviewForms, setReviewForms] = useState({});
  const [reportForms, setReportForms] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const load = () => Promise.all([api.getMyLoans(), api.getMyRequests()])
    .then(([loanRows, requestRows]) => { setLoans(loanRows); setRequests(requestRows); })
    .catch((e) => setError(e.message));
  useEffect(() => { if (user) load(); }, [user]);
  if (!user) return <Navigate to="/login" />;

  const handleReturn = async (loanId) => {
    setError('');
    try {
      const result = await api.returnLoan(loanId);
      if (result.late_fee) alert(`Returned late by ${result.late_fee.days} day(s). Late fee: ₹${result.late_fee.amount}. Deposit refund: ₹${result.refund_amount}.`);
      else alert(`Returned on time — deposit refund: ₹${result.refund_amount}.`);
      load();
    } catch (err) { setError(err.message); }
  };

  const sendReview = async (loanId) => {
    setError(''); setMessage('');
    try {
      await api.reviewLoan(loanId, reviewForms[loanId] || { rating: 5, comment: '' });
      setMessage('Thanks for sharing your experience.');
      await load();
    } catch (err) { setError(err.message); }
  };
  const sendProblemReport = async (loan) => {
    setError(''); setMessage('');
    try {
      await api.submitReport({
        type: 'problem', item_id: loan.item_id, loan_id: loan.id,
        reason: reportForms[loan.id]
      });
      setMessage('Your safety/item problem report has been sent to the moderation team.');
      setReportForms((forms) => ({ ...forms, [loan.id]: '' }));
    } catch (err) { setError(err.message); }
  };

  return (
    <div>
      <h1>My borrowings</h1>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}
      <h2>Requests</h2>
      <div className="request-status-list">
        {requests.map((request) => (
          <article className="request-status-card" key={request.id}>
            <strong>{request.item_name}</strong>
            <span className={`status-pill status-${request.status}`}>{request.status}</span>
            <span>{String(request.from_date).slice(0, 10)} — {String(request.to_date).slice(0, 10)}</span>
            <span className="muted">Owner: {request.owner_name}</span>
          </article>
        ))}
        {!requests.length && <p className="muted">No requests yet.</p>}
      </div>
      <h2>Loans</h2>
      <p className="muted">Deposit is held on approval. Late fees are ₹2 per overdue day, capped at the deposit; any unused deposit is refunded on return.</p>
      <table className="table">
        <thead><tr><th>Item</th><th>Issued</th><th>Due</th><th>Returned</th><th>Deposit</th><th>Late fee</th><th></th></tr></thead>
        <tbody>
          {loans.map((l) => (
            <tr key={l.id}>
              <td>{l.item_name}</td>
              <td>{new Date(l.issued_at).toLocaleDateString()}</td>
              <td>{new Date(l.due_at).toLocaleDateString()}</td>
              <td>{l.returned_at ? new Date(l.returned_at).toLocaleDateString() : '—'}</td>
              <td>₹{l.deposit_amount} ({l.deposit_status}){l.returned_at && <span className="small"> · refund ₹{l.refund_amount}</span>}</td>
              <td>{l.late_fee ? `₹${l.late_fee} (${l.late_days}d late)` : '—'}</td>
              <td>
                {!l.returned_at && <button onClick={() => handleReturn(l.id)}>Mark returned</button>}
                {l.returned_at && !l.review_rating && <div className="inline-form">
                  <select aria-label={`Rating for ${l.item_name}`} value={reviewForms[l.id]?.rating || 5} onChange={(event) => setReviewForms((forms) => ({ ...forms, [l.id]: { ...forms[l.id], rating: Number(event.target.value) } }))}>
                    {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} star{rating === 1 ? '' : 's'}</option>)}
                  </select>
                  <input aria-label={`Review for ${l.item_name}`} placeholder="Optional review" maxLength="2000" value={reviewForms[l.id]?.comment || ''} onChange={(event) => setReviewForms((forms) => ({ ...forms, [l.id]: { ...forms[l.id], rating: reviewForms[l.id]?.rating || 5, comment: event.target.value } }))} />
                  <button onClick={() => sendReview(l.id)}>Review</button>
                </div>}
                {l.review_rating && <span>Reviewed ★ {l.review_rating}</span>}
                <details className="problem-report">
                  <summary>Report problem</summary>
                  <textarea aria-label={`Problem report for ${l.item_name}`} minLength="5" maxLength="2000" placeholder="Describe an item condition or safety problem" value={reportForms[l.id] || ''} onChange={(event) => setReportForms((forms) => ({ ...forms, [l.id]: event.target.value }))} />
                  <button disabled={(reportForms[l.id] || '').trim().length < 5} onClick={() => sendProblemReport(l)}>Send report</button>
                </details>
              </td>
            </tr>
          ))}
          {loans.length === 0 && <tr><td colSpan="7">No approved loans yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}