import api from './api';

/**
 * Quiz API endpoints (event-scoped)
 * Handles quiz listing, joining, and submission
 */
export const quizzesApi = {
  // Get list of quizzes for event
  getAll: (eventSlug, category = "All") => api.get(`/${eventSlug}/quiz`, { params: category === "All" ? {} : { category } }),

  // Get single quiz by ID
  getById: (eventSlug, id) => api.get(`/${eventSlug}/quiz/${id}`),

  // Join quiz by session code
  joinByCode: (eventSlug, code) => api.get(`/${eventSlug}/quiz/join/${code}`),

  // Submit quiz answers
  submit: (eventSlug, quizId, answers) => {
    // Get teamId from localStorage safely
    let teamId = '';
    if (typeof window !== 'undefined') {
      try {
        const team = JSON.parse(localStorage.getItem('team') || '{}');
        teamId = team._id || team.id || '';
      } catch {
        teamId = '';
      }
    }

    return api.post(`/${eventSlug}/quiz/${quizId}/submit`, {
      answers,
      teamId,
    });
  },

  // Get quiz leaderboard (public)
  getLeaderboard: (eventSlug, quizId) =>
    api.get(`/${eventSlug}/quiz/${quizId}/leaderboard`),

  // Admin: Create quiz
  create: (eventSlug, data) => api.post(`/${eventSlug}/quiz`, data),

  // Admin: Update quiz
  update: (eventSlug, quizId, data) =>
    api.put(`/${eventSlug}/quiz/${quizId}`, data),

  // Admin: Delete quiz
  delete: (eventSlug, quizId) => api.delete(`/${eventSlug}/quiz/${quizId}`),

  // Admin: Get quiz results
  getResults: (eventSlug, quizId) =>
    api.get(`/${eventSlug}/quiz/${quizId}/results`),

  // Admin: Get team answers
  getTeamAnswers: (eventSlug, quizId, teamId) =>
    api.get(`/${eventSlug}/quiz/${quizId}/team/${teamId}/answers`),

  // Admin: Toggle results publish
  togglePublish: (eventSlug, quizId) =>
    api.put(`/${eventSlug}/quiz/${quizId}/publish`),

  // Admin: Update team score
  updateScore: (eventSlug, quizId, teamId, score) =>
    api.put(`/${eventSlug}/quiz/${quizId}/team/${teamId}/score`, { score }),
};

export default quizzesApi;
