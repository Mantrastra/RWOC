package v2

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// RegisterTeamHandlers registers all team-related event handlers
func RegisterTeamHandlers(hub *Hub) {
	hub.RegisterHandler("team:join", handleTeamJoin(hub))
	hub.RegisterHandler("team:submitAnswer", handleTeamSubmitAnswer(hub))
	hub.RegisterHandler("leaderboard:get", handleLeaderboardGet(hub))
}

// handleTeamJoin handles team joining a quiz
func handleTeamJoin(hub *Hub) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		var req TeamJoinRequest
		if err := json.Unmarshal(msg.Data, &req); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Invalid request"}
		}

		if req.QuizID == "" {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Missing quizId"}
		}

		if req.Token == "" {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Unauthorized: team token required"}
		}

		teamClaims, err := models.ValidateTeamToken(req.Token)
		if err != nil {
			slog.Warn("[WS] Rejected team:join with invalid token", "error", err)
			return &WSResponse{Event: msg.Event, Success: false, Error: "Unauthorized: invalid or expired team token"}
		}

		ctx := context.Background()
		quizOID, err := primitive.ObjectIDFromHex(req.QuizID)
		if err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Invalid quizId"}
		}

		// Derive team ID exclusively from the verified token
		teamOID := teamClaims.TeamID
		teamIDHex := teamOID.Hex()

		// Get quiz
		quizColl := config.GetCollection(models.GetQuizCollectionName())
		var quiz models.Quiz
		if err := quizColl.FindOne(ctx, bson.M{"_id": quizOID}).Decode(&quiz); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz not found"}
		}

		// Check quiz status
		if quiz.Status == models.QuizStatusCompleted {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz has already ended"}
		}

		now := time.Now()
		if quiz.ScheduledAt != nil && now.Before(*quiz.ScheduledAt) {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz has not started yet"}
		}
		if quiz.EndedAt != nil && now.After(*quiz.EndedAt) {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz has ended"}
		}

		// Verify team belongs to the quiz's event
		if !teamClaims.EventID.IsZero() && teamClaims.EventID != quiz.EventID {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Unauthorized: team does not belong to this event"}
		}

		// Get team
		teamColl := config.GetCollection("teams")
		var team models.Team
		if err := teamColl.FindOne(ctx, bson.M{"_id": teamOID}).Decode(&team); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Team not found"}
		}

		// Create/update result record
		resultColl := config.GetCollection(models.GetResultCollectionName())
		filter := bson.M{"quizId": quizOID, "teamId": teamOID}
		update := bson.M{
			"$set": bson.M{
				"isConnected": true,
				"socketId":    client.ID,
				"lastSeen":    now,
			},
			"$setOnInsert": bson.M{
				"quizId":         quizOID,
				"teamId":         teamOID,
				"totalScore":     0,
				"score":          0,
				"correctAnswers": 0,
				"wrongAnswers":   0,
				"unanswered":     0,
				"answers":        []interface{}{},
				"joinedAt":       now,
				"createdAt":      now,
			},
		}
		opts := options.Update().SetUpsert(true)
		resultColl.UpdateOne(ctx, filter, update, opts)

		// Check for existing session and disconnect old one (single session enforcement)
		existingSocketID, _ := config.Quiz2Redis.GetTeamSocket(ctx, req.QuizID, teamIDHex)
		if existingSocketID != "" && existingSocketID != client.ID {
			slog.Info("[WS] Disconnecting existing session", "teamId", teamIDHex, "oldSocket", existingSocketID)
			hub.DisconnectClient(existingSocketID, "Another device connected")
		}

		// Add to Redis connections
		config.Quiz2Redis.AddConnectedTeam(ctx, req.QuizID, teamIDHex, client.ID)

		// Join room
		hub.JoinRoom(client.ID, req.QuizID)
		client.SetContext(&ClientContext{
			QuizID:   req.QuizID,
			TeamID:   teamIDHex,
			TeamName: team.TeamName,
			IsAdmin:  false,
		})

		// Notify admin of new connection
		hub.PublishEvent(ctx, req.QuizID, "team:joined", "admin", map[string]interface{}{
			"teamId":      teamIDHex,
			"teamName":    team.TeamName,
			"collegeName": team.CollegeName,
		})

		// Update participant count
		count, _ := config.Quiz2Redis.GetConnectedCount(ctx, req.QuizID)
		hub.PublishEvent(ctx, req.QuizID, "participants:count", "all", map[string]interface{}{
			"count": count,
		})

		// Build quiz state
		quizState := map[string]interface{}{
			"status":               quiz.Status,
			"currentQuestionIndex": quiz.CurrentQuestionIndex,
			"totalQuestions":       len(quiz.Questions),
			"title":                quiz.Title,
		}

		// Include current question if quiz is live
		if quiz.Status == models.QuizStatusLive && quiz.CurrentQuestionIndex >= 0 && quiz.CurrentQuestionIndex < len(quiz.Questions) {
			// Check if QuestionStartedAt is set (prevents nil pointer panic)
			if quiz.QuestionStartedAt == nil {
				quizState["waitingForQuestion"] = true
			} else {
				q := quiz.Questions[quiz.CurrentQuestionIndex]
				elapsed := time.Since(*quiz.QuestionStartedAt).Milliseconds()
				remaining := (int64(q.TimeLimit) * 1000) - elapsed
				if remaining < 0 {
					remaining = 0
				}

				options := make([]OptionPayload, len(q.Options))
				for i, opt := range q.Options {
					options[i] = OptionPayload{Text: opt.Text, Image: opt.Image}
				}

				hasAnswered := config.Quiz2Redis.HasSubmittedAnswer(ctx, req.QuizID, teamIDHex, quiz.CurrentQuestionIndex)

				quizState["currentQuestion"] = QuestionPayload{
					Index:          quiz.CurrentQuestionIndex,
					QuestionText:   q.QuestionText,
					QuestionImage:  q.QuestionImage,
					Options:        options,
					TimeLimit:      q.TimeLimit,
					TotalQuestions: len(quiz.Questions),
					RemainingTime:  int(remaining / 1000),
					HasAnswered:    hasAnswered,
				}
			}
		}

		// Get team stats
		var result models.Result
		resultColl.FindOne(ctx, filter).Decode(&result)

		slog.Info("[WS] Team joined quiz", "teamName", team.TeamName, "quizId", req.QuizID)

		return &WSResponse{
			Event:   msg.Event,
			Success: true,
			Data: map[string]interface{}{
				"quizState": quizState,
				"teamScore": result.TotalScore,
			},
		}
	}
}

