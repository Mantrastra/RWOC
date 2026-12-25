package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/middleware"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

// ============================================================================
// ISSUE CRUD HANDLERS (ADMIN)
// ============================================================================

// CreateIssue creates a new issue
func (h *IssueHandler) CreateIssue(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context (set by EventSlugMiddleware)
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var issue models.Issue
	if err := json.NewDecoder(r.Body).Decode(&issue); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if issue.Title == "" {
		respondError(w, http.StatusBadRequest, "Title is required")
		return
	}

	// Set eventID from context
	issue.EventID = eventID

	ctx := r.Context()
	if err := models.CreateIssue(ctx, &issue); err != nil {
		slog.Error("Issue creation failed", "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to create issue")
		return
	}

	respondSuccess(w, http.StatusCreated, issue, "Issue created successfully")
}

// GetIssues returns issues for an event (filtered by visibility for non-admins)
func (h *IssueHandler) GetIssues(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context (set by EventSlugMiddleware)
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()

	// Check if admin (has adminClaims in context)
	isAdmin := r.Context().Value("adminClaims") != nil
	fmt.Printf("[GetIssues] isAdmin=%v\n", isAdmin)

	if isAdmin {
		// Admin sees all issues including hidden
		issues, err := models.GetAllIssues(ctx, eventID)
		if err != nil {
			respondError(w, http.StatusInternalServerError, "Failed to fetch issues")
			return
		}
		respondSuccess(w, http.StatusOK, issues, "")
		return
	}

	// teamID might be nil if not logged in (though middleware usually catches this)
	teamID, hasTeam := middleware.GetTeamIDFromContext(r.Context())
	fmt.Printf("[GetIssues] hasTeam=%v, teamID=%s\n", hasTeam, teamID.Hex())

	// Team sees only visible issues
	issues, err := models.GetVisibleIssues(ctx, eventID, teamID)
	if err != nil {
		fmt.Printf("[GetIssues] Error from GetVisibleIssues: %v\n", err)
		respondError(w, http.StatusInternalServerError, "Failed to fetch issues")
		return
	}

	fmt.Printf("[GetIssues] Got %d issues\n", len(issues))

	// Ensure empty list is not null
	if issues == nil {
		issues = []models.IssueListItem{}
	}

	respondSuccess(w, http.StatusOK, issues, "")
}

// GetIssue returns a single issue by ID
func (h *IssueHandler) GetIssue(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondJSON(w, http.StatusBadRequest, map[string]interface{}{
			"success": false,
			"error":   "Event context not found",
		})
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]interface{}{
			"success": false,
			"error":   "Invalid issue ID",
		})
		return
	}

	issue, err := models.GetIssue(r.Context(), id)
	if err != nil || issue.EventID != eventID {
		respondJSON(w, http.StatusNotFound, map[string]interface{}{
			"success": false,
			"error":   "Issue not found",
		})
		return
	}

	// Hide correct answer-like info if not admin
	isAdmin := r.Context().Value("adminClaims") != nil
	if !isAdmin && issue.IsHidden {
		respondJSON(w, http.StatusForbidden, map[string]interface{}{
			"success": false,
			"error":   "Access denied",
		})
		return
	}

	// Calculate participation status for teams
	isAssigned := false
	isWaiting := false
	teamID, hasTeam := middleware.GetTeamIDFromContext(r.Context())
	if hasTeam {
		for _, t := range issue.AssignedTeams {
			if t.TeamID == teamID && t.Status != models.AssignmentWithdrawn && t.Status != models.AssignmentEliminated {
				isAssigned = true
				break
			}
		}
		for _, tID := range issue.WaitingList {
			if tID == teamID {
				isWaiting = true
				break
			}
		}
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"success":    true,
		"issue":      issue,
		"isAssigned": isAssigned,
		"isWaiting":  isWaiting,
	})
}

