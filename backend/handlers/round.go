package handlers

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/middleware"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

// RoundHandler handles round-related operations
type RoundHandler struct{}

// NewRoundHandler creates a new RoundHandler
func NewRoundHandler() *RoundHandler {
	return &RoundHandler{}
}

// GetRounds returns all rounds for an event with team counts
func (h *RoundHandler) GetRounds(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()

	// Get event to retrieve round configs
	event, err := models.GetEvent(ctx, eventID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	// Build response with round details and team counts
	var rounds []map[string]interface{}
	for _, rc := range event.Rounds {
		summary, _ := models.GetRoundSummary(ctx, eventID, rc.RoundNumber)

		rounds = append(rounds, map[string]interface{}{
			"roundNumber": rc.RoundNumber,
			"name":        rc.Name,
			"type":        rc.Type,
			"quizId":      rc.QuizID,
			"startDate":   rc.StartDate,
			"endDate":     rc.EndDate,
			"qualifyTop":  rc.QualifyTop,
			"teamCounts":  summary,
		})
	}

	if rounds == nil {
		rounds = []map[string]interface{}{}
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"rounds":       rounds,
		"currentRound": event.CurrentRound,
	}, "")
}

// GetTeamsByRound returns teams for a specific round with optional status filter
func (h *RoundHandler) GetTeamsByRound(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	roundNumStr := chi.URLParam(r, "roundNum")
	roundNum, err := strconv.Atoi(roundNumStr)
	if err != nil || roundNum < 1 {
		respondError(w, http.StatusBadRequest, "Invalid round number")
		return
	}

	ctx := r.Context()

	// Optional status filter
	var statusFilter *models.RoundStatus
	if statusStr := r.URL.Query().Get("status"); statusStr != "" {
		status := models.RoundStatus(statusStr)
		statusFilter = &status
	}

	// Get event to check round config
	event, err := models.GetEvent(ctx, eventID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	// Find round config
	var roundConfig *models.RoundConfig
	for i := range event.Rounds {
		if event.Rounds[i].RoundNumber == roundNum {
			roundConfig = &event.Rounds[i]
			break
		}
	}

	// For quiz-type rounds, get ranks from quiz results
	if roundConfig != nil && roundConfig.Type == "quiz" && roundConfig.QuizID != nil {
		// Get quiz results sorted by score
		quizResults, err := models.GetLeaderboard(ctx, *roundConfig.QuizID, 1000)
		if err != nil {
			respondError(w, http.StatusInternalServerError, "Failed to fetch quiz results")
			return
		}

		// Build a map of teamID -> rank and score from quiz results
		teamRanks := make(map[string]int)
		teamScores := make(map[string]int)
		for i, result := range quizResults {
			teamRanks[result.TeamID.Hex()] = i + 1
			teamScores[result.TeamID.Hex()] = result.TotalScore
		}

		// Get team round statuses
		teams, err := models.GetTeamsByRoundWithDetails(ctx, eventID, roundNum, statusFilter)
		if err != nil {
			respondError(w, http.StatusInternalServerError, "Failed to fetch teams")
			return
		}

		// Enrich with ranks from quiz results
		for i := range teams {
			teamIDHex := ""
			if tid, ok := teams[i]["teamId"].(primitive.ObjectID); ok {
				teamIDHex = tid.Hex()
			}
			if rank, ok := teamRanks[teamIDHex]; ok {
				teams[i]["rank"] = rank
			}
			if score, ok := teamScores[teamIDHex]; ok {
				teams[i]["score"] = score
			}
		}

		// Sort by rank
		sortTeamsByRank(teams)

		if teams == nil {
			teams = []primitive.M{}
		}
		respondSuccess(w, http.StatusOK, teams, "")
		return
	}

	// For non-quiz rounds, use existing logic
	teams, err := models.GetTeamsByRoundWithDetails(ctx, eventID, roundNum, statusFilter)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch teams")
		return
	}

	if teams == nil {
		teams = []primitive.M{}
	}

	respondSuccess(w, http.StatusOK, teams, "")
}

// sortTeamsByRank sorts teams slice by rank field
func sortTeamsByRank(teams []primitive.M) {
	for i := 0; i < len(teams)-1; i++ {
		for j := i + 1; j < len(teams); j++ {
			rankI, _ := teams[i]["rank"].(int)
			rankJ, _ := teams[j]["rank"].(int)
			if rankI == 0 {
				rankI = 9999
			}
			if rankJ == 0 {
				rankJ = 9999
			}
			if rankI > rankJ {
				teams[i], teams[j] = teams[j], teams[i]
			}
		}
	}
}

