package handlers

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/middleware"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

func respondJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}

// ============================================================================
// UNIFIED QUIZ HANDLERS
// ============================================================================

// CreateQuiz creates a new quiz (static or live based on mode)
func (h *QuizHandler) CreateQuiz(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Title                           string            `json:"title"`
		Description                     string            `json:"description"`
		Questions                       []models.Question `json:"questions"`
		Mode                            models.QuizMode   `json:"mode"`
		RoundNumber                     int               `json:"roundNumber,omitempty"`
		ScheduledAt                     *time.Time        `json:"scheduledAt"`
		AutoAdvance                     *bool             `json:"autoAdvance"`
		ShowLeaderboardBetweenQuestions *bool             `json:"showLeaderboardBetweenQuestions"`
		AllowLateJoin                   *bool             `json:"allowLateJoin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if body.Title == "" {
		respondError(w, http.StatusBadRequest, "Title is required")
		return
	}

	if len(body.Questions) == 0 {
		respondError(w, http.StatusBadRequest, "At least one question is required")
		return
	}

	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()
	now := time.Now()

	quiz := models.Quiz{
		ID:          primitive.NewObjectID(),
		EventID:     eventID,
		RoundNumber: body.RoundNumber,
		Title:       body.Title,
		Description: body.Description,
		Questions:   body.Questions,
		Mode:        body.Mode,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	// Scheduling is handled via round binding
	quiz.ScheduledAt = nil
	quiz.EndedAt = nil

	if body.Mode == models.QuizModeLive {
		// Live quiz setup
		sessionCode, err := models.GetUniqueSessionCode(ctx)
		if err != nil {
			slog.Error("Session code generation failed", "error", err)
			respondError(w, http.StatusInternalServerError, "Failed to generate session code")
			return
		}
		quiz.SessionCode = sessionCode
		quiz.Status = models.QuizStatusDraft
		quiz.CurrentQuestionIndex = -1

		// Set live defaults
		quiz.ShowLeaderboardBetweenQuestions = true
		if body.ShowLeaderboardBetweenQuestions != nil {
			quiz.ShowLeaderboardBetweenQuestions = *body.ShowLeaderboardBetweenQuestions
		}
		quiz.AllowLateJoin = true
		if body.AllowLateJoin != nil {
			quiz.AllowLateJoin = *body.AllowLateJoin
		}
		if body.AutoAdvance != nil {
			quiz.AutoAdvance = *body.AutoAdvance
		}
	} else {
		// Static quiz setup
		quiz.Status = models.QuizStatusActive
	}

	// Set question defaults based on mode
	quiz.SetQuestionDefaults()

	coll := config.GetCollection(models.GetQuizCollectionName())
	_, err := coll.InsertOne(ctx, quiz)
	if err != nil {
		slog.Error("Quiz creation failed", "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to create quiz")
		return
	}

	// If this is a static quiz linked to a round, activate that round
	if quiz.Status == models.QuizStatusActive && quiz.RoundNumber > 0 {
		models.SetCurrentRound(ctx, eventID, quiz.RoundNumber)
	}

	respondSuccess(w, http.StatusCreated, quiz, "Quiz created successfully")
}

// GetQuizList returns a list of quizzes, filterable by mode and status
func (h *QuizHandler) GetQuizList(w http.ResponseWriter, r *http.Request) {
	mode := r.URL.Query().Get("mode")
	status := r.URL.Query().Get("status")

	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()

	// Check if user is admin
	_, isAdmin := ctx.Value("adminClaims").(*models.AdminClaims)

	filter := bson.M{"eventId": eventID}
	if mode != "" {
		if mode == "static" {
			// Static list shows: static, empty, or missing mode
			filter["$or"] = []bson.M{
				{"mode": "static"},
				{"mode": ""},
				{"mode": bson.M{"$exists": false}},
			}
		} else if mode == "live" {
			// Live list shows ONLY live mode quizzes
			filter["mode"] = "live"
		} else {
			filter["mode"] = mode
		}
	}
	if status != "" {
		filter["status"] = status
	}

	// For non-admins, only show active/live quizzes that are linked to a round
	if !isAdmin {
		filter["status"] = bson.M{"$in": []models.QuizStatus{models.QuizStatusActive, models.QuizStatusLive}}
		filter["roundNumber"] = bson.M{"$gt": 0}
	}

	coll := config.GetCollection(models.GetQuizCollectionName())
	opts := options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}})
	cursor, err := coll.Find(ctx, filter, opts)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch quizzes")
		return
	}
	defer cursor.Close(ctx)

	var quizzes []models.Quiz
	cursor.All(ctx, &quizzes)

	// For non-admins, filter out quizzes if they should be hidden (though usually we show them as "Scheduled")
	// Note: We use the synced ScheduledAt/EndedAt fields
	filteredQuizzes := quizzes

	categoryFilter := strings.TrimSpace(r.URL.Query().Get("category"))
	var result []map[string]interface{}
	for _, q := range filteredQuizzes {
		if categoryFilter != "" && !strings.EqualFold(categoryFilter, "all") && !strings.EqualFold(q.Category, categoryFilter) {
			continue
		}
		if !isAdmin && q.RoundNumber == 0 {
			continue
		}
		item := map[string]interface{}{
			"_id":           q.ID,
			"title":         q.Title,
			"description":   q.Description,
			"category":      q.Category,
			"mode":          q.Mode,
			"status":        q.Status,
			"createdAt":     q.CreatedAt,
			"questionCount": len(q.Questions),
			"roundNumber":   q.RoundNumber,
		}
		item["scheduledAt"] = q.ScheduledAt
		item["endedAt"] = q.EndedAt
		if q.Mode == models.QuizModeLive {
			item["sessionCode"] = q.SessionCode
		}
		result = append(result, item)
	}

	if result == nil {
		result = []map[string]interface{}{}
	}
	respondSuccess(w, http.StatusOK, result, "")

}

// GetQuiz returns a single quiz by ID
func (h *QuizHandler) GetQuiz(w http.ResponseWriter, r *http.Request) {
	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid ID")
		return
	}

	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	coll := config.GetCollection(models.GetQuizCollectionName())
	var quiz models.Quiz
	err = coll.FindOne(r.Context(), bson.M{"_id": id, "eventId": eventID}).Decode(&quiz)
	if err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	// Check if admin (from context or header)
	isAdmin := r.Context().Value("adminClaims") != nil

	// For non-admins, check if quiz is within its scheduling window
	if !isAdmin {
		now := time.Now()
		if quiz.ScheduledAt != nil && now.Before(*quiz.ScheduledAt) {
			respondError(w, http.StatusForbidden, "This quiz is scheduled to start at "+quiz.ScheduledAt.Format(time.RFC1123))
			return
		}
		if quiz.EndedAt != nil && now.After(*quiz.EndedAt) {
			respondError(w, http.StatusForbidden, "This quiz ended at "+quiz.EndedAt.Format(time.RFC1123))
			return
		}
	}

	// For admin, return full quiz
	if isAdmin {
		respondSuccess(w, http.StatusOK, quiz, "")
		return
	}

	// For non-admin, hide correct answers for live quizzes
	if quiz.IsLive() {
		respondSuccess(w, http.StatusOK, map[string]interface{}{
			"_id":                  quiz.ID,
			"title":                quiz.Title,
			"description":          quiz.Description,
			"mode":                 quiz.Mode,
			"status":               quiz.Status,
			"sessionCode":          quiz.SessionCode,
			"scheduledAt":          quiz.ScheduledAt,
			"questionCount":        len(quiz.Questions),
			"currentQuestionIndex": quiz.CurrentQuestionIndex,
		}, "")
		return
	}

	// For static quizzes, strip correctOptionIndex so answers are not exposed to participants
	sanitizedQuestions := make([]map[string]interface{}, len(quiz.Questions))
	for i, q := range quiz.Questions {
		sanitizedQuestions[i] = map[string]interface{}{
			"_id":            q.ID,
			"questionText":   q.QuestionText,
			"questionImage":  q.QuestionImage,
			"options":        q.Options,
			"timeLimit":      q.TimeLimit,
			"points":         q.Points,
			"negativePoints": q.NegativePoints,
		}
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"_id":           quiz.ID,
		"eventId":       quiz.EventID,
		"roundNumber":   quiz.RoundNumber,
		"title":         quiz.Title,
		"description":   quiz.Description,
		"questions":     sanitizedQuestions,
		"mode":          quiz.Mode,
		"status":        quiz.Status,
		"scheduledAt":   quiz.ScheduledAt,
		"endedAt":       quiz.EndedAt,
		"questionCount": len(quiz.Questions),
		"createdAt":     quiz.CreatedAt,
		"updatedAt":     quiz.UpdatedAt,
	}, "")
}

// GetQuizByCode finds a quiz by session code (for live quiz joining)
func (h *QuizHandler) GetQuizByCode(w http.ResponseWriter, r *http.Request) {
	code := strings.ToUpper(chi.URLParam(r, "code"))

	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	coll := config.GetCollection(models.GetQuizCollectionName())
	var quiz models.Quiz
	err := coll.FindOne(r.Context(), bson.M{"sessionCode": code, "eventId": eventID}).Decode(&quiz)
	if err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found. Check the code.")
		return
	}

	if quiz.Status == models.QuizStatusCompleted {
		respondError(w, http.StatusBadRequest, "This quiz has already ended.")
		return
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"_id":           quiz.ID,
		"title":         quiz.Title,
		"description":   quiz.Description,
		"mode":          quiz.Mode,
		"status":        quiz.Status,
		"sessionCode":   quiz.SessionCode,
		"questionCount": len(quiz.Questions),
		"allowLateJoin": quiz.AllowLateJoin,
	}, "")
}

// UpdateQuiz updates an existing quiz
func (h *QuizHandler) UpdateQuiz(w http.ResponseWriter, r *http.Request) {
	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid ID")
		return
	}

	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	coll := config.GetCollection(models.GetQuizCollectionName())
	var existing models.Quiz
	err = coll.FindOne(r.Context(), bson.M{"_id": id, "eventId": eventID}).Decode(&existing)
	if err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	if !existing.CanBeEdited() {
		respondError(w, http.StatusBadRequest, "Cannot edit a live or completed quiz")
		return
	}

	var update bson.M
	if err := json.NewDecoder(r.Body).Decode(&update); err != nil || update == nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	delete(update, "_id")
	delete(update, "eventId")
	update["updatedAt"] = time.Now()

	// Don't allow changing mode or synced scheduling fields
	delete(update, "mode")
	delete(update, "scheduledAt")
	delete(update, "endedAt")

	result := coll.FindOneAndUpdate(
		r.Context(),
		bson.M{"_id": id, "eventId": eventID},
		bson.M{"$set": update},
		options.FindOneAndUpdate().SetReturnDocument(options.After),
	)

	var updated models.Quiz
	result.Decode(&updated)
	respondSuccess(w, http.StatusOK, updated, "Quiz updated successfully")
}

// DeleteQuiz deletes a quiz and its results
func (h *QuizHandler) DeleteQuiz(w http.ResponseWriter, r *http.Request) {
	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid ID")
		return
	}

	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	coll := config.GetCollection(models.GetQuizCollectionName())
	var quiz models.Quiz
	err = coll.FindOne(r.Context(), bson.M{"_id": id, "eventId": eventID}).Decode(&quiz)
	if err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	if !quiz.CanBeDeleted() {
		respondError(w, http.StatusBadRequest, "Cannot delete a live quiz. End it first.")
		return
	}

	// Delete results
	config.GetCollection(models.GetResultCollectionName()).DeleteMany(r.Context(), bson.M{"quizId": id})
	// Delete quiz
	coll.DeleteOne(r.Context(), bson.M{"_id": id, "eventId": eventID})

	respondSuccess(w, http.StatusOK, nil, "Quiz deleted successfully")
}

// SubmitQuiz handles quiz submission (for static quizzes)
func (h *QuizHandler) SubmitQuiz(w http.ResponseWriter, r *http.Request) {
	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid ID")
		return
	}

	var body struct {
		Answers []int  `json:"answers"`
		TeamID  string `json:"teamId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()
	// Get teamId from context - MUST be authenticated
	teamID, ok := middleware.GetTeamIDFromContext(ctx)
	if !ok {
		respondError(w, http.StatusUnauthorized, "Authentication required")
		return
	}

	coll := config.GetCollection(models.GetQuizCollectionName())
	var quiz models.Quiz
	err = coll.FindOne(ctx, bson.M{"_id": id, "eventId": eventID}).Decode(&quiz)
	if err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	// Check if quiz window is open (for non-admins/participants)
	now := time.Now()
	if quiz.ScheduledAt != nil && now.Before(*quiz.ScheduledAt) {
		respondError(w, http.StatusForbidden, "This quiz has not started yet.")
		return
	}
	if quiz.EndedAt != nil && now.After(*quiz.EndedAt) {
		respondError(w, http.StatusForbidden, "This quiz has already ended.")
		return
	}

	// Only allow submit for static quizzes
	if quiz.IsLive() {
		respondError(w, http.StatusBadRequest, "Cannot submit answers for live quiz via this endpoint. Use WebSocket.")
		return
	}

	// Check if already submitted
	resultColl := config.GetCollection(models.GetResultCollectionName())
	count, _ := resultColl.CountDocuments(ctx, bson.M{"quizId": id, "teamId": teamID})
	if count > 0 {
		respondError(w, http.StatusConflict, "You have already attempted this quiz.")
		return
	}

	// Enforce round participation rules
	if quiz.RoundNumber > 0 {
		if !models.IsTeamQualifiedForRound(ctx, eventID, teamID, quiz.RoundNumber) {
			respondError(w, http.StatusForbidden, "Team not qualified for this round")
			return
		}
	}

	totalScore := 0 // Actual points with negative marking
	var results []map[string]interface{}
	var answerDetails []models.Answer

	for i, q := range quiz.Questions {
		userAnswer := -1
		if i < len(body.Answers) {
			userAnswer = body.Answers[i]
		}
		isCorrect := userAnswer == q.CorrectOptionIndex
		pointsEarned := 0

		if userAnswer == -1 {
			// Unanswered - no points
			pointsEarned = 0
		} else if isCorrect {
			pointsEarned = q.Points
			if pointsEarned == 0 {
				pointsEarned = 1
			}
		} else {
			// Wrong answer - apply negative points
			pointsEarned = -q.NegativePoints
		}

		totalScore += pointsEarned * 10

		answerDetails = append(answerDetails, models.Answer{
			QuestionIndex:  i,
			QuestionID:     q.ID.Hex(),
			SelectedOption: userAnswer,
			UserAnswer:     userAnswer, // Legacy field
			IsCorrect:      isCorrect,
			PointsEarned:   pointsEarned,
			AnsweredAt:     time.Now(),
		})

		results = append(results, map[string]interface{}{
			"questionId":         q.ID,
			"isCorrect":          isCorrect,
			"correctOptionIndex": q.CorrectOptionIndex,
			"userAnswer":         userAnswer,
		})
	}

	// Save result atomically (relies on unique {quizId, teamId} index to prevent race duplicates)
	if _, err := models.CreateStaticResult(ctx, id, teamID, answerDetails, totalScore, len(quiz.Questions)); err != nil {
		if mongo.IsDuplicateKeyError(err) {
			respondError(w, http.StatusConflict, "You have already attempted this quiz.")
			return
		}
		slog.Error("Failed to save quiz result", "quizId", id, "teamId", teamID, "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to save quiz submission")
		return
	}

	// Update team's round score if quiz is linked to a round
	if quiz.RoundNumber > 0 {
		models.UpdateTeamRoundScore(ctx, eventID, teamID, quiz.RoundNumber, float64(totalScore))
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"score":   totalScore,
		"total":   len(quiz.Questions),
		"results": results,
	}, "Quiz submitted successfully")
}

