import axios from 'axios';

/**
 * Centralized API client with JWT authentication for team users
 * All API calls should go through this instance
 */
const API_URL = typeof window === 'undefined'
  ? process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'
  : '/api';

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - Add JWT token to all requests (except login/register)
api.interceptors.request.use(
  config => {
    // Don't add Authorization header for login/register endpoints
    const isAuthEndpoint =
      config.url?.includes('/teams/login') ||
      config.url?.includes('/teams/register');

    if (!isAuthEndpoint && typeof window !== 'undefined') {
      const token = localStorage.getItem('teamToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  error => Promise.reject(error)
);

// Response interceptor - Handle errors globally
api.interceptors.response.use(
  response => response,
  error => {
    // Handle 401 Unauthorized
    if (error.response?.status === 401) {
      const isLoginRequest = error.config?.url?.includes('/teams/login');
      if (!isLoginRequest && typeof window !== 'undefined') {
        // Clear token on auth failure
        localStorage.removeItem('teamToken');
        localStorage.removeItem('team');
        localStorage.removeItem('currentEventSlug');
      }
    }
    return Promise.reject(error);
  }
);

export default api;

/**
 * Helper to get error message from API response
 */
export const getErrorMessage = error => {
  if (error.response?.data?.error) {
    return error.response.data.error;
  }
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.message) {
    return error.message;
  }
  return 'An unexpected error occurred';
};

/**
 * Upload image to the backend
 */
export const uploadImage = async file => {
  const formData = new FormData();
  formData.append('image', file);

  try {
    const res = await api.post('/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data.url;
  } catch (error) {
    console.error('Upload failed', error);
    throw error;
  }
};
