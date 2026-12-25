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
)

// RegisterAdminHandlers registers all admin-related event handlers
func RegisterAdminHandlers(hub *Hub, timerManager *TimerManager) {
	hub.RegisterHandler("admin:join", handleAdminJoin(hub))
	hub.RegisterHandler("admin:startQuiz", handleAdminStartQuiz(hub, timerManager))
	hub.RegisterHandler("admin:nextQuestion", handleAdminNextQuestion(hub, timerManager))
	hub.RegisterHandler("admin:pauseQuiz", handleAdminPauseQuiz(hub, timerManager))
	hub.RegisterHandler("admin:resumeQuiz", handleAdminResumeQuiz(hub, timerManager))
	hub.RegisterHandler("admin:endQuiz", handleAdminEndQuiz(hub, timerManager))
	hub.RegisterHandler("admin:forceSubmit", handleAdminForceSubmit(hub, timerManager))
	hub.RegisterHandler("admin:showLeaderboard", handleAdminShowLeaderboard(hub))
	hub.RegisterHandler("admin:getLeaderboard", handleAdminGetLeaderboard(hub))
	hub.RegisterHandler("admin:restartQuiz", handleAdminRestartQuiz(hub, timerManager))
}

// handleAdminJoin handles admin joining a quiz control room
func handleAdminJoin(hub *Hub) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		var req AdminJoinRequest
		if err := json.Unmarshal(msg.Data, &req); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Invalid request"}
		}

		if req.QuizID == "" || req.Token == "" {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Missing quizId or token"}
		}

		if _, err := models.ValidateAdminToken(req.Token); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Unauthorized: invalid admin token"}
		}

		ctx := context.Background()
		quizOID, err := primitive.ObjectIDFromHex(req.QuizID)
		if err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Invalid quizId"}
		}

		// Get quiz
		quizColl := config.GetCollection(models.GetQuizCollectionName())
		var quiz models.Quiz
		if err := quizColl.FindOne(ctx, bson.M{"_id": quizOID}).Decode(&quiz); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz not found"}
		}

		// Join rooms
		hub.JoinRoom(client.ID, req.QuizID)
		hub.JoinAdminRoom(client.ID, req.QuizID)
		client.SetContext(&ClientContext{
			QuizID:  req.QuizID,
			IsAdmin: true,
		})

		count, _ := config.Quiz2Redis.GetConnectedCount(ctx, req.QuizID)
		slog.Info("[WS] Admin joined quiz", "quizId", req.QuizID)

		return &WSResponse{
			Event:   msg.Event,
			Success: true,
			Data: map[string]interface{}{
				"quiz":           quiz,
				"connectedCount": count,
			},
		}
	}
}

// handleAdminStartQuiz handles starting a quiz
func handleAdminStartQuiz(hub *Hub, timerManager *TimerManager) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		// Update quiz status
		quizColl := config.GetCollection(models.GetQuizCollectionName())
		now := time.Now()
		quizColl.UpdateOne(bgCtx, bson.M{"_id": quizOID}, bson.M{
			"$set": bson.M{
				"status":               models.QuizStatusLive,
				"mode":                 models.QuizModeLive,
				"startedAt":            now,
				"currentQuestionIndex": -1,
			},
		})

		// Get updated quiz for question count
		var quiz models.Quiz
		quizColl.FindOne(bgCtx, bson.M{"_id": quizOID}).Decode(&quiz)

		// Set Redis quiz state
		config.Quiz2Redis.SetQuizState(bgCtx, ctx.QuizID, string(models.QuizStatusLive), -1, now, quiz.AutoAdvance)

		// Broadcast to all participants
		hub.PublishEvent(bgCtx, ctx.QuizID, "quiz:started", "all", map[string]interface{}{
			"message":        "Quiz has started!",
			"totalQuestions": len(quiz.Questions),
		})

		slog.Info("[WS] Quiz started", "quizId", ctx.QuizID)

		return &WSResponse{Event: msg.Event, Success: true}
	}
}

