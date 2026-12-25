package handlers

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/middleware"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

func toInt(v interface{}) (int, bool) {
	switch n := v.(type) {
	case int:
		return n, true
	case int32:
		return int(n), true
	case int64:
		return int(n), true
	case float64:
		return int(n), true
	default:
		return 0, false
	}
}

// GetAnalyticsOverview returns high-level dashboard stats
func GetAnalyticsOverview(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	teamsColl := config.GetCollection("teams")
	quizzesColl := config.GetCollection(models.GetQuizCollectionName())
	resultsColl := config.GetCollection(models.GetResultCollectionName())

	// 1. Team Stats
	totalTeams, _ := teamsColl.CountDocuments(ctx, bson.M{})
	activeTeams, _ := teamsColl.CountDocuments(ctx, bson.M{"isActive": true})

	// 2. Quiz Stats
	totalQuizzes, _ := quizzesColl.CountDocuments(ctx, bson.M{})
	liveQuizzes, _ := quizzesColl.CountDocuments(ctx, bson.M{"mode": models.QuizModeLive})

	// 3. Result Stats (Global Average)
	scoreExpr := bson.D{{Key: "$ifNull", Value: bson.A{"$totalScore", "$score"}}}
	pipeline := mongo.Pipeline{
		{{Key: "$group", Value: bson.D{
			{Key: "_id", Value: nil},
			{Key: "avgScore", Value: bson.D{{Key: "$avg", Value: scoreExpr}}},
			{Key: "totalSubmissions", Value: bson.D{{Key: "$sum", Value: 1}}},
		}}},
	}
	cursor, err := resultsColl.Aggregate(ctx, pipeline)
	var avgResult struct {
		AvgScore         float64 `bson:"avgScore"`
		TotalSubmissions int64   `bson:"totalSubmissions"`
	}
	if err != nil {
		slog.Error("Failed to aggregate analytics overview", "error", err)
		respondJSON(w, http.StatusInternalServerError, map[string]interface{}{"success": false, "error": "Failed to fetch analytics"})
		return
	}
	defer cursor.Close(ctx)
	if cursor.Next(ctx) {
		cursor.Decode(&avgResult)
	}

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"stats": map[string]interface{}{
			"totalTeams":       totalTeams,
			"activeTeams":      activeTeams,
			"totalQuizzes":     totalQuizzes,
			"liveQuizzes":      liveQuizzes,
			"staticQuizzes":    totalQuizzes - liveQuizzes,
			"totalSubmissions": avgResult.TotalSubmissions,
			"globalAvgScore":   avgResult.AvgScore,
		},
		"timestamp": time.Now(),
	})
}

// GetQuizAnalytics returns detailed stats for a specific quiz
func GetQuizAnalytics(w http.ResponseWriter, r *http.Request) {
	quizID, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid quiz ID"})
		return
	}

	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondJSON(w, http.StatusBadRequest, map[string]interface{}{"success": false, "error": "Event context not found"})
		return
	}

	ctx := r.Context()
	quizColl := config.GetCollection(models.GetQuizCollectionName())
	resultsColl := config.GetCollection(models.GetResultCollectionName())

	// Get Quiz Details (scoped to event)
	var quiz models.Quiz
	if err := quizColl.FindOne(ctx, bson.M{"_id": quizID, "eventId": eventID}).Decode(&quiz); err != nil {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Quiz not found"})
		return
	}

	// Aggregation for Score Stats
	scoreExpr := bson.D{{Key: "$ifNull", Value: bson.A{"$totalScore", "$score"}}}
	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.M{"quizId": quizID}}},
		{{Key: "$group", Value: bson.D{
			{Key: "_id", Value: nil},
			{Key: "avgScore", Value: bson.D{{Key: "$avg", Value: scoreExpr}}},
			{Key: "minScore", Value: bson.D{{Key: "$min", Value: scoreExpr}}},
			{Key: "maxScore", Value: bson.D{{Key: "$max", Value: scoreExpr}}},
			{Key: "count", Value: bson.D{{Key: "$sum", Value: 1}}},
		}}},
	}

	statsCursor, err := resultsColl.Aggregate(ctx, pipeline)
	if err != nil {
		slog.Error("Failed to aggregate quiz stats", "quizId", quizID, "error", err)
		respondJSON(w, http.StatusInternalServerError, map[string]interface{}{"success": false, "error": "Failed to fetch quiz stats"})
		return
	}
	defer statsCursor.Close(ctx)
	var stats struct {
		AvgScore float64 `bson:"avgScore"`
		MinScore int     `bson:"minScore"`
		MaxScore int     `bson:"maxScore"`
		Count    int     `bson:"count"`
	}
	if statsCursor.Next(ctx) {
		statsCursor.Decode(&stats)
	}

	// Question Analysis (Hardest/Easiest)
	// We need to unwind answers to analyze them
	questionPipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.M{"quizId": quizID}}},
		{{Key: "$unwind", Value: "$answers"}},
		{{Key: "$group", Value: bson.D{
			{Key: "_id", Value: "$answers.questionIndex"},
			{Key: "correctCount", Value: bson.D{{Key: "$sum", Value: bson.D{{Key: "$cond", Value: bson.A{"$answers.isCorrect", 1, 0}}}}}},
			{Key: "totalAttempts", Value: bson.D{{Key: "$sum", Value: 1}}},
			{Key: "avgTime", Value: bson.D{{Key: "$avg", Value: "$answers.responseTime"}}},
		}}},
		{{Key: "$sort", Value: bson.D{{Key: "_id", Value: 1}}}},
	}

	qCursor, err := resultsColl.Aggregate(ctx, questionPipeline)
	if err != nil {
		slog.Error("Failed to aggregate question stats", "quizId", quizID, "error", err)
		respondJSON(w, http.StatusInternalServerError, map[string]interface{}{"success": false, "error": "Failed to fetch question stats"})
		return
	}
	defer qCursor.Close(ctx)
	var questionStats []bson.M
	if err := qCursor.All(ctx, &questionStats); err != nil {
		slog.Error("Failed to decode question stats", "quizId", quizID, "error", err)
		respondJSON(w, http.StatusInternalServerError, map[string]interface{}{"success": false, "error": "Failed to decode question stats"})
		return
	}

	// Map aggregated data back to question text
	var questionsAnalysis []map[string]interface{}
	for _, qs := range questionStats {
		idx, ok := toInt(qs["_id"])
		if !ok || idx < 0 || idx >= len(quiz.Questions) {
			continue
		}
		q := quiz.Questions[idx]
		correct, _ := toInt(qs["correctCount"])
		total, _ := toInt(qs["totalAttempts"])
		percentage := 0.0
		if total > 0 {
			percentage = float64(correct) / float64(total) * 100
		}

		questionsAnalysis = append(questionsAnalysis, map[string]interface{}{
			"questionIndex": idx,
			"text":          q.QuestionText,
			"correctCount":  correct,
			"totalAttempts": total,
			"accuracy":      percentage,
			"avgTime":       qs["avgTime"],
		})
	}

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"quiz": map[string]interface{}{
			"title": quiz.Title,
			"mode":  quiz.Mode,
		},
		"overview": stats,
		"analysis": questionsAnalysis,
	})
}
