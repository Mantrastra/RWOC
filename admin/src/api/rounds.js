import api from "./index";

/**
 * Rounds API endpoints (event-scoped)
 * Handles round management, team qualification, and quiz linking
 */
export const roundsApi = {
  // Get all rounds for an event with team counts
  getAll: (eventSlug) => api.get(`/${eventSlug}/rounds`),

  // Get teams in a specific round with optional status and search filters
  getTeams: (eventSlug, roundNum, status, search) => {
    const params = {};
    if (status) params.status = status;
    const trimmedSearch = typeof search === "string" ? search.trim() : "";
    if (trimmedSearch) params.search = trimmedSearch;
    return api.get(`/${eventSlug}/rounds/${roundNum}/teams`, { params });
  },

  // Close a round and qualify top N teams
  closeRound: (eventSlug, roundNum, limit) =>
    api.post(`/${eventSlug}/rounds/${roundNum}/close`, { limit }),

  // Manually promote a team to the next round
  promoteTeam: (eventSlug, roundNum, teamId) =>
    api.post(`/${eventSlug}/rounds/${roundNum}/teams/${teamId}/promote`),

  // Manually eliminate a team from a round
  eliminateTeam: (eventSlug, roundNum, teamId) =>
    api.post(`/${eventSlug}/rounds/${roundNum}/teams/${teamId}/eliminate`),

  // Link a quiz to a specific round
  linkQuiz: (eventSlug, roundNum, quizId) =>
    api.put(`/${eventSlug}/rounds/${roundNum}/quiz`, { quizId }),
};

export default roundsApi;
