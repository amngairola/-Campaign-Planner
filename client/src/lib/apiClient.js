import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isAuthProbe =
      requestUrl.includes('/auth/me') ||
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/logout');

    if (status === 401 && !isAuthProbe && unauthorizedHandler) {
      unauthorizedHandler();
    }

    return Promise.reject(error);
  }
);

export function extractApiError(error, fallbackMessage = 'Something went wrong. Please try again.') {
  if (!error) {
    return { status: null, message: fallbackMessage, details: null };
  }

  const status = error?.response?.status || null;
  const details = error?.response?.data?.details || null;

  if (error.code === 'ECONNABORTED' || (!error.response && error.request)) {
    return {
      status,
      message: 'Network error: unable to reach the server. Check your connection and try again.',
      details,
    };
  }

  const message = error?.response?.data?.message || error?.message || fallbackMessage;
  return { status, message, details };
}