// handleAdminNextQuestion handles pushing the next question
func handleAdminNextQuestion(hub *Hub, timerManager *TimerManager) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		// Get quiz
		quizColl := config.GetCollection(models.GetQuizCollectionName())
		var quiz models.Quiz
		quizColl.FindOne(bgCtx, bson.M{"_id": quizOID}).Decode(&quiz)

		if quiz.Status != models.QuizStatusLive {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz is not live"}
		}

		nextIndex := quiz.CurrentQuestionIndex + 1
		if nextIndex >= len(quiz.Questions) {
			return &WSResponse{Event: msg.Event, Success: false, Error: "No more questions"}
		}

		// Clear existing timer
		timerManager.ClearTimer(ctx.QuizID)

		// Update quiz in MongoDB
		now := time.Now()
		quizColl.UpdateOne(bgCtx, bson.M{"_id": quizOID}, bson.M{
			"$set": bson.M{
				"currentQuestionIndex": nextIndex,
				"questionStartedAt":    now,
			},
		})

		// Build question payload (without correct answer)
		question := quiz.Questions[nextIndex]
		options := make([]OptionPayload, len(question.Options))
		for i, opt := range question.Options {
			options[i] = OptionPayload{Text: opt.Text, Image: opt.Image}
		}

		questionPayload := QuestionPayload{
			Index:          nextIndex,
			QuestionText:   question.QuestionText,
			QuestionImage:  question.QuestionImage,
			Options:        options,
			TimeLimit:      question.TimeLimit,
			TotalQuestions: len(quiz.Questions),
		}

		// Broadcast to all participants
		hub.PublishEvent(bgCtx, ctx.QuizID, "question:new", "all", questionPayload)

		slog.Info("[WS] Question pushed", "quizId", ctx.QuizID, "index", nextIndex+1, "total", len(quiz.Questions))

		// Set timer for auto-timeout
		timerManager.SetTimer(ctx.QuizID, question.TimeLimit, nextIndex, quiz.AutoAdvance)

		return &WSResponse{
			Event:   msg.Event,
			Success: true,
			Data: map[string]interface{}{
				"questionIndex": nextIndex,
				"timeLimit":     question.TimeLimit,
			},
		}
	}
}

// handleAdminPauseQuiz handles pausing the quiz
func handleAdminPauseQuiz(hub *Hub, timerManager *TimerManager) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		timerManager.ClearTimer(ctx.QuizID)

		quizColl := config.GetCollection(models.GetQuizCollectionName())
		quizColl.UpdateOne(bgCtx, bson.M{"_id": quizOID}, bson.M{"$set": bson.M{"status": models.QuizStatusPaused}})

		hub.PublishEvent(bgCtx, ctx.QuizID, "quiz:paused", "all", map[string]interface{}{
			"message": "Quiz has been paused",
		})

		slog.Info("[WS] Quiz paused", "quizId", ctx.QuizID)

		return &WSResponse{Event: msg.Event, Success: true}
	}
}

// handleAdminResumeQuiz handles resuming the quiz
func handleAdminResumeQuiz(hub *Hub, timerManager *TimerManager) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		quizColl := config.GetCollection(models.GetQuizCollectionName())
		var quiz models.Quiz
		if err := quizColl.FindOne(bgCtx, bson.M{"_id": quizOID}).Decode(&quiz); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz not found"}
		}

		quizColl.UpdateOne(bgCtx, bson.M{"_id": quizOID}, bson.M{"$set": bson.M{"status": models.QuizStatusLive}})

		if quiz.CurrentQuestionIndex >= 0 && quiz.CurrentQuestionIndex < len(quiz.Questions) {
			q := quiz.Questions[quiz.CurrentQuestionIndex]
			if q.TimeLimit > 0 {
				timerManager.StartTimer(ctx.QuizID, quiz.CurrentQuestionIndex, q.TimeLimit, quiz.AutoAdvance)
			}
		}

		hub.PublishEvent(bgCtx, ctx.QuizID, "quiz:resumed", "all", map[string]interface{}{
			"message": "Quiz has resumed",
		})

		slog.Info("[WS] Quiz resumed", "quizId", ctx.QuizID)

		return &WSResponse{Event: msg.Event, Success: true}
	}
}