// GetQuizResults returns results for a quiz
func (h *QuizHandler) GetQuizResults(w http.ResponseWriter, r *http.Request) {
	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid ID")
		return
	}

	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()

	// Get quiz info scoped to event
	quizColl := config.GetCollection(models.GetQuizCollectionName())
	var quiz models.Quiz
	if err := quizColl.FindOne(ctx, bson.M{"_id": id, "eventId": eventID}).Decode(&quiz); err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	if quiz.IsLive() {
		// For live quizzes, use leaderboard format
		results, err := models.GetLeaderboard(ctx, id, 100)
		if err != nil {
			respondError(w, http.StatusInternalServerError, "Failed to fetch leaderboard")
			return
		}

		respondSuccess(w, http.StatusOK, map[string]interface{}{
			"quiz": map[string]interface{}{
				"title":          quiz.Title,
				"totalQuestions": len(quiz.Questions),
			},
			"results":           results,
			"totalParticipants": len(results),
		}, "")
		return
	}

	// For static quizzes, return simple results
	results, err := models.GetResultsByQuiz(ctx, id)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch results")
		return
	}

	if results == nil {
		results = []bson.M{}
	}
	respondSuccess(w, http.StatusOK, results, "")
}

// GetPublicQuizLeaderboard returns a public-friendly leaderboard for a quiz
func (h *QuizHandler) GetPublicQuizLeaderboard(w http.ResponseWriter, r *http.Request) {
	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid ID")
		return
	}

	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()
	coll := config.GetCollection(models.GetQuizCollectionName())
	var quiz models.Quiz
	if err := coll.FindOne(ctx, bson.M{"_id": id, "eventId": eventID}).Decode(&quiz); err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	// For participants, check if results are published
	isAdmin := r.Context().Value("adminClaims") != nil
	if !isAdmin && !quiz.ResultsPublished {
		respondSuccess(w, http.StatusAccepted, map[string]interface{}{
			"results": []interface{}{},
			"message": "Standings will be announced soon.",
		}, "")
		return
	}

	// Use existing model function which already filters for public-safe fields (team name, college, total score)
	results, err := models.GetLeaderboard(ctx, id, 100)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch leaderboard")
		return
	}

	// Transform to remove any potentially sensitive fields and handle deleted teams safely
	publicResults := []map[string]interface{}{}
	for i, r := range results {
		teamName := "Unknown Team"
		collegeName := ""
		if r.Team != nil {
			teamName = r.Team.TeamName
			collegeName = r.Team.CollegeName
		}
		entry := map[string]interface{}{
			"rank":        i + 1,
			"teamName":    teamName,
			"collegeName": collegeName,
			"totalScore":  r.TotalScore,
		}
		publicResults = append(publicResults, entry)
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"results": publicResults,
	}, "")
}

