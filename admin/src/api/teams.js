import api from "./index";

/**
 * Teams API endpoints (event-scoped)
 * All team operations require an event slug
 */
export const teamsApi = {
  // Get all teams for an event (optionally filtered by search query)
  getAll: (eventSlug, search) => {
    const trimmedSearch = typeof search === "string" ? search.trim() : "";
    return api.get(
      `/${eventSlug}/teams`,
      trimmedSearch ? { params: { search: trimmedSearch } } : undefined
    );
  },

  // Toggle team active status
  toggleStatus: (eventSlug, teamId, isActive) =>
    api.put(`/${eventSlug}/teams/${teamId}/status`, { isActive }),

  // Reset team password (sends email)
  resetPassword: (eventSlug, teamId) =>
    api.post(`/${eventSlug}/teams/${teamId}/reset-password`),

  // Export teams as CSV
  exportTeams: (eventSlug) =>
    api.get(`/${eventSlug}/teams/export`, { responseType: "blob" }),

  // Import teams from CSV
  importTeams: (eventSlug, file) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post(`/${eventSlug}/teams/import`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  // Update team
  update: (eventSlug, teamId, data) =>
    api.put(`/${eventSlug}/teams/${teamId}`, data),

  // Delete team
  delete: (eventSlug, teamId) => api.delete(`/${eventSlug}/teams/${teamId}`),

  // Get team dashboard (team view)
  getTeamDashboard: (eventSlug) => api.get(`/${eventSlug}/team-dashboard`),
};

export default teamsApi;