// handleAdminEndQuiz handles ending the quiz
func handleAdminEndQuiz(hub *Hub, timerManager *TimerManager) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		timerManager.ClearTimer(ctx.QuizID)

		// End quiz and calculate rankings
		EndLiveQuizV2(bgCtx, hub, ctx.QuizID, quizOID)

		return &WSResponse{Event: msg.Event, Success: true}
	}
}

// handleAdminForceSubmit handles force submitting current question
func handleAdminForceSubmit(hub *Hub, timerManager *TimerManager) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		quizColl := config.GetCollection(models.GetQuizCollectionName())
		var quiz models.Quiz
		if err := quizColl.FindOne(bgCtx, bson.M{"_id": quizOID}).Decode(&quiz); err != nil {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz not found"}
		}

		if quiz.Status != models.QuizStatusLive {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Quiz is not live"}
		}

		if quiz.CurrentQuestionIndex < 0 {
			return &WSResponse{Event: msg.Event, Success: false, Error: "No question is active"}
		}

		timerManager.ClearTimer(ctx.QuizID)
		timerManager.HandleTimeout(ctx.QuizID, quiz.CurrentQuestionIndex, quiz.AutoAdvance)

		slog.Info("[WS] Admin force submitted question", "quizId", ctx.QuizID, "index", quiz.CurrentQuestionIndex)

		return &WSResponse{Event: msg.Event, Success: true}
	}
}

// handleAdminShowLeaderboard handles broadcasting leaderboard to all
func handleAdminShowLeaderboard(hub *Hub) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		leaderboard, _ := models.GetLeaderboard(bgCtx, quizOID, 10)

		hub.PublishEvent(bgCtx, ctx.QuizID, "leaderboard:show", "all", map[string]interface{}{
			"leaderboard": leaderboard,
		})

		return &WSResponse{Event: msg.Event, Success: true}
	}
}

// handleAdminGetLeaderboard handles getting leaderboard (admin only)
func handleAdminGetLeaderboard(hub *Hub) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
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

// handleAdminRestartQuiz handles restarting the quiz
func handleAdminRestartQuiz(hub *Hub, timerManager *TimerManager) EventHandler {
	return func(client *Client, msg *WSMessage) *WSResponse {
		ctx := client.GetContext()
		if ctx == nil || !ctx.IsAdmin {
			return &WSResponse{Event: msg.Event, Success: false, Error: "Not authorized"}
		}

		bgCtx := context.Background()
		quizOID, _ := primitive.ObjectIDFromHex(ctx.QuizID)

		timerManager.ClearTimer(ctx.QuizID)

		// Reset quiz state
		quizColl := config.GetCollection(models.GetQuizCollectionName())
		quizColl.UpdateOne(bgCtx, bson.M{"_id": quizOID}, bson.M{
			"$set": bson.M{
				"status":               models.QuizStatusDraft,
				"currentQuestionIndex": -1,
				"startedAt":            nil,
				"endedAt":              nil,
				"questionStartedAt":    nil,
			},
		})

		// Delete results
		config.GetCollection(models.GetResultCollectionName()).DeleteMany(bgCtx, bson.M{"quizId": quizOID})

		// Cleanup Redis
		config.Quiz2Redis.CleanupQuiz(bgCtx, ctx.QuizID)

		// Get updated quiz
		var quiz models.Quiz
		quizColl.FindOne(bgCtx, bson.M{"_id": quizOID}).Decode(&quiz)

		hub.PublishEvent(bgCtx, ctx.QuizID, "quiz:restarted", "all", map[string]interface{}{
			"message": "Quiz has been restarted!",
			"quiz":    quiz,
		})

		slog.Info("[WS] Quiz restarted", "quizId", ctx.QuizID)

		return &WSResponse{
			Event:   msg.Event,
			Success: true,
			Data:    map[string]interface{}{"quiz": quiz},
		}
	}
}