// UpdateIssue updates an issue
func (h *IssueHandler) UpdateIssue(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]interface{}{
			"success": false,
			"error":   "Invalid issue ID",
		})
		return
	}

	var update map[string]interface{}
	if err := json.NewDecoder(r.Body).Decode(&update); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]interface{}{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	// Remove fields that shouldn't be updated directly
	delete(update, "_id")
	delete(update, "eventId")
	delete(update, "assignedTeams")
	delete(update, "createdAt")

	// Normalize difficulty and recalculate points if needed
	diff, diffOk := update["difficulty"].(string)
	isHidden, hiddenOk := update["isHidden"].(bool)

	if diffOk {
		update["difficulty"] = models.NormalizeDifficulty(diff)
	}

	if diffOk || hiddenOk {
		// We need the current values for any missing fields to calculate correctly
		// but for simplicity, we can fetch the existing issue or just use defaults
		// Better approach: fetch existing issue first if we need to be precise,
		// but usually both are sent by the admin UI.

		// If only one is provided, we'd need the other. Let's assume the UI sends both
		// or at least handle the missing ones gracefully in GetIssuePoints (which we already do).

		// To be safe, let's fetch the current issue
		existing, err := models.GetIssue(r.Context(), id)
		if err == nil {
			finalDiff := models.IssueDifficulty(diff)
			if !diffOk {
				finalDiff = existing.Difficulty
			}
			finalHidden := isHidden
			if !hiddenOk {
				finalHidden = existing.IsHidden
			}

			s, f := models.GetIssuePoints(finalDiff, finalHidden)
			update["successPoints"] = s
			update["failurePoints"] = f
		}
	}

	ctx := r.Context()
	if err := UpdateIssueModel(ctx, id, bson.M(update)); err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"success": false,
			"error":   "Failed to update issue",
		})
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"message": "Issue updated",
	})
}

// DeleteIssue deletes an issue and cleans up related data atomically
func (h *IssueHandler) DeleteIssue(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]interface{}{
			"success": false,
			"error":   "Invalid issue ID",
		})
		return
	}

	ctx := r.Context()
	issueCollection := config.GetCollection("issues")

	// First, fetch the issue to get assigned teams and their points
	var issue models.Issue
	err = issueCollection.FindOne(ctx, bson.M{"_id": id}).Decode(&issue)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			respondJSON(w, http.StatusNotFound, map[string]interface{}{
				"success": false,
				"error":   "Issue not found",
			})
			return
		}
		respondJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"success": false,
			"error":   "Failed to fetch issue",
		})
		return
	}

	// Use transaction for atomic delete + point revert
	session, err := config.MongoDB.Client().StartSession()
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"success": false,
			"error":   "Failed to start transaction",
		})
		return
	}
	defer session.EndSession(ctx)

	_, err = session.WithTransaction(ctx, func(sessCtx mongo.SessionContext) (interface{}, error) {
		teamPointsCollection := config.GetCollection("team_points")

		// Revert points for teams that were awarded/deducted points for this issue
		for _, assignment := range issue.AssignedTeams {
			if assignment.PointsAwarded != 0 {
				// Remove points from team's total and remove from point history
				_, err := teamPointsCollection.UpdateOne(sessCtx,
					bson.M{
						"eventId": issue.EventID,
						"teamId":  assignment.TeamID,
					},
					bson.M{
						"$inc": bson.M{
							"totalPoints": -assignment.PointsAwarded,
						},
						"$pull": bson.M{
							"pointHistory": bson.M{"issueId": id},
						},
						"$set": bson.M{
							"updatedAt": time.Now(),
						},
					},
				)
				if err != nil {
					return nil, fmt.Errorf("failed to revert points for team %s: %w", assignment.TeamID.Hex(), err)
				}

				// Update issuesResolved/issuesFailed counts
				if assignment.Status == models.AssignmentApproved {
					teamPointsCollection.UpdateOne(sessCtx,
						bson.M{"eventId": issue.EventID, "teamId": assignment.TeamID},
						bson.M{"$inc": bson.M{"issuesResolved": -1}},
					)
				} else if assignment.Status == models.AssignmentRejected {
					teamPointsCollection.UpdateOne(sessCtx,
						bson.M{"eventId": issue.EventID, "teamId": assignment.TeamID},
						bson.M{"$inc": bson.M{"issuesFailed": -1}},
					)
				}
			}
		}

		// Delete the issue
		result, err := issueCollection.DeleteOne(sessCtx, bson.M{"_id": id})
		if err != nil {
			return nil, fmt.Errorf("failed to delete issue: %w", err)
		}
		if result.DeletedCount == 0 {
			return nil, fmt.Errorf("issue not found")
		}

		return nil, nil
	})

	if err != nil {
		slog.Error("Transaction failed", "error", err)
		respondJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"success": false,
			"error":   "Failed to delete issue: " + err.Error(),
		})
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"message": "Issue deleted and related data cleaned up",
	})
}