// CloseRound finalizes a round and qualifies top teams for next round
func (h *RoundHandler) CloseRound(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	roundNumStr := chi.URLParam(r, "roundNum")
	roundNum, err := strconv.Atoi(roundNumStr)
	if err != nil || roundNum < 1 {
		respondError(w, http.StatusBadRequest, "Invalid round number")
		return
	}

	ctx := r.Context()

	// Get the round config to determine qualifyTop
	event, err := models.GetEvent(ctx, eventID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	var roundConfig *models.RoundConfig
	for _, rc := range event.Rounds {
		if rc.RoundNumber == roundNum {
			roundConfig = &rc
			break
		}
	}

	if roundConfig == nil {
		respondError(w, http.StatusNotFound, "Round configuration not found")
		return
	}

	// Allow override via request body
	var reqBody struct {
		Limit int `json:"limit"`
	}
	json.NewDecoder(r.Body).Decode(&reqBody)

	limit := roundConfig.QualifyTop
	if reqBody.Limit > 0 {
		limit = reqBody.Limit
	}
	if limit <= 0 {
		respondError(w, http.StatusBadRequest, "No qualification limit specified")
		return
	}

	// Start transaction for atomic qualification and round advancement
	session, err := config.MongoDB.Client().StartSession()
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to start database session")
		return
	}
	defer session.EndSession(ctx)

	var qualified int

	_, err = session.WithTransaction(ctx, func(sessCtx mongo.SessionContext) (interface{}, error) {
		// Qualify teams
		q, err := models.QualifyTeamsForNextRound(sessCtx, eventID, roundNum, limit)
		if err != nil {
			return nil, err
		}
		qualified = q

		// Advance event's current round to the next round
		// roundNum is the round being closed, so next round is roundNum + 1
		if err := models.AdvanceToNextRound(sessCtx, eventID, roundNum); err != nil {
			return nil, err
		}

		return nil, nil
	})

	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to close round: "+err.Error())
		return
	}

	// Auto-publish quiz results when closing a quiz round
	if roundConfig.Type == "quiz" && roundConfig.QuizID != nil && !roundConfig.QuizID.IsZero() {
		quizColl := config.GetCollection(models.GetQuizCollectionName())
		_, updateErr := quizColl.UpdateOne(ctx, bson.M{"_id": *roundConfig.QuizID}, bson.M{
			"$set": bson.M{"resultsPublished": true, "updatedAt": time.Now()},
		})
		if updateErr != nil {
			// Log but don't fail the request - round is already closed
			slog.Error("Failed to auto-publish quiz results", "quizId", roundConfig.QuizID.Hex(), "error", updateErr)
		}
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"qualified": qualified,
		"fromRound": roundNum,
		"toRound":   roundNum + 1,
		"limitUsed": limit,
	}, "Round closed and teams qualified")
}

// errTeamEliminated indicates an attempt to promote an already-eliminated team
var errTeamEliminated = errors.New("eliminated teams cannot be promoted")

// PromoteTeam manually promotes a team to the next round
func (h *RoundHandler) PromoteTeam(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	roundNumStr := chi.URLParam(r, "roundNum")
	roundNum, err := strconv.Atoi(roundNumStr)
	if err != nil || roundNum < 1 {
		respondError(w, http.StatusBadRequest, "Invalid round number")
		return
	}

	teamIDStr := chi.URLParam(r, "teamId")
	teamID, err := primitive.ObjectIDFromHex(teamIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid team ID")
		return
	}

	var req struct {
		Notes string `json:"notes"`
	}
	json.NewDecoder(r.Body).Decode(&req)

	// Get admin ID
	adminClaims := r.Context().Value("adminClaims").(*models.AdminClaims)

	// Use transaction to ensure both operations succeed or fail together
	client := config.MongoDB.Client()
	session, err := client.StartSession()
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to start database session")
		return
	}
	defer session.EndSession(r.Context())

	callback := func(sessCtx mongo.SessionContext) (interface{}, error) {
		// Reject promotion if the team is already eliminated in this round
		status, err := models.GetTeamRoundStatus(sessCtx, eventID, teamID, roundNum)
		if err != nil && !errors.Is(err, mongo.ErrNoDocuments) {
			return nil, err
		}
		if err == nil && status.Status == models.RoundStatusEliminated {
			return nil, errTeamEliminated
		}
		// Promote the team (Round N)
		if err := models.ManuallyPromoteTeam(sessCtx, eventID, teamID, adminClaims.AdminID, roundNum, req.Notes); err != nil {
			return nil, err
		}

		// Also create eligible status for next round (Round N+1)
		// If this fails, the promotion above will be rolled back
		if err := models.CreateTeamRoundStatus(sessCtx, eventID, teamID, roundNum+1, models.RoundStatusEligible); err != nil {
			return nil, err
		}

		return nil, nil
	}

	if _, err := session.WithTransaction(r.Context(), callback); err != nil {
		if errors.Is(err, errTeamEliminated) {
			respondError(w, http.StatusConflict, "Eliminated teams cannot be promoted")
			return
		}
		respondError(w, http.StatusInternalServerError, "Failed to promote team: "+err.Error())
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Team promoted successfully")
}

