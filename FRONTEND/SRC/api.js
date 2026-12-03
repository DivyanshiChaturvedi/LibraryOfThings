const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, '');

export function getImageUrl(imagePath) {
  if (!imagePath) return '';
  return /^https?:\/\//i.test(imagePath) ? imagePath : `${API_ORIGIN}${imagePath}`;
}

function authHeaders() {
  const token = localStorage.getItem('lot_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, { method = 'GET', body, auth = false } = {}) {
  const isFormData = body instanceof FormData;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { ...(!isFormData ? { 'Content-Type': 'application/json' } : {}), ...(auth ? authHeaders() : {}) },
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload }),
  getItems: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/items${qs ? `?${qs}` : ''}`);
  },
  getCategories: () => request('/items/categories'),
  getItem: (id) => request(`/items/${id}`),
  getItemAvailability: (id) => request(`/items/${id}/availability`),
  getItemReviews: (id) => request(`/items/${id}/reviews`),
  createItem: (payload) => request('/items', { method: 'POST', body: payload, auth: true }),
  getMyItems: () => request('/items/mine/list', { auth: true }),
  sendRequest: (payload) => request('/requests', { method: 'POST', body: payload, auth: true }),
  approveRequest: (id) => request(`/requests/${id}/approve`, { method: 'POST', auth: true }),
  rejectRequest: (id) => request(`/requests/${id}/reject`, { method: 'POST', auth: true }),
  getIncomingRequests: () => request('/requests/incoming', { auth: true }),
  getMyRequests: () => request('/requests/mine', { auth: true }),
  getMyLoans: () => request('/loans/mine', { auth: true }),
  returnLoan: (id) => request(`/loans/${id}/return`, { method: 'POST', auth: true }),
  reviewLoan: (id, payload) => request(`/loans/${id}/review`, { method: 'POST', body: payload, auth: true }),
  getLeaderboard: () => request('/admin/leaderboard'),
  getAdminStats: () => request('/admin/stats', { auth: true }),
  getOverdue: () => request('/admin/overdue', { auth: true }),
  getNotifications: () => request('/notifications', { auth: true }),
  getUnreadCount: () => request('/notifications/unread-count', { auth: true }),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: 'POST', auth: true }),
  submitReport: (payload) => request('/reports', { method: 'POST', body: payload, auth: true }),
  getReports: () => request('/admin/reports', { auth: true }),
  updateReport: (id, payload) => request(`/admin/reports/${id}`, { method: 'PATCH', body: payload, auth: true }),
  applyModerationAction: (id, action) => request(`/admin/reports/${id}/action`, { method: 'POST', body: { action }, auth: true })
};