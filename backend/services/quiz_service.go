package services

import (
	"context"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

type QuizService interface {
	StartQuiz(ctx context.Context, quizID primitive.ObjectID) error
	PauseQuiz(ctx context.Context, quizID primitive.ObjectID) error
	ResumeQuiz(ctx context.Context, quizID primitive.ObjectID) error
	EndQuiz(ctx context.Context, quizID primitive.ObjectID) ([]models.ResultWithTeam, error)
}

type quizService struct {
	// We can add a repository here later if we refactor quizzes too
}

func NewQuizService() QuizService {
	return &quizService{}
}

func (s *quizService) StartQuiz(ctx context.Context, quizID primitive.ObjectID) error {
	coll := config.GetCollection(models.GetQuizCollectionName())
	now := time.Now()
	_, err := coll.UpdateOne(ctx, bson.M{"_id": quizID}, bson.M{
		"$set": bson.M{
			"status":               models.QuizStatusLive,
			"startedAt":            now,
			"currentQuestionIndex": -1,
		},
	})
	if err != nil {
		return err
	}

	var quiz models.Quiz
	coll.FindOne(ctx, bson.M{"_id": quizID}).Decode(&quiz)
	config.Quiz2Redis.SetQuizState(ctx, quizID.Hex(), string(models.QuizStatusLive), -1, now, quiz.AutoAdvance)

	return nil
}

func (s *quizService) PauseQuiz(ctx context.Context, quizID primitive.ObjectID) error {
	coll := config.GetCollection(models.GetQuizCollectionName())
	_, err := coll.UpdateOne(ctx, bson.M{"_id": quizID}, bson.M{"$set": bson.M{"status": models.QuizStatusPaused}})
	return err
}

func (s *quizService) ResumeQuiz(ctx context.Context, quizID primitive.ObjectID) error {
	coll := config.GetCollection(models.GetQuizCollectionName())
	_, err := coll.UpdateOne(ctx, bson.M{"_id": quizID}, bson.M{"$set": bson.M{"status": models.QuizStatusLive}})
	return err
}

func (s *quizService) EndQuiz(ctx context.Context, quizID primitive.ObjectID) ([]models.ResultWithTeam, error) {
	coll := config.GetCollection(models.GetQuizCollectionName())
	now := time.Now()
	_, err := coll.UpdateOne(ctx, bson.M{"_id": quizID}, bson.M{
		"$set": bson.M{"status": models.QuizStatusCompleted, "endedAt": now},
	})
	if err != nil {
		return nil, err
	}

	// Calculate final rankings
	resultColl := config.GetCollection(models.GetResultCollectionName())
	cursor, err := resultColl.Find(ctx, bson.M{"quizId": quizID})
	if err == nil && cursor != nil {
		defer cursor.Close(ctx)
		var results []models.Result
		cursor.All(ctx, &results)
	}
	// Sorting logic could go here, but models.GetLeaderboard is already used

	leaderboard, err := models.GetLeaderboard(ctx, quizID, 10)
	if err != nil {
		return nil, err
	}

	return leaderboard, nil
}
