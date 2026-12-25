package handlers

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/middleware"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
)

// ============================================================================
// TEAM DASHBOARD HANDLERS (ROUND 2)
// ============================================================================

// TeamDashboardResponse contains all dashboard data for a team
type TeamDashboardResponse struct {
	Team               *models.Team             `json:"team"`
	Points             *models.TeamPoints       `json:"points"`
	AssignedIssues     []models.Issue           `json:"assignedIssues"`
	Leaderboard        []map[string]interface{} `json:"leaderboard"`
	Rank               int                      `json:"rank"`
	QualifiedForRound3 bool                     `json:"qualifiedForRound3"`
	RoundStatuses      []models.TeamRoundStatus `json:"roundStatuses"`
	CurrentRound       int                      `json:"currentRound"`
}

// GetTeamDashboard returns all Round 2 data for a team
func (h *TeamHandler) GetTeamDashboard(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	// Get teamId from context
	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	ctx := r.Context()

	// Get event to determine current round and round configs
	event, err := models.GetEvent(ctx, eventID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	// Check if team is qualified for current round content display
	// Note: Round 1 is public, so we usually check for Round 2 eligibility for the main dashboard features
	isQualifiedForR2 := models.IsTeamQualifiedForRound(ctx, eventID, teamID, 2)

	// Get team info
	team, err := models.GetTeam(ctx, teamID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Team not found")
		return
	}

	// Get points
	points, _ := models.GetTeamPoints(ctx, eventID, teamID)

	// Get round statuses
	roundStatuses, _ := models.GetStatusesByTeam(ctx, eventID, teamID)

	// Get assigned issues - only if qualified for R2
	var issues []models.Issue
	if isQualifiedForR2 {
		issues, _ = models.GetTeamIssues(ctx, eventID, teamID)
	}

	// Determine which leaderboard to show based on current round
	var leaderboard []map[string]interface{}
	rank := 0

	// Find the round config for Round 1 (or current round if it's a quiz type)
	var quizRoundConfig *models.RoundConfig
	for i := range event.Rounds {
		if event.Rounds[i].RoundNumber == 1 && event.Rounds[i].Type == "quiz" {
			quizRoundConfig = &event.Rounds[i]
			break
		}
	}

	// For Round 1 quiz-based leaderboard
	if quizRoundConfig != nil && quizRoundConfig.QuizID != nil {
		lb, err := models.GetLeaderboard(ctx, *quizRoundConfig.QuizID, 100)
		if err == nil {
			for i, entry := range lb {
				entryRank := i + 1
				leaderboard = append(leaderboard, map[string]interface{}{
					"rank":        entryRank,
					"teamId":      entry.TeamID,
					"teamName":    entry.Team.TeamName,
					"collegeName": entry.Team.CollegeName,
					"totalPoints": entry.TotalScore,
				})
				if entry.TeamID == teamID {
					rank = entryRank
				}
			}
		}
	}

	// If we didn't find rank from quiz, fallback to issues leaderboard (Round 2+)
	if rank == 0 && isQualifiedForR2 {
		issuesLb, _ := models.GetRound2Leaderboard(ctx, eventID, 50)
		for _, entry := range issuesLb {
			if entry.TeamID == teamID {
				rank = entry.Rank
				break
			}
		}
	}

	// Check Round 3 qualification (fallback for legacy)
	qualifiedForRound3 := false
	if points != nil {
		qualifiedForRound3 = points.QualifiedForRound3
	}
	// Also check new system for Round 3
	for _, s := range roundStatuses {
		if s.RoundNumber == 2 && s.Status == models.RoundStatusQualified {
			qualifiedForRound3 = true
		}
	}

	// Limit leaderboard for response
	displayLeaderboard := leaderboard
	if len(displayLeaderboard) > 10 {
		displayLeaderboard = displayLeaderboard[:10]
	}

	respondSuccess(w, http.StatusOK, TeamDashboardResponse{
		Team:               team,
		Points:             points,
		AssignedIssues:     issues,
		Leaderboard:        displayLeaderboard,
		Rank:               rank,
		QualifiedForRound3: qualifiedForRound3,
		RoundStatuses:      roundStatuses,
		CurrentRound:       event.CurrentRound,
	}, "")
}

// UpdateMyTeam allows a team to update their own profile (name, leader, members)
func (h *TeamHandler) UpdateMyTeam(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	// Get teamId from context
	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	var req struct {
		TeamName    *string            `json:"teamName"`
		CollegeName *string            `json:"collegeName"`
		TeamLeader  *models.TeamLeader `json:"teamLeader"`
		Members     *[]models.Member   `json:"members"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	setFields := bson.M{
		"updatedAt": time.Now(),
	}

	if req.TeamName != nil {
		name := strings.TrimSpace(*req.TeamName)
		if name == "" || len(name) > 100 {
			respondError(w, http.StatusBadRequest, "Team name must be between 1 and 100 characters")
			return
		}
		setFields["teamName"] = name
	}

	if req.CollegeName != nil {
		college := strings.TrimSpace(*req.CollegeName)
		if college == "" || len(college) > 150 {
			respondError(w, http.StatusBadRequest, "College name must be between 1 and 150 characters")
			return
		}
		setFields["collegeName"] = college
	}

	if req.TeamLeader != nil {
		leader := *req.TeamLeader
		leader.Name = strings.TrimSpace(leader.Name)
		leader.Email = strings.TrimSpace(leader.Email)
		leader.PhoneNumber = strings.TrimSpace(leader.PhoneNumber)
		leader.Branch = strings.TrimSpace(leader.Branch)
		if leader.Name == "" {
			respondError(w, http.StatusBadRequest, "Team leader name is required")
			return
		}
		if leader.Email == "" || !strings.Contains(leader.Email, "@") {
			respondError(w, http.StatusBadRequest, "Valid team leader email is required")
			return
		}
		setFields["teamLeader"] = leader
	}

	if req.Members != nil {
		members := make([]models.Member, 0, len(*req.Members))
		for _, m := range *req.Members {
			m.Name = strings.TrimSpace(m.Name)
			m.Email = strings.TrimSpace(m.Email)
			m.PhoneNumber = strings.TrimSpace(m.PhoneNumber)
			m.Branch = strings.TrimSpace(m.Branch)
			if m.Name == "" {
				respondError(w, http.StatusBadRequest, "Member name cannot be empty")
				return
			}
			if m.Email != "" && !strings.Contains(m.Email, "@") {
				respondError(w, http.StatusBadRequest, "Invalid member email address")
				return
			}
			members = append(members, m)
		}
		setFields["members"] = members
	}

	if len(setFields) == 1 {
		respondError(w, http.StatusBadRequest, "No valid fields provided for update")
		return
	}

	ctx := r.Context()
	coll := config.GetCollection("teams")

	update := bson.M{
		"$set": setFields,
	}

	result, err := coll.UpdateOne(ctx, bson.M{"_id": teamID, "eventId": eventID}, update)
	if err != nil || result.MatchedCount == 0 {
		respondError(w, http.StatusInternalServerError, "Failed to update team profile")
		return
	}

	// Return updated team
	var team models.Team
	coll.FindOne(ctx, bson.M{"_id": teamID}).Decode(&team)

	respondSuccess(w, http.StatusOK, team, "Profile updated successfully")
}

// min returns the smaller of two ints
func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
