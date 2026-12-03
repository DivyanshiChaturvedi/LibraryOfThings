import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, getImageUrl } from '../api';
import { useAuth } from '../App.jsx';

export default function ItemDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportType, setReportType] = useState('item');
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    api.getItem(id).then(setItem).catch((e) => setError(e.message));
    api.getItemAvailability(id).then(setBookings).catch(() => {});
    api.getItemReviews(id).then(setReviews).catch(() => {});
  }, [id]);

  const submitRequest = async (e) => {
    e.preventDefault();
    setError(''); setMessage('');
    if (!user) return navigate('/login');
    if (fromDate > toDate) return setError('The end date must be on or after the start date.');
    if (bookings.some((booking) => booking.from_date <= toDate && booking.to_date >= fromDate)) {
      return setError('Those dates overlap an existing pending or approved request.');
    }
    try {
      await api.sendRequest({ item_id: Number(id), from_date: fromDate, to_date: toDate });
      setMessage('Request sent. The owner will approve or reject it — check "My borrowings" for status.');
      api.getItemAvailability(id).then(setBookings).catch(() => {});
    } catch (err) { setError(err.message); }
  };

  const submitReport = async (event) => {
    event.preventDefault();
    setError(''); setMessage('');
    if (!user) return navigate('/login');
    try {
      await api.submitReport({
        type: reportType,
        item_id: Number(id),
        user_id: reportType === 'user' ? item.owner_id : undefined,
        reason: reportReason
      });
      setMessage('Thanks. Your report has been sent to the moderation team.');
      setReportReason(''); setReporting(false);
    } catch (err) { setError(err.message); }
  };

  if (!item) return <p>{error || 'Loading…'}</p>;
  const today = new Date().toISOString().slice(0, 10);
  const currentBooking = bookings.find((booking) => booking.from_date <= today && booking.to_date >= today);

  return (
    <div className="detail">
      <h1>{item.name}</h1>
      {item.image_url && <img className="detail-image" src={getImageUrl(item.image_url)} alt={item.name} />}
      <p className="muted">{item.category} · {item.area} · owned by {item.owner_name}</p>
      <p>{item.description}</p>
      <p><strong>Condition:</strong> {item.item_condition || 'Not specified'}</p>
      <p><strong>Pickup:</strong> {item.pickup_details || `Arrange pickup with the owner in ${item.area}.`}</p>
      <p className="deposit">Deposit: ₹{item.deposit}</p>
      <p>Current status: <strong>{currentBooking ? `${currentBooking.status} · ${currentBooking.from_date} to ${currentBooking.to_date}` : 'Available today'}</strong></p>
      <p className="listing-rating">{item.review_count > 0 ? `★ ${Number(item.average_rating).toFixed(1)} from ${item.review_count} review(s)` : 'No completed-loan reviews yet'}</p>
      {reviews.length > 0 && <section className="review-list"><h2>Borrower reviews</h2>{reviews.map((review) => (
        <blockquote key={review.id}><strong>★ {review.rating}</strong> {review.comment && <span>{review.comment}</span>}<footer>{review.borrower_name} · {new Date(review.created_at).toLocaleDateString()}</footer></blockquote>
      ))}</section>}
      <section className="availability-panel">
        <h2>Availability</h2>
        <p className="muted">Pending and approved date ranges are held. The owner confirms every request; this calendar is informational.</p>
        {bookings.length ? (
          <ul>{bookings.map((booking) => (
            <li key={booking.id}>{String(booking.from_date).slice(0, 10)} — {String(booking.to_date).slice(0, 10)} <span className="status-pill">{booking.status}</span></li>
          ))}</ul>
        ) : <p>No pending or approved date holds.</p>}
      </section>
      {item.status !== 'unlisted' ? (
        <form onSubmit={submitRequest} className="request-form">
          <h3>Request to borrow</h3>
          <label>From <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} required /></label>
          <label>To <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} required /></label>
          <p className="muted small">Deposit held on approval: ₹{item.deposit}. Late fee: ₹2 per overdue day, capped at the deposit; any unused amount is refunded at return.</p>
          <button type="submit">Send request</button>
        </form>
      ) : <p className="muted">This item isn't listed for new requests right now.</p>}
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}
      <section className="report-panel">
        <button className="secondary" type="button" onClick={() => setReporting((value) => !value)}>Report this item or owner</button>
        {reporting && <form onSubmit={submitReport} className="request-form">
          <label>Report type
            <select value={reportType} onChange={(event) => setReportType(event.target.value)}>
              <option value="item">Item listing concern</option>
              <option value="user">Report the owner</option>
              <option value="problem">Safety or item problem</option>
            </select>
          </label>
          <label>What happened? <textarea value={reportReason} onChange={(event) => setReportReason(event.target.value)} minLength="5" maxLength="2000" required /></label>
          <button type="submit">Send report</button>
        </form>}
      </section>
    </div>
  );
}