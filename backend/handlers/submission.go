package handlers

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/middleware"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// ============================================================================
// SUBMISSION HANDLERS (ROUND 3)
// ============================================================================

// CreateSubmission creates a new documentation submission
func (h *SubmissionHandler) CreateSubmission(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	// Get teamId from context (if authenticated as team)
	teamID, _ := middleware.GetTeamIDFromContext(r.Context())

	var sub models.Submission
	if err := json.NewDecoder(r.Body).Decode(&sub); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Set IDs from context
	sub.EventID = eventID
	if !teamID.IsZero() {
		sub.TeamID = teamID
	}

	if sub.TeamID.IsZero() {
		respondError(w, http.StatusBadRequest, "teamId is required")
		return
	}

	ctx := r.Context()

	// Verify team is qualified for Round 3
	if !models.IsTeamQualifiedForRound(ctx, sub.EventID, sub.TeamID, 3) {
		respondError(w, http.StatusForbidden, "Team not qualified for Round 3")
		return
	}

	// Check if submission already exists
	existing, _ := models.GetTeamSubmission(ctx, sub.EventID, sub.TeamID)
	if existing != nil {
		respondError(w, http.StatusConflict, "Submission already exists. Use PUT to update.")
		return
	}

	if err := models.CreateSubmission(ctx, &sub); err != nil {
		slog.Error("Submission creation failed", "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to create submission")
		return
	}

	respondSuccess(w, http.StatusCreated, sub, "Submission created successfully")
}

// GetSubmissionByID returns a submission by ID (scoped to authenticated team and event)
func (h *SubmissionHandler) GetSubmissionByID(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok || teamID.IsZero() {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid submission ID")
		return
	}

	sub, err := models.GetSubmission(r.Context(), id)
	if err != nil {
		respondError(w, http.StatusNotFound, "Submission not found")
		return
	}

	if sub.EventID != eventID || sub.TeamID != teamID {
		respondError(w, http.StatusForbidden, "Not authorized to access this submission")
		return
	}

	respondSuccess(w, http.StatusOK, sub, "")
}

// GetTeamSubmission returns the authenticated team's submission for an event
func (h *SubmissionHandler) GetTeamSubmission(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok || teamID.IsZero() {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	if teamIDStr := r.URL.Query().Get("teamId"); teamIDStr != "" {
		requestedID, err := primitive.ObjectIDFromHex(teamIDStr)
		if err != nil {
			respondError(w, http.StatusBadRequest, "Invalid teamId")
			return
		}
		if requestedID != teamID {
			respondError(w, http.StatusForbidden, "Not authorized to view another team's submission")
			return
		}
	}

	sub, err := models.GetTeamSubmission(r.Context(), eventID, teamID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Submission not found")
		return
	}

	respondSuccess(w, http.StatusOK, sub, "")
}

// UpdateSubmission updates a submission's content (owner only)
func (h *SubmissionHandler) UpdateSubmissionHandler(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok || teamID.IsZero() {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid submission ID")
		return
	}

	sub, err := models.GetSubmission(r.Context(), id)
	if err != nil {
		respondError(w, http.StatusNotFound, "Submission not found")
		return
	}

	if sub.EventID != eventID || sub.TeamID != teamID {
		respondError(w, http.StatusForbidden, "Not authorized to modify this submission")
		return
	}

	var update map[string]interface{}
	if err := json.NewDecoder(r.Body).Decode(&update); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Only allow certain fields to be updated
	allowed := map[string]bool{
		"title":         true,
		"fileUrl":       true,
		"fileType":      true,
		"content":       true,
		"issuesCovered": true,
	}

	filtered := make(map[string]interface{})
	for k, v := range update {
		if allowed[k] {
			filtered[k] = v
		}
	}

	if err := models.UpdateSubmission(r.Context(), id, filtered); err != nil {
		slog.Error("Submission update failed", "id", id, "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to update submission")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Submission updated")
}

// SubmitForReview marks a submission as pending review (owner only)
func (h *SubmissionHandler) SubmitForReviewHandler(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok || teamID.IsZero() {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid submission ID")
		return
	}

	sub, err := models.GetSubmission(r.Context(), id)
	if err != nil {
		respondError(w, http.StatusNotFound, "Submission not found")
		return
	}

	if sub.EventID != eventID || sub.TeamID != teamID {
		respondError(w, http.StatusForbidden, "Not authorized to submit this submission")
		return
	}

	if err := models.SubmitForReview(r.Context(), id); err != nil {
		slog.Error("Submission for review failed", "id", id, "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to submit for review")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Submission sent for review")
}

// ReviewSubmission evaluates a submission (admin only)
func (h *SubmissionHandler) ReviewSubmissionHandler(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid submission ID")
		return
	}

	var req struct {
		Score    int                        `json:"score"`
		Feedback string                     `json:"feedback"`
		Criteria *models.EvaluationCriteria `json:"criteria"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Validate score
	if req.Score < 0 || req.Score > 100 {
		respondError(w, http.StatusBadRequest, "Score must be between 0 and 100")
		return
	}

	ctx := r.Context()
	adminClaims, ok := ctx.Value("adminClaims").(*models.AdminClaims)
	if !ok {
		respondError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}

	if err := models.ReviewSubmission(ctx, id, adminClaims.AdminID, req.Score, req.Feedback, req.Criteria); err != nil {
		slog.Error("Submission review failed", "id", id, "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to review submission")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Submission reviewed")
}

// GetAllSubmissions returns all submissions for an event (admin)
func (h *SubmissionHandler) GetAllSubmissions(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	submissions, err := models.GetAllSubmissions(r.Context(), eventID)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch submissions")
		return
	}

	respondSuccess(w, http.StatusOK, submissions, "")
}

// GetPendingSubmissions returns submissions awaiting review
func (h *SubmissionHandler) GetPendingSubmissions(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	submissions, err := models.GetPendingSubmissions(r.Context(), eventID)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch submissions")
		return
	}

	respondSuccess(w, http.StatusOK, submissions, "")
}

// GetFinalRankings returns combined Round 2 + Round 3 rankings
func (h *SubmissionHandler) GetFinalRankings(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()

	// Check if admin
	isAdmin := ctx.Value("adminClaims") != nil

	// If not admin, check if published
	if !isAdmin {
		event, err := models.GetEvent(ctx, eventID)
		if err == nil && !event.FinalRankingsPublished {
			respondSuccess(w, http.StatusAccepted, map[string]interface{}{
				"rankings": []interface{}{},
				"message":  "Standings will be announced soon.",
			}, "")
			return
		}
	}

	rankings, err := models.GetFinalRankings(ctx, eventID)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch rankings")
		return
	}

	respondSuccess(w, http.StatusOK, rankings, "")
}

// ToggleRankingsPublish toggles the final rankings visibility
func (h *SubmissionHandler) ToggleRankingsPublish(w http.ResponseWriter, r *http.Request) {
	eventID, _ := middleware.GetEventIDFromContext(r.Context())

	var req struct {
		Published bool `json:"published"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := models.UpdateEvent(r.Context(), eventID, bson.M{"finalRankingsPublished": req.Published}); err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to update publishing status")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Rankings publishing status updated")
}