// BulkCreateIssues creates multiple issues at once
func (h *IssueHandler) BulkCreateIssues(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context (set by EventSlugMiddleware)
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var req struct {
		Issues []models.Issue `json:"issues"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	ctx := r.Context()
	created := 0
	failed := 0

	for i := range req.Issues {
		req.Issues[i].EventID = eventID
		if err := models.CreateIssue(ctx, &req.Issues[i]); err != nil {
			slog.Error("Bulk issue create failed", "title", req.Issues[i].Title, "error", err)
			failed++
		} else {
			created++
		}
	}

	respondSuccess(w, http.StatusCreated, map[string]interface{}{
		"created": created,
		"failed":  failed,
	}, "Bulk creation completed")
}

// ============================================================================
// ISSUE ASSIGNMENT HANDLERS
// ============================================================================

// RequestIssue allows a team to request assignment to an issue
func (h *IssueHandler) RequestIssue(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	issueIDStr := chi.URLParam(r, "id")
	issueID, err := primitive.ObjectIDFromHex(issueIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid issue ID")
		return
	}

	// Get teamId from context
	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	ctx := r.Context()

	// Verify issue belongs to this event
	issue, _ := models.GetIssue(ctx, issueID)
	if issue == nil || issue.EventID != eventID {
		respondError(w, http.StatusNotFound, "Issue not found in this event")
		return
	}

	// Qualification check moved to middleware

	if err := h.service.RequestAssignment(ctx, issueID, teamID); err != nil {
		slog.Warn("Issue assignment request failed", "issueId", issueID, "teamId", teamID, "error", err)
		respondError(w, http.StatusConflict, err.Error())
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Issue assigned successfully")
}

// WithdrawFromIssue allows a team to withdraw from an issue
func (h *IssueHandler) WithdrawFromIssue(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	issueIDStr := chi.URLParam(r, "id")
	issueID, err := primitive.ObjectIDFromHex(issueIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid issue ID")
		return
	}

	// Get teamId from context
	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	// Verify issue belongs to this event
	issue, _ := models.GetIssue(r.Context(), issueID)
	if issue == nil || issue.EventID != eventID {
		respondError(w, http.StatusNotFound, "Issue not found in this event")
		return
	}

	if err := h.service.WithdrawAssignment(r.Context(), issueID, teamID); err != nil {
		slog.Warn("Issue withdrawal failed", "issueId", issueID, "teamId", teamID, "error", err)
		respondError(w, http.StatusConflict, err.Error())
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Withdrawn from issue successfully")
}

// SubmitPR submits a PR for an issue
func (h *IssueHandler) SubmitIssuePR(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	issueIDStr := chi.URLParam(r, "id")
	issueID, err := primitive.ObjectIDFromHex(issueIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid issue ID")
		return
	}

	var req struct {
		PRUrl      string `json:"prUrl"`
		BranchName string `json:"branchName"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Get teamID from context
	teamID, ok := middleware.GetTeamIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	if req.PRUrl == "" {
		respondError(w, http.StatusBadRequest, "prUrl is required")
		return
	}

	// Validate PR URL is a valid GitHub URL
	if !strings.HasPrefix(req.PRUrl, "https://github.com/") || !strings.Contains(req.PRUrl, "/pull/") {
		respondError(w, http.StatusBadRequest, "Invalid PR URL. Must be a valid GitHub pull request URL")
		return
	}

	// Verify issue belongs to this event
	issue, _ := models.GetIssue(r.Context(), issueID)
	if issue == nil || issue.EventID != eventID {
		respondError(w, http.StatusNotFound, "Issue not found in this event")
		return
	}

	// Qualification check moved to middleware

	if err := models.SubmitPR(r.Context(), issueID, teamID, req.PRUrl, req.BranchName); err != nil {
		slog.Warn("PR submission failed", "issueId", issueID, "teamId", teamID, "error", err)
		respondError(w, http.StatusConflict, err.Error())
		return
	}

	respondSuccess(w, http.StatusOK, nil, "PR submitted successfully")
}

// ReviewIssuePR reviews a submitted PR and awards points
func (h *IssueHandler) ReviewIssuePR(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	issueIDStr := chi.URLParam(r, "id")
	issueID, err := primitive.ObjectIDFromHex(issueIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid issue ID")
		return
	}

	var req struct {
		TeamID   string `json:"teamId"`
		Approved bool   `json:"approved"`
		Notes    string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	teamID, err := primitive.ObjectIDFromHex(req.TeamID)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid teamId")
		return
	}

	ctx := r.Context()

	// Get admin ID from context
	adminClaims, ok := ctx.Value("adminClaims").(*models.AdminClaims)
	if !ok || adminClaims == nil {
		respondError(w, http.StatusUnauthorized, "Admin authentication required")
		return
	}

	// Verify issue belongs to this event
	issue, _ := models.GetIssue(ctx, issueID)
	if issue == nil || issue.EventID != eventID {
		respondError(w, http.StatusNotFound, "Issue not found in this event")
		return
	}

	// Review the PR and get points awarded
	points, err := models.ReviewPR(ctx, issueID, teamID, adminClaims.AdminID, req.Approved, req.Notes)
	if err != nil {
		slog.Error("PR review failed", "issueId", issueID, "teamId", teamID, "error", err)
		respondError(w, http.StatusConflict, "Failed to review PR: "+err.Error())
		return
	}

	// Award points to team
	var reason models.PointReason
	if req.Approved {
		if issue.IsHidden {
			reason = models.PointReasonHiddenBonus
		} else {
			reason = models.PointReasonResolved
		}
	} else {
		if issue.IsHidden {
			reason = models.PointReasonHiddenFailed
		} else {
			reason = models.PointReasonFailed
		}
	}

	if err := models.AwardPoints(ctx, eventID, teamID, issueID, adminClaims.AdminID, points, reason, req.Notes); err != nil {
		slog.Error("Failed to award points after PR review", "eventId", eventID, "issueId", issueID, "teamId", teamID, "error", err)
		respondError(w, http.StatusInternalServerError, "PR reviewed, but failed to update team points")
		return
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"pointsAwarded": points,
	}, "PR reviewed successfully")
}

