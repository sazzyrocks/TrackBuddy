/**
 * TrackBuddy REST client connected to the C++ backend (proxied via `/api` in Vite
 * or configured via `VITE_API_BASE_URL`).
 */
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

async function request(path, options = {}) {
  const token = localStorage.getItem('tb_jwt_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) {
      localStorage.removeItem('tb_jwt_token');
      localStorage.removeItem('tb_user');
    }
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

export const trackbuddyApi = {
  // Auth & Profile
  login(credentials) {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  },

  signup(payload) {
    return request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  forgotPassword(email) {
    return request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  getProfile() {
    return request('/users/me');
  },

  updateProfile(payload) {
    return request('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updatePassword(payload) {
    return request('/users/me/password', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getNotifications() {
    return request('/notifications');
  },

  searchUsers(query = '') {
    return request(`/users?q=${encodeURIComponent(query)}`);
  },

  // Dashboard & Analytics
  getDashboard() {
    return request('/dashboard');
  },

  getAnalytics({ groupId = 'all', range = 'all' } = {}) {
    const params = new URLSearchParams();
    if (groupId && groupId !== 'all') params.set('groupId', groupId);
    if (range && range !== 'all') params.set('range', range);
    const qs = params.toString();
    return request(`/analytics${qs ? `?${qs}` : ''}`);
  },

  // Groups & Members
  getGroups(statusOrOpts) {
    const status =
      typeof statusOrOpts === 'string' ? statusOrOpts : statusOrOpts?.status;
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/groups${qs}`);
  },

  createGroup(payload) {
    return request('/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getGroupDetails(groupId) {
    return request(`/groups/${groupId}`);
  },

  reopenGroup(groupId) {
    return request(`/groups/${groupId}/reopen`, {
      method: 'POST',
    });
  },

  updateGroupBudget(groupId, budgetCents) {
    return request(`/groups/${groupId}`, {
      method: 'PATCH',
      body: JSON.stringify({ budgetCents }),
    });
  },

  deleteGroup(groupId) {
    return request(`/groups/${groupId}`, { method: 'DELETE' });
  },

  addGroupMember(groupId, payload) {
    return request(`/groups/${groupId}/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  removeGroupMember(groupId, userId) {
    return request(`/groups/${groupId}/members/${userId}`, {
      method: 'DELETE',
    });
  },

  // Expenses & Split Preview
  previewSplit(payload) {
    return request('/splits/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getGroupExpenses(groupId) {
    return request(`/groups/${groupId}/expenses`);
  },

  createExpense(groupId, payload) {
    return request(`/groups/${groupId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getExpense(expenseId) {
    return request(`/expenses/${expenseId}`);
  },

  updateExpense(expenseId, payload) {
    return request(`/expenses/${expenseId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteExpense(expenseId) {
    return request(`/expenses/${expenseId}`, {
      method: 'DELETE',
    });
  },

  // Balances & Settlements
  getBalances() {
    return request('/balances');
  },

  getGroupBalances(groupId) {
    return request(`/groups/${groupId}/balances`);
  },

  getSettlements() {
    return request('/settlements');
  },

  recordSettlement(groupId, payload) {
    return request(`/groups/${groupId}/settlements`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  markSettled(settlementId) {
    return request(`/settlements/${settlementId}/settle`, {
      method: 'PATCH',
    });
  },
};
