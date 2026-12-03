import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../App.jsx';
import { Navigate, useNavigate } from 'react-router-dom';

export default function ListItem() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ category_id: '', name: '', description: '', deposit: '', condition: '', pickup_details: '' });
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => { api.getCategories().then(setCategories); }, []);
  useEffect(() => {
    if (!photo) {
      setPhotoPreview('');
      return undefined;
    }
    const previewUrl = URL.createObjectURL(photo);
    setPhotoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [photo]);
  if (!user) return <Navigate to="/login" />;
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = new FormData();
      payload.append('category_id', String(Number(form.category_id)));
      payload.append('name', form.name);
      payload.append('description', form.description);
      payload.append('deposit', String(Number(form.deposit)));
      payload.append('condition', form.condition);
      payload.append('pickup_details', form.pickup_details);
      if (photo) payload.append('photo', photo);
      await api.createItem(payload);
      navigate('/');
    } catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  return (
    <div className="auth-form">
      <h1>List an item</h1>
      <form onSubmit={submit}>
        <label>Category
          <select value={form.category_id} onChange={update('category_id')} required>
            <option value="">Choose…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>Name <input value={form.name} onChange={update('name')} required /></label>
        <label>Description <textarea value={form.description} onChange={update('description')} /></label>
        <label>Item condition <input maxLength="120" placeholder="e.g. Good, minor wear" value={form.condition} onChange={update('condition')} /></label>
        <label>Pickup details <textarea maxLength="2000" placeholder="Pickup area/instructions; keep exact address private until approved" value={form.pickup_details} onChange={update('pickup_details')} /></label>
        <label className="photo-field">Photo (optional)
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] || null)} />
        </label>
        <p className="muted small photo-hint">JPEG, PNG, or WebP. Maximum file size: 5 MB.</p>
        {photoPreview && <img className="photo-preview" src={photoPreview} alt="Selected item preview" />}
        <label>Deposit (₹) <input type="number" min="0" value={form.deposit} onChange={update('deposit')} required /></label>
        <button type="submit" disabled={submitting}>{submitting ? 'Uploading…' : 'List it'}</button>
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  );
}