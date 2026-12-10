import { useEffect, useState } from 'react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { AuthContext } from './authContextStore';

const USER_STORAGE_KEY = 'tb_user';
const TOKEN_STORAGE_KEY = 'tb_jwt_token';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY);
      const saved = localStorage.getItem(USER_STORAGE_KEY);
      if (!token || !saved || token === 'mock-jwt-token') {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(USER_STORAGE_KEY);
        return null;
      }
      return JSON.parse(saved);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const clearSession = () => {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      setUser(null);
    };

    const handleStorage = (event) => {
      if (event.key === TOKEN_STORAGE_KEY && !event.newValue) {
        setUser(null);
      } else if (event.key === USER_STORAGE_KEY) {
        if (!event.newValue) {
          setUser(null);
        } else {
          try {
            setUser(JSON.parse(event.newValue));
          } catch {
            setUser(null);
          }
        }
      }
    };

    window.addEventListener('tb:unauthorized', clearSession);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('tb:unauthorized', clearSession);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const persistSession = (token, nextUser) => {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const login = async (credentials) => {
    const res = await trackbuddyApi.login(credentials);
    persistSession(res.token, res.user);
    return res.user;
  };

  const signup = async (payload) => {
    const res = await trackbuddyApi.signup(payload);
    persistSession(res.token, res.user);
    return res.user;
  };

  const updateUser = (nextUser) => {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated: Boolean(user), login, signup, updateUser, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}
