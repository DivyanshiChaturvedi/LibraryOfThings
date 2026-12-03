import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../App.jsx';
import { Navigate } from 'react-router-dom';

export default function AdminDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [overdue, setOverdue] = useState([]);
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');
  const [reportNotes, setReportNotes] = useState({});
  const [message, setMessage] = useState('');
  const loadReports = () => api.getReports().then(setReports).catch((e) => setError(e.message));

  useEffect(() => {
    if (user?.role === 'admin') {
      api.getAdminStats().then(setStats).catch((e) => setError(e.message));
      api.getOverdue().then(setOverdue).catch((e) => setError(e.message));
      loadReports();
    }
  }, [user]);

  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'admin') return <p>Admins only.</p>;

  const updateReport = async (id, status) => {
    try {
      await api.updateReport(id, { status, admin_note: reportNotes[id] || '' });
      setMessage(`Report #${id} marked ${status}.`);
      loadReports();
    } catch (err) { setError(err.message); }
  };
  const moderate = async (id, action) => {
    const confirmation = action === 'suspend_user' ? 'Suspend the reported user now?' :
      action === 'reinstate_user' ? 'Reinstate this reported user?' : 'Unlist this reported item now?';
    if (!window.confirm(confirmation)) return;
    try {
      await api.applyModerationAction(id, action);
      setMessage('Moderation action applied.');
      loadReports();
    } catch (err) { setError(err.message); }
  };

  return (
    <div>
      <h1>Admin dashboard</h1>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}
      {stats && (
        <div className="stats-grid">
          <div className="stat-card"><span>{stats.total_users}</span><label>Users</label></div>
          <div className="stat-card"><span>{stats.total_items}</span><label>Items</label></div>
          <div className="stat-card"><span>{stats.available_items}</span><label>Available now</label></div>
          <div className="stat-card"><span>{stats.active_loans}</span><label>Active loans</label></div>
          <div className="stat-card"><span>{stats.overdue_now}</span><label>Overdue now</label></div>
          <div className="stat-card"><span>₹{stats.total_late_fees_collected}</span><label>Late fees assessed</label></div>
        </div>
      )}
      <h2>Overdue loans (flagged by the daily event scheduler)</h2>
      <table className="table">
        <thead><tr><th>Item</th><th>Borrower</th><th>Flagged on</th></tr></thead>
        <tbody>
          {overdue.map((o) => <tr key={o.id}><td>{o.item_name}</td><td>{o.borrower_name}</td><td>{o.flagged_on}</td></tr>)}
          {overdue.length === 0 && <tr><td colSpan="3">Nothing overdue right now.</td></tr>}
        </tbody>
      </table>
      <h2>Community reports</h2>
      <p className="muted">Review reported listings, members, and item/safety problems. Suspension blocks subsequent authenticated API use; unlisting removes an item from discovery and new requests.</p>
      <div className="report-list">
        {reports.map((report) => (
          <article className="report-card" key={report.id}>
            <header><strong>#{report.id} · {report.type}</strong><span className={`status-pill status-${report.status}`}>{report.status}</span></header>
            <p>{report.reason}</p>
            <p className="muted small">By {report.reporter_name} · {report.item_name || report.reported_user_name || `Loan ${report.loan_id || '—'}`} · {new Date(report.created_at).toLocaleString()}</p>
            {report.admin_note && <p className="muted">Previous note: {report.admin_note}</p>}
            <label>Moderator note
              <textarea maxLength="2000" value={reportNotes[report.id] || ''} onChange={(event) => setReportNotes((notes) => ({ ...notes, [report.id]: event.target.value }))} />
            </label>
            <div className="moderation-actions">
              <button onClick={() => updateReport(report.id, 'reviewed')}>Mark reviewed</button>
              <button onClick={() => updateReport(report.id, 'resolved')}>Resolve</button>
              <button className="secondary" onClick={() => updateReport(report.id, 'dismissed')}>Dismiss</button>
              {report.item_id && <button className="secondary" onClick={() => moderate(report.id, 'unlist_item')}>Unlist item</button>}
              {report.user_id && <button className="secondary" onClick={() => moderate(report.id, 'suspend_user')}>Suspend user</button>}
              {report.user_id && <button onClick={() => moderate(report.id, 'reinstate_user')}>Reinstate user</button>}
            </div>
          </article>
        ))}
        {!reports.length && <p className="empty-state">No reports have been filed.</p>}
      </div>
    </div>
  );
}