// EliminateTeam manually eliminates a team from a round
func (h *RoundHandler) EliminateTeam(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	roundNumStr := chi.URLParam(r, "roundNum")
	roundNum, err := strconv.Atoi(roundNumStr)
	if err != nil || roundNum < 1 {
		respondError(w, http.StatusBadRequest, "Invalid round number")
		return
	}

	teamIDStr := chi.URLParam(r, "teamId")
	teamID, err := primitive.ObjectIDFromHex(teamIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid team ID")
		return
	}

	var req struct {
		Notes string `json:"notes"`
	}
	json.NewDecoder(r.Body).Decode(&req)

	// Get admin ID
	adminClaims := r.Context().Value("adminClaims").(*models.AdminClaims)

	err = models.ManuallyEliminateTeam(r.Context(), eventID, teamID, adminClaims.AdminID, roundNum, req.Notes)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to eliminate team")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Team eliminated successfully")
}

// LinkQuizToRound links a quiz to a specific round
func (h *RoundHandler) LinkQuizToRound(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	roundNumStr := chi.URLParam(r, "roundNum")
	roundNum, err := strconv.Atoi(roundNumStr)
	if err != nil || roundNum < 1 {
		respondError(w, http.StatusBadRequest, "Invalid round number")
		return
	}

	var req struct {
		QuizID string `json:"quizId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	var quizID primitive.ObjectID
	if req.QuizID != "" {
		id, err := primitive.ObjectIDFromHex(req.QuizID)
		if err != nil {
			respondError(w, http.StatusBadRequest, "Invalid quiz ID")
			return
		}
		quizID = id
	}

	ctx := r.Context()

	// Get current event
	event, err := models.GetEvent(ctx, eventID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	// Update the round config
	updated := false
	roundIdx := -1
	for i := range event.Rounds {
		if event.Rounds[i].RoundNumber == roundNum {
			if quizID.IsZero() {
				event.Rounds[i].QuizID = nil
			} else {
				event.Rounds[i].QuizID = &quizID
			}
			updated = true
			roundIdx = i
			break
		}
	}

	if !updated {
		respondError(w, http.StatusNotFound, "Round not found in event configuration")
		return
	}

	// Save updated rounds
	err = models.UpdateEvent(ctx, eventID, bson.M{"rounds": event.Rounds})
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to update event")
		return
	}

	// Also update the quiz's roundNumber field
	quizColl := config.GetCollection(models.GetQuizCollectionName())

	// 1. Clear roundNumber and dates from any quiz in this event that previously had this roundNumber
	quizColl.UpdateMany(ctx,
		bson.M{"eventId": eventID, "roundNumber": roundNum},
		bson.M{"$unset": bson.M{"roundNumber": "", "scheduledAt": "", "endedAt": ""}},
	)

	// 2. Set roundNumber and sync dates on the newly linked quiz (if any)
	if !quizID.IsZero() {
		// Check if the quiz exists and sync round dates
		var quiz models.Quiz
		if err := quizColl.FindOne(ctx, bson.M{"_id": quizID}).Decode(&quiz); err == nil {
			// Sync round dates to quiz
			update := bson.M{"roundNumber": roundNum}
			unset := bson.M{}
			if roundIdx >= 0 {
				if event.Rounds[roundIdx].StartDate != nil {
					update["scheduledAt"] = event.Rounds[roundIdx].StartDate
				} else {
					unset["scheduledAt"] = ""
				}
				if event.Rounds[roundIdx].EndDate != nil {
					update["endedAt"] = event.Rounds[roundIdx].EndDate
				} else {
					unset["endedAt"] = ""
				}
			}

			updateOp := bson.M{"$set": update}
			if len(unset) > 0 {
				updateOp["$unset"] = unset
			}
			quizColl.UpdateOne(ctx, bson.M{"_id": quizID}, updateOp)

			if quiz.Status == models.QuizStatusActive || quiz.Status == models.QuizStatusLive {
				// Set currentRound to this round number if not already set
				models.SetCurrentRound(ctx, eventID, roundNum)
			}
		}
	}

	respondSuccess(w, http.StatusOK, nil, "Quiz linked to round successfully")
}

// SetCurrentRound allows admin to manually set the event's current round
func (h *RoundHandler) SetCurrentRound(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var req struct {
		RoundNumber int `json:"roundNumber"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.RoundNumber < 0 {
		respondError(w, http.StatusBadRequest, "Round number must be 0 or greater")
		return
	}

	ctx := r.Context()

	// Update the event's currentRound directly (allow any value including 0)
	if err := models.UpdateEvent(ctx, eventID, bson.M{"currentRound": req.RoundNumber}); err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to update current round")
		return
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"currentRound": req.RoundNumber,
	}, "Current round updated successfully")
}