// AdminSubmitPR allows admin to submit a PR on behalf of a team
func (h *IssueHandler) AdminSubmitPR(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	issueIDStr := chi.URLParam(r, "id")
	issueID, err := primitive.ObjectIDFromHex(issueIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid issue ID")
		return
	}

	var req struct {
		TeamID     string `json:"teamId"`
		PRUrl      string `json:"prUrl"`
		BranchName string `json:"branchName"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.TeamID == "" {
		respondError(w, http.StatusBadRequest, "teamId is required")
		return
	}

	if req.PRUrl == "" {
		respondError(w, http.StatusBadRequest, "prUrl is required")
		return
	}

	teamID, err := primitive.ObjectIDFromHex(req.TeamID)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid teamId")
		return
	}

	// Verify issue belongs to this event
	issue, _ := models.GetIssue(r.Context(), issueID)
	if issue == nil || issue.EventID != eventID {
		respondError(w, http.StatusNotFound, "Issue not found in this event")
		return
	}

	if err := models.SubmitPR(r.Context(), issueID, teamID, req.PRUrl, req.BranchName); err != nil {
		slog.Warn("Admin PR submission failed", "issueId", issueID, "teamId", teamID, "error", err)
		respondError(w, http.StatusConflict, err.Error())
		return
	}

	respondSuccess(w, http.StatusOK, nil, "PR submitted successfully by admin")
}

// GetTeamIssues returns all issues assigned to a team
func (h *IssueHandler) GetTeamIssues(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	teamIDStr := r.URL.Query().Get("teamId")
	teamID, err := primitive.ObjectIDFromHex(teamIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid teamId")
		return
	}

	issues, err := models.GetTeamIssues(r.Context(), eventID, teamID)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch team issues")
		return
	}

	respondSuccess(w, http.StatusOK, issues, "")
}

// EliminateTeamFromIssue force-removes a team from an issue
func (h *IssueHandler) EliminateTeamFromIssue(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	issueIDStr := chi.URLParam(r, "id")
	issueID, err := primitive.ObjectIDFromHex(issueIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid issue ID")
		return
	}

	var req struct {
		TeamID string `json:"teamId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	teamID, err := primitive.ObjectIDFromHex(req.TeamID)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid teamId")
		return
	}

	issue, err := models.GetIssue(r.Context(), issueID)
	if err != nil || issue == nil || issue.EventID != eventID {
		respondError(w, http.StatusNotFound, "Issue not found in this event")
		return
	}

	if err := models.EliminateTeamFromIssue(r.Context(), issueID, teamID); err != nil {
		respondError(w, http.StatusConflict, err.Error())
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Team eliminated from issue successfully")
}

