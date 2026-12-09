import {
  SAMPLE_CURRENT_USER,
  SAMPLE_GROUPS,
  SAMPLE_MONTHLY_SPENDING,
  SAMPLE_NOTIFICATIONS,
  SAMPLE_RECENT_EXPENSES,
  SAMPLE_SIMPLIFIED_BALANCES,
} from '../data/mockData';

/**
 * Toggle USE_MOCK_API to false once the C++ REST server (http://localhost:8080)
 * is running. Vite proxies `/api/*` to the C++ backend automatically.
 */
const USE_MOCK_API = true;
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
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

export const trackbuddyApi = {
  async login({ email, password }) {
    if (!USE_MOCK_API) {
      return request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    }
    await new Promise((r) => setTimeout(r, 250));
    return {
      token: 'mock-jwt-token',
      user: { ...SAMPLE_CURRENT_USER, email: email || SAMPLE_CURRENT_USER.email },
    };
  },

  async signup({ name, email, password }) {
    if (!USE_MOCK_API) {
      return request('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
    }
    await new Promise((r) => setTimeout(r, 250));
    return {
      token: 'mock-jwt-token',
      user: {
        ...SAMPLE_CURRENT_USER,
        name: name || SAMPLE_CURRENT_USER.name,
        email,
        initials: (name || 'AM')
          .split(' ')
          .map((part) => part[0])
          .join('')
          .slice(0, 2)
          .toUpperCase(),
      },
    };
  },

  async getDashboard() {
    if (!USE_MOCK_API) {
      return request('/dashboard');
    }
    await new Promise((r) => setTimeout(r, 150));
    const totalExpensesCents = SAMPLE_GROUPS.reduce((sum, g) => sum + g.totalSpendCents, 0);
    const youOweCents = SAMPLE_GROUPS.filter((g) => g.yourNetCents < 0).reduce(
      (sum, g) => sum + Math.abs(g.yourNetCents),
      0
    );
    const owedToYouCents = SAMPLE_GROUPS.filter((g) => g.yourNetCents > 0).reduce(
      (sum, g) => sum + g.yourNetCents,
      0
    );

    return {
      summary: {
        totalExpensesCents,
        youOweCents,
        owedToYouCents,
        netBalanceCents: owedToYouCents - youOweCents,
      },
      groups: SAMPLE_GROUPS,
      recentExpenses: SAMPLE_RECENT_EXPENSES,
      monthlySpending: SAMPLE_MONTHLY_SPENDING,
      simplifiedBalances: SAMPLE_SIMPLIFIED_BALANCES,
      notifications: SAMPLE_NOTIFICATIONS,
    };
  },

  async getGroups() {
    if (!USE_MOCK_API) {
      return request('/groups');
    }
    await new Promise((r) => setTimeout(r, 120));
    return { groups: SAMPLE_GROUPS };
  },
};
