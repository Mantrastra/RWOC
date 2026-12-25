'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getErrorMessage } from '../lib/api';
import { teamsApi } from '../lib/teams';

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [team, setTeam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Load saved team from localStorage on mount
  useEffect(() => {
    const savedTeam = localStorage.getItem('team');
    const savedToken = localStorage.getItem('teamToken');

    if (savedTeam && savedToken) {
      try {
        setTeam(JSON.parse(savedTeam));
      } catch (e) {
        // Invalid saved data, clear it
        localStorage.removeItem('team');
        localStorage.removeItem('teamToken');
      }
    }
    setLoading(false);
  }, []);

  // Login function (event-scoped)
  const login = useCallback(async (eventSlug, credentials) => {
    setLoading(true);
    setError(null);

    try {
      const response = await teamsApi.login(eventSlug, credentials);
      const { token, team: teamData } = response.data.data || response.data;

      // Store in localStorage
      localStorage.setItem('teamToken', token);
      localStorage.setItem('team', JSON.stringify(teamData));
      localStorage.setItem('currentEventSlug', eventSlug);

      setTeam(teamData);
      return { success: true, data: teamData };
    } catch (err) {
      const status = err.response?.status;
      let errorMessage;
      if (status === 503) {
        errorMessage = 'Login service is temporarily unavailable. Please try again.';
      } else if (status === 401) {
        errorMessage =
          err.response?.data?.error ||
          err.response?.data?.message ||
          'Invalid credentials. Please check your Team ID and password.';
      } else {
        errorMessage = getErrorMessage(err);
      }
      setError(errorMessage);
      return { success: false, error: errorMessage, status };
    } finally {
      setLoading(false);
    }
  }, []);

  // Update team profile in state + storage (client-side)
  const updateTeam = useCallback((teamData) => {
    if (teamData) {
      localStorage.setItem('team', JSON.stringify(teamData));
    } else {
      localStorage.removeItem('team');
    }
    setTeam(teamData);
  }, []);

  // Legacy login function for backward compatibility
  const loginTeam = useCallback(async (teamId, password) => {
    const eventSlug = localStorage.getItem('currentEventSlug') || 'rwoc';
    return login(eventSlug, { teamId, password });
  }, [login]);

  // Register function (event-scoped)
  const register = useCallback(async (eventSlug, teamData) => {
    setLoading(true);
    setError(null);

    try {
      const response = await teamsApi.register(eventSlug, teamData);
      const result = response.data.data || response.data;
      return { success: true, data: result };
    } catch (err) {
      const status = err.response?.status;
      let errorMessage;
      if (status === 503) {
        errorMessage = 'Login service is temporarily unavailable. Please try again.';
      } else if (status === 401) {
        errorMessage =
          err.response?.data?.error ||
          err.response?.data?.message ||
          'Invalid credentials. Please check your Team ID and password.';
      } else {
        errorMessage = getErrorMessage(err);
      }
      setError(errorMessage);
      return { success: false, error: errorMessage, status };
    } finally {
      setLoading(false);
    }
  }, []);

  // Legacy register function for backward compatibility
  const registerTeam = useCallback(async (teamData) => {
    const eventSlug = localStorage.getItem('currentEventSlug') || 'rwoc';
    return register(eventSlug, teamData);
  }, [register]);

  // Logout function
  const logout = useCallback(() => {
    localStorage.removeItem('teamToken');
    localStorage.removeItem('team');
    localStorage.removeItem('currentEventSlug');
    setTeam(null);
    setError(null);
  }, []);

  // Check if authenticated
  const isAuthenticated = !!team;

  const value = {
    team,
    loading,
    error,
    isAuthenticated,
    login,
    updateTeam,
    loginTeam, // backward compatibility
    register,
    registerTeam, // backward compatibility
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
