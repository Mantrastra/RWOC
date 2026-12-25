package models

import (
	"context"
	"sort"
	"strings"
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

	filter := bson.M{"quizId": quizID, "teamId": teamID}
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

// BuildQuizParticipationResults merges event teams with quiz results so that
// registered teams without quiz results remain visible in the participation report.
// Attempted teams are ranked first by score; unattempted teams follow sorted by team name.
func BuildQuizParticipationResults(teams []Team, results []Result, quizID primitive.ObjectID, totalQuestions int) ([]bson.M, int) {
	teamMap := make(map[primitive.ObjectID]Team, len(teams))
	for _, t := range teams {
		teamMap[t.ID] = t
	}

	// Copy and sort attempted results: totalScore DESC, score DESC, correctAnswers DESC, submittedAt/createdAt ASC, _id ASC
	sortedResults := make([]Result, len(results))
	copy(sortedResults, results)
	sort.SliceStable(sortedResults, func(i, j int) bool {
		a, b := sortedResults[i], sortedResults[j]
		if a.TotalScore != b.TotalScore {
			return a.TotalScore > b.TotalScore
		}
		if a.Score != b.Score {
			return a.Score > b.Score
		}
		if a.CorrectAnswers != b.CorrectAnswers {
			return a.CorrectAnswers > b.CorrectAnswers
		}
		timeA := a.SubmittedAt
		if timeA.IsZero() {
			timeA = a.CreatedAt
		}
		timeB := b.SubmittedAt
		if timeB.IsZero() {
			timeB = b.CreatedAt
		}
		if !timeA.Equal(timeB) {
			if timeA.IsZero() {
				return false
			}
			if timeB.IsZero() {
				return true
			}
			return timeA.Before(timeB)
		}
		return a.ID.Hex() < b.ID.Hex()
	})

	report := make([]bson.M, 0, len(teams))
	attemptedTeamIDs := make(map[primitive.ObjectID]bool, len(sortedResults))

	for i, r := range sortedResults {
		attemptedTeamIDs[r.TeamID] = true

		total := r.Total
		if total == 0 {
			total = totalQuestions
		}

		entry := bson.M{
			"_id":            r.ID,
			"quizId":         r.QuizID,
			"totalScore":     r.TotalScore,
			"score":          r.Score,
			"total":          total,
			"correctAnswers": r.CorrectAnswers,
			"wrongAnswers":   r.WrongAnswers,
			"unanswered":     r.Unanswered,
			"isConnected":    r.IsConnected,
			"hasAttempted":   true,
			"status":         "attempted",
			"rank":           i + 1,
		}

		if !r.SubmittedAt.IsZero() {
			entry["submittedAt"] = r.SubmittedAt
		}
		if !r.CreatedAt.IsZero() {
			entry["createdAt"] = r.CreatedAt
		}
		if !r.UpdatedAt.IsZero() {
			entry["updatedAt"] = r.UpdatedAt
		}

		if team, ok := teamMap[r.TeamID]; ok {
			entry["teamId"] = team
		} else {
			entry["teamId"] = bson.M{"_id": r.TeamID}
		}

		report = append(report, entry)
	}

	// Collect registered teams without quiz results
	unattemptedTeams := make([]Team, 0)
	for _, t := range teams {
		if !attemptedTeamIDs[t.ID] {
			unattemptedTeams = append(unattemptedTeams, t)
		}
	}

	sort.SliceStable(unattemptedTeams, func(i, j int) bool {
		nameI := strings.ToLower(unattemptedTeams[i].TeamName)
		nameJ := strings.ToLower(unattemptedTeams[j].TeamName)
		if nameI != nameJ {
			return nameI < nameJ
		}
		if unattemptedTeams[i].TeamID != unattemptedTeams[j].TeamID {
			return unattemptedTeams[i].TeamID < unattemptedTeams[j].TeamID
		}
		return unattemptedTeams[i].ID.Hex() < unattemptedTeams[j].ID.Hex()
	})

	for _, t := range unattemptedTeams {
		report = append(report, bson.M{
			"_id":            t.ID,
			"quizId":         quizID,
			"teamId":         t,
			"totalScore":     0,
			"score":          0,
			"total":          totalQuestions,
			"correctAnswers": 0,
			"wrongAnswers":   0,
			"unanswered":     totalQuestions,
			"isConnected":    false,
			"hasAttempted":   false,
			"status":         "not_attempted",
			"rank":           nil,
			"submittedAt":    nil,
			"createdAt":      nil,
			"updatedAt":      nil,
		})
	}

	return report, len(sortedResults)
}

// GetQuizParticipationResults returns all registered teams for an event together with
// their quiz results (if any), ensuring teams without quiz results stay in the report.
func GetQuizParticipationResults(ctx context.Context, eventID, quizID primitive.ObjectID, totalQuestions int) ([]bson.M, int, error) {
	// 1. Fetch all registered teams for this event
	teamsColl := config.GetCollection("teams")
	var teams []Team
	if !eventID.IsZero() {
		teamCursor, err := teamsColl.Find(ctx, bson.M{"eventId": eventID})
		if err != nil {
			return nil, 0, err
		}
		defer teamCursor.Close(ctx)
		if err := teamCursor.All(ctx, &teams); err != nil {
			return nil, 0, err
		}
	}

	// 2. Fetch all quiz results for this quiz
	resultColl := config.GetCollection(GetResultCollectionName())
	resCursor, err := resultColl.Find(ctx, bson.M{"quizId": quizID})
	if err != nil {
		return nil, 0, err
	}
	defer resCursor.Close(ctx)

	var results []Result
	if err := resCursor.All(ctx, &results); err != nil {
		return nil, 0, err
	}

	// 3. Backfill any team info referenced in results that wasn't already in teams
	existingTeams := make(map[primitive.ObjectID]bool, len(teams))
	for _, t := range teams {
		existingTeams[t.ID] = true
	}
	var missingTeamIDs []primitive.ObjectID
	for _, r := range results {
		if !existingTeams[r.TeamID] {
			missingTeamIDs = append(missingTeamIDs, r.TeamID)
			existingTeams[r.TeamID] = true
		}
	}
	if len(missingTeamIDs) > 0 {
		extraCursor, err := teamsColl.Find(ctx, bson.M{"_id": bson.M{"$in": missingTeamIDs}})
		if err == nil {
			defer extraCursor.Close(ctx)
			var extraTeams []Team
			if extraCursor.All(ctx, &extraTeams) == nil {
				teams = append(teams, extraTeams...)
			}
		}
	}

	report, attemptedCount := BuildQuizParticipationResults(teams, results, quizID, totalQuestions)
	return report, attemptedCount, nil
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

// UpdateResultScore manually adjusts a quiz result score (creates a result if team hasn't attempted yet)
func UpdateResultScore(ctx context.Context, quizID, teamID primitive.ObjectID, totalScore, correctAnswers int) error {
	coll := config.GetCollection(GetResultCollectionName())
	now := time.Now()
	_, err := coll.UpdateOne(ctx,
		bson.M{"quizId": quizID, "teamId": teamID},
		bson.M{
			"$set": bson.M{
				"totalScore":     totalScore,
				"score":          totalScore, // Synced for consistency
				"correctAnswers": correctAnswers,
				"updatedAt":      now,
			},
			"$setOnInsert": bson.M{
				"quizId":       quizID,
				"teamId":       teamID,
				"wrongAnswers": 0,
				"unanswered":   0,
				"answers":      []Answer{},
				"submittedAt":  now,
				"createdAt":    now,
			},
		},
		options.Update().SetUpsert(true),
	)
	return err
}
