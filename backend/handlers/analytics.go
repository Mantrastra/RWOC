package handlers

import (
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
	pipeline := mongo.Pipeline{
		{{Key: "$group", Value: bson.D{
			{Key: "_id", Value: nil},
			{Key: "avgScore", Value: bson.D{{Key: "$avg", Value: "$score"}}},
			{Key: "totalSubmissions", Value: bson.D{{Key: "$sum", Value: 1}}},
		}}},
	}
	cursor, err := resultsColl.Aggregate(ctx, pipeline)
	var avgResult struct {
		AvgScore         float64 `bson:"avgScore"`
		TotalSubmissions int64   `bson:"totalSubmissions"`
	}
	if err == nil && cursor != nil {
		defer cursor.Close(ctx)
		if cursor.Next(ctx) {
			cursor.Decode(&avgResult)
		}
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
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Event context not found"})
		return
	}

	ctx := r.Context()
	quizColl := config.GetCollection(models.GetQuizCollectionName())
	resultsColl := config.GetCollection(models.GetResultCollectionName())

	// Get Quiz Details scoped to event
	var quiz models.Quiz
	if err := quizColl.FindOne(ctx, bson.M{"_id": quizID, "eventId": eventID}).Decode(&quiz); err != nil {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Quiz not found"})
		return
	}

	// Aggregation for Score Stats
	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.M{"quizId": quizID}}},
		{{Key: "$group", Value: bson.D{
			{Key: "_id", Value: nil},
			{Key: "avgScore", Value: bson.D{{Key: "$avg", Value: "$score"}}},
			{Key: "minScore", Value: bson.D{{Key: "$min", Value: "$score"}}},
			{Key: "maxScore", Value: bson.D{{Key: "$max", Value: "$score"}}},
			{Key: "count", Value: bson.D{{Key: "$sum", Value: 1}}},
		}}},
	}

	statsCursor, err := resultsColl.Aggregate(ctx, pipeline)
	var stats struct {
		AvgScore float64 `bson:"avgScore"`
		MinScore int     `bson:"minScore"`
		MaxScore int     `bson:"maxScore"`
		Count    int     `bson:"count"`
	}
	if err == nil && statsCursor != nil {
		defer statsCursor.Close(ctx)
		if statsCursor.Next(ctx) {
			statsCursor.Decode(&stats)
		}
	}

	// Question Analysis (Hardest/Easiest)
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
	var questionStats []bson.M
	if err == nil && qCursor != nil {
		defer qCursor.Close(ctx)
		qCursor.All(ctx, &questionStats)
	}

	// Map aggregated data back to question text
	var questionsAnalysis []map[string]interface{}
	for _, qs := range questionStats {
		idx, okIdx := toInt(qs["_id"])
		correct, okCorrect := toInt(qs["correctCount"])
		total, okTotal := toInt(qs["totalAttempts"])
		if !okIdx || !okCorrect || !okTotal {
			continue
		}
		if idx >= 0 && idx < len(quiz.Questions) {
			q := quiz.Questions[idx]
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