// handleTeamSubmitAnswer handles answer submission from a team
func handleTeamSubmitAnswer(hub *Hub) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || ctx.TeamID == "" {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authenticated"}
		}

		var req AnswerSubmission
		if err := json.Unmarshal(msg.Data, &req); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Invalid request"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)
		teamOID, _ := primitive.ObjectIDFromHex(ctx.TeamID)

		// Get current quiz state
		quizColl := config.GetCollection(models.GetQuizCollectionName())
		var quiz models.Quiz
		if err := quizColl.FindOne(bgCtx, bson.M{"_id": quizOID}).Decode(&quiz); err != nil || quiz.Status != models.QuizStatusLive {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz is not active"}
		}

		// Validate question index bounds and active question start time
		if quiz.CurrentQuestionIndex < 0 || quiz.CurrentQuestionIndex >= len(quiz.Questions) || quiz.QuestionStartedAt == nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "No active question"}
		}
		if req.QuestionIndex < 0 || req.QuestionIndex >= len(quiz.Questions) || req.QuestionIndex != quiz.CurrentQuestionIndex {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Invalid question"}
		}

		// Check for duplicate submission (Redis primary, MongoDB fallback)
		isNew, redisErr := config.Quiz2Redis.MarkAnswerSubmitted(bgCtx, ctx.QuizID, ctx.TeamID, req.QuestionIndex)
		if redisErr != nil || !config.IsRedisAvailable() {
			// Redis failed - fall back to MongoDB check
			resultColl := config.GetCollection(models.GetResultCollectionName())
			count, _ := resultColl.CountDocuments(bgCtx, bson.M{
				"quizId":                quizOID,
				"teamId":                teamOID,
				"answers.questionIndex": req.QuestionIndex,
			})
			if count > 0 {
				return &WSResponse{Event: msg.Event, Success: false, Error: "Answer already submitted"}
			}
			slog.Warn("[WS] Redis unavailable, using MongoDB fallback for duplicate check")
		} else if !isNew {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Answer already submitted"}
		}

		// Validate timing (1 second grace period)
		question := quiz.Questions[req.QuestionIndex]
		elapsed := time.Since(*quiz.QuestionStartedAt).Milliseconds()
		timeLimit := int64(question.TimeLimit) * 1000
		if elapsed > timeLimit+1000 {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Time expired"}
		}

		// Calculate score
		isCorrect := req.SelectedOption == question.CorrectOptionIndex
		pointsEarned := 0
		if isCorrect {
			pointsEarned = question.Points
		} else if req.SelectedOption != -1 && question.NegativePoints > 0 {
			pointsEarned = -question.NegativePoints
		}

		// Create answer record
		answer := models.Answer{
			QuestionIndex:  req.QuestionIndex,
			SelectedOption: req.SelectedOption,
			IsCorrect:      isCorrect,
			PointsEarned:   pointsEarned,
			AnsweredAt:     time.Now(),
			ResponseTime:   elapsed,
		}

		// Update result in MongoDB
		result, err := models.UpdateLiveScore(bgCtx, quizOID, teamOID, answer)
		if err != nil || result == nil {
			slog.Error("[WS] Failed to update live score", "quizId", ctx.QuizID, "teamId", ctx.TeamID, "error", err)
			return &WSResponse{Event: msg.Event, Success: false, Error: "Failed to save answer"}
		}

		// Update Redis leaderboard
		config.Quiz2Redis.UpdateLeaderboard(bgCtx, ctx.QuizID, ctx.TeamID, float64(result.TotalScore))

		slog.Info("[WS] Team answered", "teamName", ctx.TeamName, "questionIndex", req.QuestionIndex, "isCorrect", isCorrect, "points", pointsEarned)

		// Notify admin
		hub.PublishEvent(bgCtx, ctx.QuizID, "team:answered", "admin", map[string]interface{}{
			"teamId":        ctx.TeamID,
			"teamName":      ctx.TeamName,
			"questionIndex": req.QuestionIndex,
			"isCorrect":     isCorrect,
			"responseTime":  elapsed,
		})

		return &WSResponse{
			Event:   msg.Event,
			Success: true,
			Data: AnswerResult{
				Success:       true,
				IsCorrect:     isCorrect,
				PointsEarned:  pointsEarned,
				NewTotalScore: result.TotalScore,
			},
		}
	}
}

// handleLeaderboardGet handles leaderboard requests
func handleLeaderboardGet(hub *Hub) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || ctx.QuizID == "" {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not in a quiz"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		leaderboard, _ := models.GetLeaderboard(bgCtx, quizOID, 10)

		return &WSResponse{
			Event:   msg.Event,
			Success: true,
			Data:    map[string]interface{}{"leaderboard": leaderboard},
		}
	}
}
