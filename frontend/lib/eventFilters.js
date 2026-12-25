/**
 * Parse a date-like value into a valid Date instance, or null if absent/invalid.
 */
export function parseValidDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const CLOSED_OR_INACTIVE_STATUSES = new Set([
  'draft',
  'completed',
  'closed',
  'cancelled',
  'archived',
  'ongoing',
]);

/**
 * Return true when an event currently has active registration open.
 */
export function isOpenForRegistration(event, now = new Date()) {
  if (!event) return false;
  if (event.isRegistrationOpen === false) return false;

  const status = String(event.status || '').toLowerCase();
  if (CLOSED_OR_INACTIVE_STATUSES.has(status)) {
    return false;
  }

  const eventEnd = parseValidDate(event.eventEnd);
  const regStart = parseValidDate(event.registrationStart);
  const regEnd = parseValidDate(event.registrationEnd);

  if (eventEnd && now > eventEnd) return false;
  if (regStart && now < regStart) return false;
  if (regEnd && now > regEnd) return false;

  if (status === 'registration') return true;
  if (event.isRegistrationOpen === true) return true;

  return Boolean(regStart && regEnd && now >= regStart && now <= regEnd);
}

/**
 * Filter predicate for the public Events page tabs.
 */
export function matchesEventFilter(event, activeFilter, now = new Date()) {
  if (!event) return false;
  if (activeFilter === 'all') return true;
  if (activeFilter === 'registration') return isOpenForRegistration(event, now);
  return event.status === activeFilter;
}
