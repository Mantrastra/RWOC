/**
 * Normalizes a search value or query string for case-insensitive matching.
 * Safely handles null, undefined, and non-string values (e.g., numeric Team IDs).
 */
export function normalizeSearchValue(value) {
  return String(value ?? "").trim().toLowerCase();
}

/**
 * Returns true if the team matches the search query across:
 * - teamName
 * - teamId (string or number)
 * - teamLeader.email
 */
export function matchesTeamSearch(team, searchTerm) {
  const normalizedQuery = normalizeSearchValue(searchTerm);
  if (!normalizedQuery) {
    return true;
  }

  if (!team || typeof team !== "object") {
    return false;
  }

  const teamName = normalizeSearchValue(team.teamName);
  const teamId = normalizeSearchValue(team.teamId);
  const leaderEmail = normalizeSearchValue(team.teamLeader?.email);

  return (
    teamName.includes(normalizedQuery) ||
    teamId.includes(normalizedQuery) ||
    leaderEmail.includes(normalizedQuery)
  );
}

/**
 * Filters a list of teams (or items wrapping a team via getTeam) by search term.
 */
export function filterTeamsBySearch(items, searchTerm, getTeam = (item) => item) {
  if (!Array.isArray(items)) {
    return [];
  }

  const normalizedQuery = normalizeSearchValue(searchTerm);
  if (!normalizedQuery) {
    return items;
  }

  return items.filter((item) => matchesTeamSearch(getTeam(item), normalizedQuery));
}

