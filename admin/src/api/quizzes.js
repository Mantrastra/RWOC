import api from "./index";

/**
 * Quizzes API endpoints (event-scoped)
 * Handles quiz CRUD and result operations
 */
export const quizzesApi = {
  // Get all quizzes for an event (optional filters)
  getAll: (eventSlug, { mode, status } = {}) =>
    api.get(`/${eventSlug}/quiz`, { params: { mode, status } }),

  // Get single quiz
  getById: (eventSlug, quizId) => api.get(`/${eventSlug}/quiz/${quizId}`),

  // Get quiz by session code (for live quiz joining)
  getByCode: (eventSlug, code) => api.get(`/${eventSlug}/quiz/join/${code}`),

  // Create new quiz
  create: (eventSlug, data) => api.post(`/${eventSlug}/quiz`, data),

  // Update quiz
  update: (eventSlug, quizId, data) =>
    api.put(`/${eventSlug}/quiz/${quizId}`, data),

  // Delete quiz
  delete: (eventSlug, quizId) => api.delete(`/${eventSlug}/quiz/${quizId}`),

  // Duplicate quiz
  duplicate: (eventSlug, quizId) =>
    api.post(`/${eventSlug}/quiz/${quizId}/duplicate`),

  // Export quiz as JSON
  export: (eventSlug, quizId) => api.get(`/${eventSlug}/quiz/${quizId}/export`),

  // Import quiz from JSON
  import: (eventSlug, data) => api.post(`/${eventSlug}/quiz/import`, data),

  // Quiz results
  getResults: (eventSlug, quizId) =>
    api.get(`/${eventSlug}/quiz/${quizId}/results`),

  // Get team's answers
  getTeamAnswers: (eventSlug, quizId, teamId) =>
    api.get(`/${eventSlug}/quiz/${quizId}/team/${teamId}/answers`),

  // Toggle results publish status
  togglePublish: (eventSlug, quizId, published) =>
    api.put(`/${eventSlug}/quiz/${quizId}/publish`, { published }),

  // Update Result Score
  updateResultScore: (eventSlug, quizId, teamId, totalScore, correctAnswers) =>
    api.put(`/${eventSlug}/quiz/${quizId}/team/${teamId}/score`, {
      totalScore,
      correctAnswers,
    }),

  // Delete team result
  deleteResult: (eventSlug, quizId, teamId) =>
    api.delete(`/${eventSlug}/quiz/${quizId}/team/${teamId}`),

  // Promote teams to Round 2
  promoteTeams: (eventSlug, quizId, limit) =>
    api.post(`/${eventSlug}/quiz/${quizId}/qualify`, { quizId, limit }),

  // Update team's score manually
  updateTeamScore: (eventSlug, quizId, teamId, data) =>
    api.put(`/${eventSlug}/quiz/${quizId}/team/${teamId}/score`, data),

  // Get public leaderboard
  getLeaderboard: (eventSlug, quizId) =>
    api.get(`/${eventSlug}/quiz/${quizId}/leaderboard`),
};

export default quizzesApi;