// AdminAssignTeam force-assigns a team to an issue (admin override)
func (h *IssueHandler) AdminAssignTeam(w http.ResponseWriter, r *http.Request) {
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	issueIDStr := chi.URLParam(r, "id")
	issueID, err := primitive.ObjectIDFromHex(issueIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid issue ID")
		return
	}

	var req struct {
		TeamID string `json:"teamId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	teamID, err := primitive.ObjectIDFromHex(req.TeamID)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid teamId")
		return
	}

	// Verify issue exists and belongs to this event
	issue, err := models.GetIssue(r.Context(), issueID)
	if err != nil || issue == nil || issue.EventID != eventID {
		respondError(w, http.StatusNotFound, "Issue not found in this event")
		return
	}

	if err := h.service.ForceAssignment(r.Context(), issueID, teamID); err != nil {
		slog.Warn("Admin force assignment failed", "issueId", issueID, "teamId", teamID, "error", err)
		respondError(w, http.StatusConflict, err.Error())
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Team force-assigned successfully")
}

// ============================================================================
// LEADERBOARD HANDLERS
// ============================================================================

func (h *IssueHandler) GetRound2Leaderboard(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()

	// Get common params
	limitStr := r.URL.Query().Get("limit")
	limit := 50
	if limitStr != "" {
		if l, err := strconv.Atoi(limitStr); err == nil && l > 0 {
			limit = l
		}
	}

	roundStr := r.URL.Query().Get("round")
	targetRound := 3 // Validation default
	if roundStr != "" {
		if rNum, err := strconv.Atoi(roundStr); err == nil && rNum > 0 {
			targetRound = rNum
		}
	}

	// Fetch event for config
	event, err := models.GetEvent(ctx, eventID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	// Determine Round Config first (need it for visibility check)
	var roundConfig *models.RoundConfig
	for _, rc := range event.Rounds {
		if rc.RoundNumber == targetRound {
			roundConfig = &rc
			break
		}
	}

	// Debug logging for leaderboard requests
	slog.Info("[Leaderboard] Request",
		"targetRound", targetRound,
		"currentRound", event.CurrentRound,
		"roundConfigFound", roundConfig != nil,
	)
	if roundConfig != nil {
		quizIDStr := "none"
		if roundConfig.QuizID != nil {
			quizIDStr = roundConfig.QuizID.Hex()
		}
		slog.Info("[Leaderboard] Round config",
			"type", roundConfig.Type,
			"quizID", quizIDStr,
			"leaderboardPublished", roundConfig.LeaderboardPublished,
		)
	}

	// Check published status (only for non-admins)
	isAdmin := ctx.Value("adminClaims") != nil
	if !isAdmin {
		// For quiz rounds, check quiz's ResultsPublished OR round's LeaderboardPublished flag
		if roundConfig != nil && roundConfig.Type == "quiz" && roundConfig.QuizID != nil {
			quizColl := config.GetCollection(models.GetQuizCollectionName())
			var quiz models.Quiz
			if err := quizColl.FindOne(ctx, bson.M{"_id": *roundConfig.QuizID}).Decode(&quiz); err == nil {
				// Allow if either quiz results are published OR round leaderboard is published
				if !quiz.ResultsPublished && !roundConfig.LeaderboardPublished {
					respondSuccess(w, http.StatusAccepted, map[string]interface{}{
						"leaderboard": []interface{}{},
						"message":     "Standings will be announced soon.",
					}, "")
					return
				}
			}
		} else {
			// For non-quiz rounds (issues), check:
			// 1. Round's LeaderboardPublished flag
			// 2. Event's LeaderboardPublished flag
			// 3. OR if this is the current round (show live standings)
			isPublished := event.LeaderboardPublished
			if roundConfig != nil {
				isPublished = isPublished || roundConfig.LeaderboardPublished
			}
			// Also show past round leaderboards (completed rounds)
			isCurrentOrPast := targetRound <= event.CurrentRound
			if !isPublished && !isCurrentOrPast {
				respondSuccess(w, http.StatusAccepted, map[string]interface{}{
					"leaderboard": []interface{}{},
					"message":     "Standings will be announced soon.",
				}, "")
				return
			}
		}

		// Restrict access to future rounds
		if targetRound > event.CurrentRound && event.CurrentRound > 0 {
			respondSuccess(w, http.StatusForbidden, map[string]interface{}{
				"leaderboard": []interface{}{},
				"message":     fmt.Sprintf("Round %d leaderboard is not yet visible.", targetRound),
			}, "")
			return
		}
	}

	// Case 1: Quiz Rounds (Round 1, 2)
	if roundConfig != nil && roundConfig.Type == "quiz" {
		if roundConfig.QuizID == nil || roundConfig.QuizID.IsZero() {
			respondSuccess(w, http.StatusOK, []interface{}{}, "No quiz linked to this round")
			return
		}
		lb, err := models.GetLeaderboard(ctx, *roundConfig.QuizID, limit)
		if err != nil {
			respondError(w, http.StatusInternalServerError, "Failed to fetch quiz leaderboard")
			return
		}
		// Normalize for frontend
		var normalized []map[string]interface{}
		for i, entry := range lb {
			normalized = append(normalized, map[string]interface{}{
				"rank":        i + 1,
				"teamId":      entry.TeamID,
				"teamName":    entry.Team.TeamName,
				"collegeName": entry.Team.CollegeName,
				"totalPoints": entry.TotalScore,
				"meta":        map[string]interface{}{"correct": entry.CorrectAnswers},
			})
		}
		respondSuccess(w, http.StatusOK, normalized, "")
		return
	}

	// Case 2: Issue/Points Rounds (Round 3)
	// Use cached leaderboard for better performance
	leaderboard, err := h.cacheService.GetCachedIssuesLeaderboard(ctx, eventID, limit)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch leaderboard")
		return
	}

	// Normalize Issues leaderboard as well
	var normalized []map[string]interface{}
	for _, entry := range leaderboard {
		normalized = append(normalized, map[string]interface{}{
			"rank":        entry.Rank,
			"teamId":      entry.TeamID,
			"teamName":    entry.TeamName,
			"collegeName": entry.CollegeName,
			"totalPoints": entry.TotalPoints,
			"meta":        map[string]interface{}{"issues": entry.IssuesResolved},
		})
	}

	respondSuccess(w, http.StatusOK, normalized, "")
}

// ToggleLeaderboardPublish toggles the event leaderboard visibility
func (h *IssueHandler) ToggleLeaderboardPublish(w http.ResponseWriter, r *http.Request) {
	eventID, _ := middleware.GetEventIDFromContext(r.Context())

	var req struct {
		Published bool `json:"published"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := models.UpdateEvent(r.Context(), eventID, bson.M{"leaderboardPublished": req.Published}); err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to update publishing status")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Leaderboard publishing status updated")
}

