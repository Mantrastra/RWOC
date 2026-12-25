package models

import (
	"context"
	"errors"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// Answer represents a single answer in a quiz result
type Answer struct {
	QuestionIndex  int       `bson:"questionIndex" json:"questionIndex"`
	QuestionID     string    `bson:"questionId,omitempty" json:"questionId,omitempty"` // For backward compatibility with static quizzes
	SelectedOption int       `bson:"selectedOption" json:"selectedOption"`             // -1 for unanswered
	UserAnswer     int       `bson:"userAnswer,omitempty" json:"userAnswer,omitempty"` // Legacy field alias for selectedOption
	IsCorrect      bool      `bson:"isCorrect" json:"isCorrect"`
	PointsEarned   int       `bson:"pointsEarned,omitempty" json:"pointsEarned,omitempty"`
	AnsweredAt     time.Time `bson:"answeredAt,omitempty" json:"answeredAt,omitempty"`
	ResponseTime   int64     `bson:"responseTime,omitempty" json:"responseTime,omitempty"` // milliseconds
}

// Result represents a unified quiz result (both static and live)
type Result struct {
	ID     primitive.ObjectID `bson:"_id,omitempty" json:"_id,omitempty"`
	QuizID primitive.ObjectID `bson:"quizId" json:"quizId"`
	TeamID primitive.ObjectID `bson:"teamId" json:"teamId"`

	// Scoring
	TotalScore     int `bson:"totalScore" json:"totalScore"` // Sum of points earned (used for live)
	Score          int `bson:"score" json:"score"`           // Count of correct answers (legacy for static)
	Total          int `bson:"total" json:"total"`           // Total questions
	CorrectAnswers int `bson:"correctAnswers" json:"correctAnswers"`
	WrongAnswers   int `bson:"wrongAnswers" json:"wrongAnswers"`
	Unanswered     int `bson:"unanswered" json:"unanswered"`

	// Answers
	Answers []Answer `bson:"answers,omitempty" json:"answers,omitempty"`

	// Live mode fields
	IsConnected bool      `bson:"isConnected,omitempty" json:"isConnected,omitempty"`
	LastSeen    time.Time `bson:"lastSeen,omitempty" json:"lastSeen,omitempty"`
	SocketID    string    `bson:"socketId,omitempty" json:"socketId,omitempty"`
	JoinedAt    time.Time `bson:"joinedAt,omitempty" json:"joinedAt,omitempty"`
	FinalRank   int       `bson:"finalRank,omitempty" json:"finalRank,omitempty"`

	// Timestamps
	SubmittedAt time.Time `bson:"submittedAt,omitempty" json:"submittedAt,omitempty"`
	CreatedAt   time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt   time.Time `bson:"updatedAt" json:"updatedAt"`
}

// ResultWithTeam includes team information for leaderboard display
type ResultWithTeam struct {
	Result `bson:",inline"`
	Team   *Team `bson:"team,omitempty" json:"teamId,omitempty"`
}

// GetResultCollectionName returns the collection name for results
func GetResultCollectionName() string {
	return "results"
}

// GetLeaderboard retrieves the leaderboard for a quiz
func GetLeaderboard(ctx context.Context, quizID primitive.ObjectID, limit int) ([]ResultWithTeam, error) {
	coll := config.GetCollection(GetResultCollectionName())

	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.M{"quizId": quizID}}},
		{{Key: "$sort", Value: bson.D{{Key: "totalScore", Value: -1}, {Key: "correctAnswers", Value: -1}, {Key: "submittedAt", Value: 1}, {Key: "_id", Value: 1}}}},
		{{Key: "$limit", Value: limit}},
		{{Key: "$lookup", Value: bson.M{
			"from":         "teams",
			"localField":   "teamId",
			"foreignField": "_id",
			"as":           "team",
		}}},
		{{Key: "$unwind", Value: bson.M{"path": "$team", "preserveNullAndEmptyArrays": true}}},
		{{Key: "$project", Value: bson.M{
			"_id":                  1,
			"quizId":               1,
			"teamId":               1,
			"totalScore":           1,
			"score":                1,
			"finalRank":            1,
			"correctAnswers":       1,
			"wrongAnswers":         1,
			"unanswered":           1,
			"isConnected":          1,
			"team._id":             1,
			"team.teamName":        1,
			"team.collegeName":     1,
			"team.teamLeader.name": 1,
		}}},
	}

	cursor, err := coll.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var results []ResultWithTeam
	if err := cursor.All(ctx, &results); err != nil {
		return nil, err
	}
	return results, nil
}

// IsDuplicateResultError reports whether a MongoDB write error indicates that
// a result or answer was already recorded.
func IsDuplicateResultError(err error) bool {
	if err == nil {
		return false
	}
	return mongo.IsDuplicateKeyError(err) || errors.Is(err, mongo.ErrNoDocuments)
}

// BuildLiveAnswerFilter scopes a live answer update so the same questionIndex
// cannot be pushed or scored more than once for a team in a quiz.
func BuildLiveAnswerFilter(quizID, teamID primitive.ObjectID, questionIndex int) bson.M {
	return bson.M{
		"quizId":                quizID,
		"teamId":                teamID,
		"answers.questionIndex": bson.M{"$ne": questionIndex},
	}
}

