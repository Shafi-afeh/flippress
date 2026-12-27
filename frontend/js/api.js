// Centralized API + session helpers used by every page.
// Loaded before the page scripts; exposes window.flippressApi.
(() => {
  // The base URL comes from config.js — the single centralized variable.
  const API_BASE_URL = (window.FLIPPRESS_API_BASE_URL || '').replace(/\/$/, '');

  const TOKEN_KEY = 'flippress_token';
  const USER_KEY = 'flippress_user';

  // JWT token storage — survives refresh, removed on logout.
  const getToken = () => localStorage.getItem(TOKEN_KEY) || '';
  const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
  const getStoredUser = () => {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); }
    catch { return null; }
  };
  const setStoredUser = (user) => localStorage.setItem(USER_KEY, JSON.stringify(user));
  const clearSession = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  };

  const requireApiBaseUrl = () => {
    if (!API_BASE_URL) {
      throw new Error('Set the API address in config.js first.');
    }
  };

  // Centralized fetch wrapper:
  // - attaches "Authorization: Bearer <token>" to EVERY request when present
  // - accepts a JSON body (data) or multipart body (formData)
  // - normalizes failures into Error { message, status, errors } so callers
  //   can render the message plus per-field 422 validation errors uniformly
  async function apiFetch(path, { method = 'GET', data, formData } = {}) {
    requireApiBaseUrl();

    const headers = { Accept: 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let body;
    if (formData) {
      // Content-Type intentionally unset — the browser adds the boundary.
      body = formData;
    } else if (data !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(data);
    }

    let response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, { method, headers, body });
    } catch {
      throw new Error(`Cannot reach the API at ${API_BASE_URL}. Check the server and CORS.`);
    }

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.message || `Server responded with status ${response.status}.`);
      error.status = response.status;
      error.errors = result.errors || {};
      throw error;
    }
    return result;
  }

  const login = (email, password) =>
    apiFetch('/api/auth/login', { method: 'POST', data: { email, password } });
  const register = (payload) =>
    apiFetch('/api/auth/register', { method: 'POST', data: payload });
  const me = () => apiFetch('/api/auth/me');
  const logout = () => apiFetch('/api/auth/logout', { method: 'POST' });

  window.flippressApi = {
    API_BASE_URL,
    getToken, setToken, getStoredUser, setStoredUser, clearSession,
    apiFetch, login, register, me, logout,
  };
})();