// GetTeamPoints returns a team's points breakdown
func (h *IssueHandler) GetTeamPoints(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	teamIDStr := r.URL.Query().Get("teamId")
	teamID, err := primitive.ObjectIDFromHex(teamIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid teamId")
		return
	}

	points, err := models.GetTeamPoints(r.Context(), eventID, teamID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Team points not found")
		return
	}

	respondSuccess(w, http.StatusOK, points, "")
}

// ============================================================================
// QUALIFICATION HANDLERS
// ============================================================================

// QualifyTeamsFromQuiz qualifies top N teams from a quiz for Round 2
func (h *IssueHandler) QualifyTeamsFromQuiz(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var req struct {
		QuizID string `json:"quizId"`
		Limit  int    `json:"limit"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil && err != io.EOF {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	quizIDStr := chi.URLParam(r, "id")
	if quizIDStr == "" {
		quizIDStr = req.QuizID
	}

	quizID, err := primitive.ObjectIDFromHex(quizIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid quizId")
		return
	}

	if req.Limit <= 0 {
		req.Limit = 25 // Default to top 25
	}

	count, err := models.QualifyTeamsForRound2(r.Context(), eventID, quizID, req.Limit)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to qualify teams")
		return
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"qualified": count,
	}, "Teams qualified for Round 2")
}

// QualifyTeamsForRound3 qualifies top 5 teams for Round 3
func (h *IssueHandler) QualifyTeamsForRound3Handler(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var req struct {
		Limit int `json:"limit"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Limit <= 0 {
		req.Limit = 5 // Default to top 5
	}

	count, err := models.QualifyTeamsForRound3(r.Context(), eventID, req.Limit)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to qualify teams")
		return
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"qualified": count,
	}, "Teams qualified for Round 3")
}

