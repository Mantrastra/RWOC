package handlers

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/middleware"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// ClearQuizResults deletes all results for a quiz
func ClearQuizResults(w http.ResponseWriter, r *http.Request) {
	quizID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid quiz ID"})
		return
	}

	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Event context not found"})
		return
	}

	ctx := r.Context()

	// Verify quiz exists in this event
	quizColl := config.GetCollection(models.GetQuizCollectionName())
	count, _ := quizColl.CountDocuments(ctx, bson.M{"_id": quizID, "eventId": eventID})
	if count == 0 {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Quiz not found"})
		return
	}

	// Delete all results
	resultColl := config.GetCollection(models.GetResultCollectionName())
	result, err := resultColl.DeleteMany(ctx, bson.M{"quizId": quizID})
	if err != nil {
		respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to delete results"})
		return
	}

	// Log audit
	if claims := getAdminClaims(r); claims != nil {
		models.LogAudit(claims.AdminID, claims.Email, models.AuditActionDelete, "result", quizID,
			bson.M{"action": "clear_all", "deletedCount": result.DeletedCount}, r.RemoteAddr)
	}

	respondJSON(w, 200, map[string]interface{}{
		"success":      true,
		"message":      "All results cleared",
		"deletedCount": result.DeletedCount,
	})
}

// DeleteTeamResult deletes a specific team's result from a quiz
func DeleteTeamResult(w http.ResponseWriter, r *http.Request) {
	quizID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid quiz ID"})
		return
	}

	teamID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "teamId"))
	if err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid team ID"})
		return
	}

	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Event context not found"})
		return
	}

	ctx := r.Context()
	quizColl := config.GetCollection(models.GetQuizCollectionName())
	if count, _ := quizColl.CountDocuments(ctx, bson.M{"_id": quizID, "eventId": eventID}); count == 0 {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Quiz not found"})
		return
	}
	resultColl := config.GetCollection(models.GetResultCollectionName())

	result, err := resultColl.DeleteOne(ctx, bson.M{"quizId": quizID, "teamId": teamID})
	if err != nil || result.DeletedCount == 0 {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Result not found"})
		return
	}

	// Log audit
	if claims := getAdminClaims(r); claims != nil {
		models.LogAudit(claims.AdminID, claims.Email, models.AuditActionDelete, "result", teamID,
			bson.M{"quizId": quizID, "teamId": teamID}, r.RemoteAddr)
	}

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"message": "Team result deleted",
	})
}

// AdjustTeamScore manually adjusts a team's score
func AdjustTeamScore(w http.ResponseWriter, r *http.Request) {
	quizID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid quiz ID"})
		return
	}

	teamID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "teamId"))
	if err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid team ID"})
		return
	}

	var body struct {
		TotalScore     *int   `json:"totalScore"`
		CorrectAnswers *int   `json:"correctAnswers"`
		WrongAnswers   *int   `json:"wrongAnswers"`
		Reason         string `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid request body"})
		return
	}

	if body.TotalScore == nil && body.CorrectAnswers == nil && body.WrongAnswers == nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "At least one score field is required"})
		return
	}

	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Event context not found"})
		return
	}

	ctx := r.Context()
	quizColl := config.GetCollection(models.GetQuizCollectionName())
	if count, _ := quizColl.CountDocuments(ctx, bson.M{"_id": quizID, "eventId": eventID}); count == 0 {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Quiz not found"})
		return
	}
	resultColl := config.GetCollection(models.GetResultCollectionName())

	// Build update
	update := bson.M{"updatedAt": time.Now()}
	details := bson.M{"reason": body.Reason}

	if body.TotalScore != nil {
		update["totalScore"] = *body.TotalScore
		details["totalScore"] = *body.TotalScore
	}
	if body.CorrectAnswers != nil {
		update["correctAnswers"] = *body.CorrectAnswers
		update["score"] = *body.CorrectAnswers // Also update legacy score field
		details["correctAnswers"] = *body.CorrectAnswers
	}
	if body.WrongAnswers != nil {
		update["wrongAnswers"] = *body.WrongAnswers
		details["wrongAnswers"] = *body.WrongAnswers
	}

	result, err := resultColl.UpdateOne(ctx,
		bson.M{"quizId": quizID, "teamId": teamID},
		bson.M{"$set": update},
	)
	if err != nil || result.MatchedCount == 0 {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Result not found"})
		return
	}

	// Log audit with details
	if claims := getAdminClaims(r); claims != nil {
		models.LogAudit(claims.AdminID, claims.Email, models.AuditActionUpdate, "result", teamID,
			details, r.RemoteAddr)
	}

	// Get updated result
	var updatedResult models.Result
	resultColl.FindOne(ctx, bson.M{"quizId": quizID, "teamId": teamID}).Decode(&updatedResult)

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"message": "Score adjusted successfully",
		"data":    updatedResult,
	})
}
