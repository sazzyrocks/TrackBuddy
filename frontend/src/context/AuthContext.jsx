import { createContext, useContext, useState } from 'react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { SAMPLE_CURRENT_USER } from '../data/mockData';

const AuthContext = createContext(null);

const USER_STORAGE_KEY = 'tb_user';
const TOKEN_STORAGE_KEY = 'tb_jwt_token';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(USER_STORAGE_KEY);
      return saved ? JSON.parse(saved) : SAMPLE_CURRENT_USER;
    } catch {
      return SAMPLE_CURRENT_USER;
    }
  });

  const login = async (credentials) => {
    const res = await trackbuddyApi.login(credentials);
    localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  };

  const signup = async (payload) => {
    const res = await trackbuddyApi.signup(payload);
    localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: Boolean(user), login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