// UpdateLiveScore updates a team's score for a live quiz answer
func UpdateLiveScore(ctx context.Context, quizID, teamID primitive.ObjectID, answer Answer) (*Result, error) {
	coll := config.GetCollection(GetResultCollectionName())

	incWrong := 0
	incUnanswered := 0
	incCorrect := 0

	if answer.IsCorrect {
		incCorrect = 1
	} else if answer.SelectedOption != -1 {
		incWrong = 1
	} else {
		incUnanswered = 1
	}

	filter := BuildLiveAnswerFilter(quizID, teamID, answer.QuestionIndex)
	update := bson.M{
		"$push": bson.M{"answers": answer},
		"$inc": bson.M{
			"totalScore":     answer.PointsEarned,
			"score":          incCorrect, // Also increment simple score for backward compat
			"correctAnswers": incCorrect,
			"wrongAnswers":   incWrong,
			"unanswered":     incUnanswered,
		},
		"$set": bson.M{"updatedAt": time.Now()},
	}

	opts := options.FindOneAndUpdate().SetReturnDocument(options.After).SetUpsert(true)
	var result Result
	err := coll.FindOneAndUpdate(ctx, filter, update, opts).Decode(&result)
	return &result, err
}

// GetConnectedCount returns the number of connected teams for a live quiz
func GetConnectedCount(ctx context.Context, quizID primitive.ObjectID) (int64, error) {
	coll := config.GetCollection(GetResultCollectionName())
	return coll.CountDocuments(ctx, bson.M{"quizId": quizID, "isConnected": true})
}

// CreateStaticResult creates a result for a static quiz submission
func CreateStaticResult(ctx context.Context, quizID, teamID primitive.ObjectID, answers []Answer, score, total int) (*Result, error) {
	coll := config.GetCollection(GetResultCollectionName())

	correctCount := 0
	wrongCount := 0
	unansweredCount := 0

	for _, a := range answers {
		if a.IsCorrect {
			correctCount++
		} else if a.SelectedOption == -1 || a.UserAnswer == -1 {
			unansweredCount++
		} else {
			wrongCount++
		}
	}

	now := time.Now()
	result := Result{
		ID:             primitive.NewObjectID(),
		QuizID:         quizID,
		TeamID:         teamID,
		TotalScore:     score, // For static, totalScore = score
		Score:          score,
		Total:          total,
		CorrectAnswers: correctCount,
		WrongAnswers:   wrongCount,
		Unanswered:     unansweredCount,
		Answers:        answers,
		SubmittedAt:    now,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	_, err := coll.InsertOne(ctx, result)
	if err != nil {
		return nil, err
	}
	return &result, nil
}

// GetResultsByQuiz retrieves all results for a quiz with team information
func GetResultsByQuiz(ctx context.Context, quizID primitive.ObjectID) ([]bson.M, error) {
	coll := config.GetCollection(GetResultCollectionName())
	pipeline := []bson.M{
		{"$match": bson.M{"quizId": quizID}},
		{"$lookup": bson.M{
			"from":         "teams",
			"localField":   "teamId",
			"foreignField": "_id",
			"as":           "teamId",
		}},
		{"$unwind": bson.M{"path": "$teamId", "preserveNullAndEmptyArrays": true}},
		{"$sort": bson.D{{Key: "totalScore", Value: -1}, {Key: "score", Value: -1}, {Key: "submittedAt", Value: 1}, {Key: "_id", Value: 1}}},
	}

	cursor, err := coll.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var results []bson.M
	if err := cursor.All(ctx, &results); err != nil {
		return nil, err
	}
	return results, nil
}

// EnsureResultIndexes creates necessary indexes for results collection
func EnsureResultIndexes(ctx context.Context) error {
	coll := config.GetCollection(GetResultCollectionName())
	indexes := []mongo.IndexModel{
		{
			Keys:    bson.D{{Key: "quizId", Value: 1}, {Key: "teamId", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
		{
			Keys: bson.D{{Key: "totalScore", Value: -1}, {Key: "correctAnswers", Value: -1}},
		},
		// Compound index for leaderboard queries (covers $match + $sort in pipeline)
		{
			Keys: bson.D{{Key: "quizId", Value: 1}, {Key: "totalScore", Value: -1}, {Key: "correctAnswers", Value: -1}},
		},
	}
	_, err := coll.Indexes().CreateMany(ctx, indexes)
	return err
}

// UpdateResultScore manually adjusts a quiz result score
func UpdateResultScore(ctx context.Context, quizID, teamID primitive.ObjectID, totalScore, correctAnswers int) error {
	coll := config.GetCollection(GetResultCollectionName())
	_, err := coll.UpdateOne(ctx,
		bson.M{"quizId": quizID, "teamId": teamID},
		bson.M{
			"$set": bson.M{
				"totalScore":     totalScore,
				"score":          totalScore, // Synced for consistency
				"correctAnswers": correctAnswers,
				"updatedAt":      time.Now(),
			},
		},
	)
	return err
}