// UpdateQuizResultScore allows an admin to manually adjust a team's score
func (h *QuizHandler) UpdateQuizResultScore(w http.ResponseWriter, r *http.Request) {
	quizID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid quiz ID")
		return
	}
	teamID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "teamId"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid team ID")
		return
	}

	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var quiz models.Quiz
	if err := config.GetCollection(models.GetQuizCollectionName()).FindOne(r.Context(), bson.M{"_id": quizID, "eventId": eventID}).Decode(&quiz); err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	var req struct {
		TotalScore     int `json:"totalScore"`
		CorrectAnswers int `json:"correctAnswers"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := models.UpdateResultScore(r.Context(), quizID, teamID, req.TotalScore, req.CorrectAnswers); err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to update score")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Score updated successfully")
}

// ToggleQuizResultsPublish toggles the results visibility for a quiz
func (h *QuizHandler) ToggleQuizResultsPublish(w http.ResponseWriter, r *http.Request) {
	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid quiz ID")
		return
	}

	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var req struct {
		Published bool `json:"published"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	coll := config.GetCollection(models.GetQuizCollectionName())
	res, err := coll.UpdateOne(r.Context(), bson.M{"_id": id, "eventId": eventID}, bson.M{"$set": bson.M{"resultsPublished": req.Published, "updatedAt": time.Now()}})
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to toggle publishing")
		return
	}
	if res.MatchedCount == 0 {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Publishing status updated")
}

