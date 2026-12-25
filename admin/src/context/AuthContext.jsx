import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { adminApi } from "../api/admin";
import { getErrorMessage } from "../api/index";

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [admin, setAdmin] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Derived state - check both token state AND admin object
  // During initial load, we check localStorage directly to avoid race conditions
  const isAuthenticated = !!token && !!admin;
  const isSuperAdmin = admin?.role === "super_admin";

  // Fetch current admin profile
  const fetchAdminProfile = useCallback(async () => {
    const storedToken = localStorage.getItem("token");
    console.log(
      "fetchAdminProfile - token:",
      storedToken ? "exists" : "missing",
    );

    if (!storedToken) {
      setLoading(false);
      setAdmin(null);
      setToken(null);
      return;
    }

    try {
      console.log("Fetching /admin/me...");
      const response = await adminApi.getMe();
      console.log("getMe response:", response.data);
      const adminData =
        response.data.data || response.data.admin || response.data;
      setAdmin(adminData);
      setError(null);
    } catch (err) {
      console.error("Failed to fetch admin profile:", err);
      console.error("Error status:", err.response?.status);
      console.error("Error data:", err.response?.data);
      // Token might be invalid, clear it
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        setToken(null);
        setAdmin(null);
      }
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // Load admin profile on mount if token exists
  useEffect(() => {
    const storedToken = localStorage.getItem("token");
    console.log("AuthContext mount - token exists:", !!storedToken);

    if (storedToken) {
      // Token exists, fetch profile
      fetchAdminProfile();
    } else {
      // No token, not authenticated
      setLoading(false);
    }
  }, [fetchAdminProfile]);

  // Login function
  const login = async (email, password) => {
    setLoading(true);
    setError(null);

    try {
      const response = await adminApi.login(email, password);
      const data = response.data;
      const newToken = data.token;
      const adminData = data.admin || data.data;

      if (!newToken) {
        throw new Error("No token received from server");
      }

      // Store token FIRST in localStorage so axios interceptor can use it
      localStorage.setItem("token", newToken);

      // Update state in a single batch-friendly way
      // Keep loading true during state updates to prevent premature auth checks
      setToken(newToken);
      setAdmin(adminData);

      // Use setTimeout to ensure state is propagated before setting loading false
      // This prevents race conditions with ProtectedRoute auth checks
      setTimeout(() => {
        setLoading(false);
      }, 50);

      return { success: true };
    } catch (err) {
      const status = err.response?.status;
      let message;
      if (status === 503) {
        message = "Login service is temporarily unavailable. Please try again.";
      } else if (status === 401) {
        message =
          err.response?.data?.error ||
          err.response?.data?.message ||
          "Invalid credentials. Please check your email and password.";
      } else {
        message = getErrorMessage(err);
      }
      setError(message);
      setLoading(false);
      return { success: false, error: message, status };
    }
  };

  // Logout function
  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("selectedEvent");
    setToken(null);
    setAdmin(null);
    setError(null);
  }, []);

  // Update admin profile
  const updateProfile = async (data) => {
    try {
      const response = await adminApi.updateMe(data);
      setAdmin(response.data.admin || response.data.data);
      return { success: true };
    } catch (err) {
      const message = getErrorMessage(err);
      return { success: false, error: message };
    }
  };

  // Refresh admin profile
  const refreshProfile = () => {
    return fetchAdminProfile();
  };

  const value = {
    // State
    admin,
    token,
    loading,
    error,

    // Derived state
    isAuthenticated,
    isSuperAdmin,

    // For backwards compatibility
    isAdmin: isAuthenticated,

    // Actions
    login,
    logout,
    updateProfile,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthContext;
