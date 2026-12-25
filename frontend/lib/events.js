import api from './api';

/**
 * Events API endpoints
 * Handles event CRUD and discovery operations
 */
export const eventsApi = {
  // Get all events (public sees published only)
  getAll: (config = {}) => api.get('/events', config),

  // Get single event by ID
  getById: id => api.get(`/events/${id}`),

  // Get event by slug (via event-scoped endpoint)
  getBySlug: slug => api.get(`/${slug}`),

  // Create event (admin only)
  create: data => api.post('/events', data),

  // Update event (admin only)
  update: (id, data) => api.put(`/events/${id}`, data),

  // Delete event (admin only)
  delete: id => api.delete(`/events/${id}`),
};

export default eventsApi;
