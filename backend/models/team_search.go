package models

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// NormalizeTeamSearchQuery trims leading/trailing whitespace and lowercases the query.
func NormalizeTeamSearchQuery(raw string) string {
	return strings.ToLower(strings.TrimSpace(raw))
}

// BuildTeamSearchFilter builds a MongoDB filter scoped to eventID.
// When rawSearch is empty or whitespace-only, it returns only the eventId filter.
// Otherwise it matches teamName, teamId (even when stored as a number), and teamLeader.email case-insensitively.
func BuildTeamSearchFilter(eventID primitive.ObjectID, rawSearch string) bson.M {
	query := NormalizeTeamSearchQuery(rawSearch)
	if query == "" {
		return bson.M{"eventId": eventID}
	}

	escaped := regexp.QuoteMeta(query)
	return bson.M{
		"eventId": eventID,
		"$or": []bson.M{
			{"teamName": bson.M{"$regex": escaped, "$options": "i"}},
			{
				"$expr": bson.M{
					"$regexMatch": bson.M{
						"input": bson.M{
							"$toString": bson.M{
								"$ifNull": []interface{}{"$teamId", ""},
							},
						},
						"regex":   escaped,
						"options": "i",
					},
				},
			},
			{"teamLeader.email": bson.M{"$regex": escaped, "$options": "i"}},
		},
	}
}

func formatTeamID(value interface{}) string {
	switch v := value.(type) {
	case nil:
		return ""
	case string:
		return v
	case float32:
		return strconv.FormatFloat(float64(v), 'f', -1, 64)
	case float64:
		return strconv.FormatFloat(v, 'f', -1, 64)
	case primitive.ObjectID:
		return v.Hex()
	default:
		return fmt.Sprint(v)
	}
}

// MatchesTeamSearch checks whether a team matches rawSearch across teamName, teamId, and leaderEmail.
func MatchesTeamSearch(teamName string, teamID interface{}, leaderEmail string, rawSearch string) bool {
	query := NormalizeTeamSearchQuery(rawSearch)
	if query == "" {
		return true
	}

	normalizedName := NormalizeTeamSearchQuery(teamName)
	normalizedID := NormalizeTeamSearchQuery(formatTeamID(teamID))
	normalizedEmail := NormalizeTeamSearchQuery(leaderEmail)

	return strings.Contains(normalizedName, query) ||
		strings.Contains(normalizedID, query) ||
		strings.Contains(normalizedEmail, query)
}

// FilterRoundTeamsBySearch filters round-team aggregation documents by teamName, teamId, or teamLeader.email.
func FilterRoundTeamsBySearch(teams []primitive.M, rawSearch string) []primitive.M {
	query := NormalizeTeamSearchQuery(rawSearch)
	if query == "" {
		return teams
	}

	filtered := []primitive.M{}
	for _, entry := range teams {
		teamDoc, ok := entry["team"].(bson.M)
		if !ok {
			continue
		}

		teamName, _ := teamDoc["teamName"].(string)
		teamID := teamDoc["teamId"]
		leaderEmail := ""
		if leaderDoc, ok := teamDoc["teamLeader"].(bson.M); ok {
			leaderEmail, _ = leaderDoc["email"].(string)
		}

		if MatchesTeamSearch(teamName, teamID, leaderEmail, query) {
			filtered = append(filtered, entry)
		}
	}

	return filtered
}

