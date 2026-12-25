/**
 * Creates a synchronous, in-memory submission guard to prevent duplicate
 * submissions from rapid clicks, overlapping async requests, or timer triggers.
 *
 * - Call tryStart() synchronously before starting the request.
 * - Call markCompleted() on success or duplicate (409 / already submitted) so
 *   further attempts for the same logical submission stay blocked.
 * - Call release() on transient failures (network / 5xx) so the user can retry.
 * - Call reset() when moving to a new quiz or live question.
 */
export function createSubmissionGuard() {
  let inFlight = false;
  let completed = false;

  return {
    tryStart() {
      if (inFlight || completed) {
        return false;
      }
      inFlight = true;
      return true;
    },
    markCompleted() {
      inFlight = false;
      completed = true;
    },
    release() {
      inFlight = false;
    },
    reset() {
      inFlight = false;
      completed = false;
    },
    isLocked() {
      return inFlight || completed;
    },
    isCompleted() {
      return completed;
    },
  };
}

/**
 * Returns true if an HTTP or WebSocket error indicates a duplicate submission.
 */
export function isDuplicateSubmissionError(err) {
  if (!err) return false;
  if (err.response?.status === 409) return true;
  const message = String(err.response?.data?.error || err.message || "").toLowerCase();
  return message.includes("already attempted") || message.includes("already submitted");
}

