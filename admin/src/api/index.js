import axios from "axios";

/**
 * Centralized API client with JWT authentication
 * All API calls should go through this instance
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_URL || "http://localhost:5000/api",
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor - Add JWT token to all requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Response interceptor - Handle errors globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Handle 401 Unauthorized
    // Don't redirect on 401 - let the AuthContext handle it
    // This prevents race conditions during login/logout
    if (error.response?.status === 401) {
      // Only clear token if it exists and we're not on the login page
      // The AuthContext will handle the redirect
      const isLoginRequest = error.config?.url?.includes("/admin/login");
      if (!isLoginRequest) {
        // Don't auto-redirect, let components handle auth state
        console.debug("Auth: 401 received, auth state will be updated");
      }
    }
    return Promise.reject(error);
  },
);

export default api;

/**
 * Helper to get error message from API response
 */
export const getErrorMessage = (error) => {
  if (error.response?.data?.error) {
    return error.response.data.error;
  }
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.message) {
    return error.message;
  }
  return "An unexpected error occurred";
};