// AdjustTeamPoints manually adjusts a team's points
func (h *IssueHandler) AdjustTeamPoints(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var req struct {
		TeamID string `json:"teamId"`
		Points int    `json:"points"`
		Notes  string `json:"notes"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	teamID, err := primitive.ObjectIDFromHex(req.TeamID)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid teamId")
		return
	}

	ctx := r.Context()
	adminClaims, ok := ctx.Value("adminClaims").(*models.AdminClaims)
	if !ok || adminClaims == nil {
		respondError(w, http.StatusUnauthorized, "Admin authentication required")
		return
	}

	err = models.AwardPoints(ctx, eventID, teamID, primitive.NilObjectID, adminClaims.AdminID, req.Points, models.PointReasonAdjustment, req.Notes)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to adjust points")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Points adjusted")
}

// CheckRound2Access checks if a team has Round 2 access
func (h *IssueHandler) CheckRound2Access(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	teamIDStr := r.URL.Query().Get("teamId")
	teamID, err := primitive.ObjectIDFromHex(teamIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid teamId")
		return
	}

	qualified := models.IsTeamQualifiedForRound2(r.Context(), eventID, teamID)

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"qualified": qualified,
	}, "")
}

// UpdateIssueModel is a helper for issue updates
func UpdateIssueModel(ctx context.Context, id primitive.ObjectID, update bson.M) error {
	coll := config.GetCollection(models.GetIssueCollectionName())
	_, err := coll.UpdateOne(ctx, bson.M{"_id": id}, bson.M{"$set": update})
	return err
}
