import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const TOKEN_STORAGE_KEY = 'cf_token';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

// Attach Bearer token on every outgoing request
api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Redirect to /login on any 401 API response (except login/register attempts)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthAttempt =
      url.includes('/auth/login') || url.includes('/auth/register');

    if (status === 401 && !isAuthAttempt) {
      setStoredToken(null);
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler();
      } else if (
        typeof window !== 'undefined' &&
        window.location.pathname !== '/login'
      ) {
        window.location.replace('/login');
      }
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err, fallback = 'Something went wrong') {
  return (
    err?.response?.data?.error ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
  invite: (data) => api.post('/auth/invite', data),
};

export const healthApi = {
  check: () => api.get('/health'),
};

export const contactsApi = {
  list: (params) => api.get('/contacts', { params }),
  importDates: () => api.get('/contacts/import-dates'),
  get: (id) => api.get(`/contacts/${id}`),
  create: (data) => api.post('/contacts', data),
  update: (id, data) => api.put(`/contacts/${id}`, data),
  remove: (id) => api.delete(`/contacts/${id}`),
  importCsv: (file, importDate) => {
    const formData = new FormData();
    formData.append('file', file);
    if (importDate) formData.append('importDate', importDate);
    return api.post('/contacts/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export const messagesApi = {
  sendReminder: (data) => api.post('/messages/send-reminder', data),
  bulkSend: (data) => api.post('/messages/bulk-send', data),
  logs: (params) => api.get('/messages/logs', { params }),
  templates: () => api.get('/messages/templates'),
};

export const billingApi = {
  summary: () => api.get('/billing/summary'),
  transactions: (params) => api.get('/billing/transactions', { params }),
  topup: (data) => api.post('/billing/topup', data),
};

export const settingsApi = {
  get: () => api.get('/settings'),
  update: (data) => api.put('/settings', data),
  testConnection: () => api.post('/settings/test-connection'),
  getPricing: () => api.get('/settings/pricing'),
  addPricing: (data) => api.post('/settings/pricing', data),
  updatePricing: (planId, data) => api.put(`/settings/pricing/${planId}`, data),
  deletePricing: (planId) => api.delete(`/settings/pricing/${planId}`),
  updateAutoReplies: (data) => api.put('/settings/auto-replies', data),
  getPhoneNumbers: () => api.get('/settings/phone-numbers'),
  addPhoneNumber: (data) => api.post('/settings/phone-numbers', data),
  setDefaultPhoneNumber: (phoneNumberId) =>
    api.put(`/settings/phone-numbers/${encodeURIComponent(phoneNumberId)}/default`),
  deletePhoneNumber: (phoneNumberId) =>
    api.delete(`/settings/phone-numbers/${encodeURIComponent(phoneNumberId)}`),
  getWhatsAppProfile: (phoneNumberId) =>
    api.get('/settings/whatsapp-profile', {
      params: phoneNumberId ? { phoneNumberId } : undefined,
    }),
  updateWhatsAppProfile: (data) => api.post('/settings/whatsapp-profile', data),
  uploadWhatsAppPhoto: (file, phoneNumberId) => {
    const formData = new FormData();
    formData.append('photo', file);
    if (phoneNumberId) formData.append('phoneNumberId', phoneNumberId);
    return api.post('/settings/whatsapp-profile/photo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};
