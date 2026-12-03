import React, { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route, Link, useNavigate } from 'react-router-dom';
import { api } from './api';

import Browse from './pages/Browse.jsx';
import ItemDetail from './pages/ItemDetail.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import MyBorrowings from './pages/MyBorrowings.jsx';
import OwnerRequests from './pages/OwnerRequests.jsx';
import ListItem from './pages/ListItem.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import Notifications from './pages/Notifications.jsx';

export const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('lot_user');
    return raw ? JSON.parse(raw) : null;
  });

  const login = (token, userObj) => {
    localStorage.setItem('lot_token', token);
    localStorage.setItem('lot_user', JSON.stringify(userObj));
    setUser(userObj);
  };
  const logout = () => {
    localStorage.removeItem('lot_token');
    localStorage.removeItem('lot_user');
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

function NavBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) { setUnread(0); return undefined; }
    let active = true;
    const refresh = () => api.getUnreadCount().then(({ count }) => { if (active) setUnread(count); }).catch(() => {});
    const handleNotificationChange = () => refresh();
    refresh();
    const interval = window.setInterval(refresh, 60000);
    window.addEventListener('notifications-change', handleNotificationChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('notifications-change', handleNotificationChange);
    };
  }, [user]);
  return (
    <nav className="navbar">
      <Link to="/" className="brand">
        <span className="brand-mark" aria-hidden="true">L</span>
        <span className="brand-copy">Library <small>of things</small></span>
      </Link>
      <div className="nav-links">
        <Link to="/">Browse</Link>
        <Link to="/leaderboard">Leaderboard</Link>
        {user && <Link to="/list-item">List an item</Link>}
        {user && <Link to="/my-borrowings">My borrowings</Link>}
        {user && <Link to="/notifications">Inbox{unread > 0 ? ` (${unread})` : ''}</Link>}
        {user && <Link to="/owner-requests">Approve/Reject Requests</Link>}
        {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
        {user ? (
          <>
            <span className="trust">Trust: {user.trust_score ?? '—'}</span>
            <button className="link-btn" onClick={() => { logout(); navigate('/'); }}>Log out ({user.name})</button>
          </>
        ) : (
          <>
            <Link to="/login">Log in</Link>
            <Link to="/register">Sign up</Link>
          </>
        )}
      </div>
    </nav>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NavBar />
      <main className="container">
        <Routes>
          <Route path="/" element={<Browse />} />
          <Route path="/items/:id" element={<ItemDetail />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/my-borrowings" element={<MyBorrowings />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/owner-requests" element={<OwnerRequests />} />
          <Route path="/list-item" element={<ListItem />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/admin" element={<AdminDashboard />} />
        </Routes>
      </main>
    </AuthProvider>
  );
}