// GetTeamAnswers returns detailed answers for a specific team
func (h *QuizHandler) GetTeamAnswers(w http.ResponseWriter, r *http.Request) {
	quizID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid quiz ID")
		return
	}
	teamID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "teamId"))
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid team ID")
		return
	}

	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	ctx := r.Context()

	// Get quiz
	quizColl := config.GetCollection(models.GetQuizCollectionName())
	var quiz models.Quiz
	if err := quizColl.FindOne(ctx, bson.M{"_id": quizID, "eventId": eventID}).Decode(&quiz); err != nil {
		respondError(w, http.StatusNotFound, "Quiz not found")
		return
	}

	// Get result
	resultColl := config.GetCollection(models.GetResultCollectionName())
	var result models.Result
	if err := resultColl.FindOne(ctx, bson.M{"quizId": quizID, "teamId": teamID}).Decode(&result); err != nil {
		respondError(w, http.StatusNotFound, "Team result not found")
		return
	}

	// Get team
	teamColl := config.GetCollection("teams")
	var team models.Team
	teamColl.FindOne(ctx, bson.M{"_id": teamID}).Decode(&team)

	// Build detailed answers
	var detailedAnswers []map[string]interface{}
	for i, q := range quiz.Questions {
		var answer *models.Answer
		for _, a := range result.Answers {
			if a.QuestionIndex == i {
				answer = &a
				break
			}
		}

		item := map[string]interface{}{
			"questionIndex":      i,
			"questionText":       q.QuestionText,
			"questionImage":      q.QuestionImage,
			"options":            q.Options,
			"correctOptionIndex": q.CorrectOptionIndex,
			"points":             q.Points,
			"negativePoints":     q.NegativePoints,
		}

		if answer != nil {
			item["selectedOption"] = answer.SelectedOption
			item["isCorrect"] = answer.IsCorrect
			item["pointsEarned"] = answer.PointsEarned
			item["responseTime"] = answer.ResponseTime
		} else {
			item["selectedOption"] = -1
			item["isCorrect"] = false
			item["pointsEarned"] = 0
			item["responseTime"] = nil
		}

		detailedAnswers = append(detailedAnswers, item)
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"team": map[string]interface{}{
			"_id":         team.ID,
			"teamName":    team.TeamName,
			"collegeName": team.CollegeName,
		},
		"totalScore":     result.TotalScore,
		"correctAnswers": result.CorrectAnswers,
		"wrongAnswers":   result.WrongAnswers,
		"unanswered":     result.Unanswered,
		"answers":        detailedAnswers,
	}, "")
}

// respondJSON is legacy, using errors.go helpers now
func respondJSON_Legacy(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}
