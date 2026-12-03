import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../App.jsx';

export default function Notifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => api.getNotifications().then((data) => {
    setNotifications(data.notifications);
    setEmailConfigured(data.email_configured);
  }).catch((err) => setError(err.message)), []);
  useEffect(() => { if (user) load(); }, [user, load]);
  if (!user) return <Navigate to="/login" />;

  const markRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((rows) => rows.map((row) => row.id === id ? { ...row, read_at: new Date().toISOString() } : row));
      window.dispatchEvent(new Event('notifications-change'));
    } catch (err) { setError(err.message); }
  };

  return (
    <section>
      <h1>Notifications</h1>
      <p className="muted">Borrowing updates and reminders. Email delivery is sent when the service is configured.</p>
      {!emailConfigured && <p className="notice" role="status">Email notifications are not configured on this server; in-app notifications remain active.</p>}
      {error && <p className="error">{error}</p>}
      <div className="notification-list">
        {notifications.map((notice) => (
          <article className={`notification-card${notice.read_at ? '' : ' unread'}`} key={notice.id}>
            <div>
              <p>{notice.message}</p>
              <time className="muted small">{new Date(notice.created_at).toLocaleString()}</time>
            </div>
            <div className="notification-actions">
              {notice.link && <Link className="text-link" to={notice.link}>Open</Link>}
              {!notice.read_at && <button className="secondary" onClick={() => markRead(notice.id)}>Mark read</button>}
            </div>
          </article>
        ))}
        {!notifications.length && !error && <p className="empty-state">You're all caught up.</p>}
      </div>
    </section>
  );
}
