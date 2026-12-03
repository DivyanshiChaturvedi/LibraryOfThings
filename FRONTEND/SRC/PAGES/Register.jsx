import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../App.jsx';

export default function Register() {
  const [form, setForm] = useState({ name: '', email: '', password: '', area: '' });
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const data = await api.register(form);
      login(data.token, data.user);
      navigate('/');
    } catch (err) { setError(err.message); }
  };

  return (
    <div className="auth-form">
      <h1>Sign up</h1>
      <form onSubmit={submit}>
        <label>Name <input value={form.name} onChange={update('name')} required /></label>
        <label>Email <input type="email" value={form.email} onChange={update('email')} required /></label>
        <label>Password <input type="password" value={form.password} onChange={update('password')} required /></label>
        <label>Neighbourhood / area <input value={form.area} onChange={update('area')} required /></label>
        <button type="submit">Create account</button>
      </form>
      {error && <p className="error">{error}</p>}
      <p>Already have an account? <Link to="/login">Log in</Link></p>
    </div>
  );
}