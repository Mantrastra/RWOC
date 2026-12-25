package models

import (
	"context"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// PointReason describes why points were awarded
type PointReason string

const (
	PointReasonResolved     PointReason = "resolved"      // Successfully fixed issue
	PointReasonFailed       PointReason = "failed"        // PR rejected
	PointReasonHiddenBonus  PointReason = "hidden_bonus"  // Found hidden issue
	PointReasonHiddenFailed PointReason = "hidden_failed" // Hidden issue fix failed
	PointReasonAdjustment   PointReason = "adjustment"    // Manual admin adjustment
)

// PointEntry records a single point transaction
type PointEntry struct {
	IssueID   primitive.ObjectID `bson:"issueId" json:"issueId"`
	Points    int                `bson:"points" json:"points"` // Can be negative
	Reason    PointReason        `bson:"reason" json:"reason"`
	AwardedBy primitive.ObjectID `bson:"awardedBy" json:"awardedBy"` // Admin ID
	AwardedAt time.Time          `bson:"awardedAt" json:"awardedAt"`
	Notes     string             `bson:"notes,omitempty" json:"notes,omitempty"`
}

// TeamPoints tracks a team's score in Round 2
type TeamPoints struct {
	ID      primitive.ObjectID `bson:"_id,omitempty" json:"_id,omitempty"`
	EventID primitive.ObjectID `bson:"eventId" json:"eventId"`
	TeamID  primitive.ObjectID `bson:"teamId" json:"teamId"`

	// Scores
	TotalPoints       int `bson:"totalPoints" json:"totalPoints"`
	IssuesResolved    int `bson:"issuesResolved" json:"issuesResolved"`
	IssuesFailed      int `bson:"issuesFailed" json:"issuesFailed"`
	HiddenIssuesFound int `bson:"hiddenIssuesFound" json:"hiddenIssuesFound"`

	// History
	PointHistory []PointEntry `bson:"pointHistory" json:"pointHistory"`

	// Qualification
	QualifiedFromQuiz  bool `bson:"qualifiedFromQuiz" json:"qualifiedFromQuiz"`   // Qualified for Round 2
	QualifiedForRound3 bool `bson:"qualifiedForRound3" json:"qualifiedForRound3"` // Top 5 for Round 3

	// Timestamps
	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

// LeaderboardEntry represents a team's position on the leaderboard
type LeaderboardEntry struct {
	Rank              int                `json:"rank"`
	TeamID            primitive.ObjectID `json:"teamId"`
	TeamName          string             `json:"teamName"`
	CollegeName       string             `json:"collegeName"`
	TotalPoints       int                `json:"totalPoints"`
	IssuesResolved    int                `json:"issuesResolved"`
	HiddenIssuesFound int                `json:"hiddenIssuesFound"`
}

// GetTeamPointsCollectionName returns the collection name
func GetTeamPointsCollectionName() string {
	return "team_points"
}

// CreateTeamPoints initializes a team's Round 2 record
func CreateTeamPoints(ctx context.Context, eventID, teamID primitive.ObjectID) error {
	coll := config.GetCollection(GetTeamPointsCollectionName())

	now := time.Now()
	tp := TeamPoints{
		ID:                primitive.NewObjectID(),
		EventID:           eventID,
		TeamID:            teamID,
		TotalPoints:       0,
		IssuesResolved:    0,
		IssuesFailed:      0,
		HiddenIssuesFound: 0,
		PointHistory:      []PointEntry{},
		QualifiedFromQuiz: true,
		CreatedAt:         now,
		UpdatedAt:         now,
	}

	_, err := coll.InsertOne(ctx, tp)
	return err
}

// GetTeamPoints retrieves a team's points record
func GetTeamPoints(ctx context.Context, eventID, teamID primitive.ObjectID) (*TeamPoints, error) {
	coll := config.GetCollection(GetTeamPointsCollectionName())
	var tp TeamPoints
	err := coll.FindOne(ctx, bson.M{"eventId": eventID, "teamId": teamID}).Decode(&tp)
	if err != nil {
		return nil, err
	}
	return &tp, nil
}

// AwardPoints adds points to a team and records the transaction
func AwardPoints(ctx context.Context, eventID, teamID, issueID, adminID primitive.ObjectID, points int, reason PointReason, notes string) error {
	coll := config.GetCollection(GetTeamPointsCollectionName())

	entry := PointEntry{
		IssueID:   issueID,
		Points:    points,
		Reason:    reason,
		AwardedBy: adminID,
		AwardedAt: time.Now(),
		Notes:     notes,
	}

	incResolved := 0
	incFailed := 0
	incHidden := 0

	switch reason {
	case PointReasonResolved:
		incResolved = 1
	case PointReasonFailed:
		incFailed = 1
	case PointReasonHiddenBonus:
		incHidden = 1
		incResolved = 1
	case PointReasonHiddenFailed:
		incFailed = 1
	}

	_, err := coll.UpdateOne(ctx,
		bson.M{"eventId": eventID, "teamId": teamID},
		bson.M{
			"$inc": bson.M{
				"totalPoints":       points,
				"issuesResolved":    incResolved,
				"issuesFailed":      incFailed,
				"hiddenIssuesFound": incHidden,
			},
			"$push": bson.M{"pointHistory": entry},
			"$set":  bson.M{"updatedAt": time.Now()},
		},
		options.Update().SetUpsert(true),
	)

	if err != nil {
		return err
	}

	// Fetch updated total points to sync with round status
	var updatedPoints TeamPoints
	if err := coll.FindOne(ctx, bson.M{"eventId": eventID, "teamId": teamID}).Decode(&updatedPoints); err == nil {
		// Round 3 is for Issues - use ScoreOnly to not change status
		UpdateTeamRoundScoreOnly(ctx, eventID, teamID, 3, float64(updatedPoints.TotalPoints))
	}

	// Update Redis leaderboard for instant updates
	if config.IsRedisAvailable() {
		// Issues round is Round 3
		key := "rwoc:round3:" + eventID.Hex() + ":leaderboard"
		config.RedisClient.ZIncrBy(ctx, key, float64(points), teamID.Hex())

		// Invalidate cached leaderboard API responses
		// Uses SCAN to find and delete all leaderboard cache keys for this event
		pattern := "lb:" + eventID.Hex() + ":*"
		iter := config.RedisClient.Scan(ctx, 0, pattern, 100).Iterator()
		for iter.Next(ctx) {
			config.RedisClient.Del(ctx, iter.Val())
		}
	}

	return nil
}

// GetIssuesLeaderboard returns the Round 3 (Issues) leaderboard for an event
// Only shows teams that qualified from Round 2 (not eliminated in earlier rounds)
func GetIssuesLeaderboard(ctx context.Context, eventID primitive.ObjectID, limit int) ([]LeaderboardEntry, error) {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())

	// Check Round 2 status = "qualified" means they passed to Round 3
	// Note: "qualified" means they passed TO the next round, not just participated
	pipeline := mongo.Pipeline{
		// Match teams that qualified FROM Round 2 (to Round 3)
		{{Key: "$match", Value: bson.M{
			"eventId":     eventID,
			"roundNumber": 2,
			"status":      RoundStatusQualified,
		}}},
		// Join with team_points to get their scores
		{{Key: "$lookup", Value: bson.M{
			"from": GetTeamPointsCollectionName(),
			"let":  bson.M{"teamId": "$teamId", "eventId": "$eventId"},
			"pipeline": bson.A{
				bson.M{"$match": bson.M{
					"$expr": bson.M{
						"$and": bson.A{
							bson.M{"$eq": bson.A{"$teamId", "$$teamId"}},
							bson.M{"$eq": bson.A{"$eventId", "$$eventId"}},
						},
					},
				}},
			},
			"as": "points",
		}}},
		// Unwind points (use preserveNullAndEmptyArrays to include teams with 0 points)
		{{Key: "$unwind", Value: bson.M{
			"path":                       "$points",
			"preserveNullAndEmptyArrays": true,
		}}},
		// Join with teams to get team info
		{{Key: "$lookup", Value: bson.M{
			"from":         "teams",
			"localField":   "teamId",
			"foreignField": "_id",
			"as":           "team",
		}}},
		{{Key: "$unwind", Value: "$team"}},
		// Project the fields we need
		{{Key: "$project", Value: bson.M{
			"teamId":            1,
			"teamName":          "$team.teamName",
			"collegeName":       "$team.collegeName",
			"totalPoints":       bson.M{"$ifNull": bson.A{"$points.totalPoints", 0}},
			"issuesResolved":    bson.M{"$ifNull": bson.A{"$points.issuesResolved", 0}},
			"hiddenIssuesFound": bson.M{"$ifNull": bson.A{"$points.hiddenIssuesFound", 0}},
		}}},
		// Sort by points
		{{Key: "$sort", Value: bson.D{
			{Key: "totalPoints", Value: -1},
			{Key: "issuesResolved", Value: -1},
		}}},
		{{Key: "$limit", Value: limit}},
	}

	cursor, err := coll.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var entries []LeaderboardEntry
	rank := 1
	for cursor.Next(ctx) {
		var entry LeaderboardEntry
		if err := cursor.Decode(&entry); err != nil {
			continue
		}
		entry.Rank = rank
		entries = append(entries, entry)
		rank++
	}

	return entries, nil
}

// GetRound2Leaderboard is an alias for backward compatibility
func GetRound2Leaderboard(ctx context.Context, eventID primitive.ObjectID, limit int) ([]LeaderboardEntry, error) {
	return GetIssuesLeaderboard(ctx, eventID, limit)
}

// QualifyTeamsForRound2 creates Round 2 access for top N teams from a quiz
func QualifyTeamsForRound2(ctx context.Context, eventID, quizID primitive.ObjectID, limit int) (int, error) {
	resultColl := config.GetCollection(GetResultCollectionName())
	pointsColl := config.GetCollection(GetTeamPointsCollectionName())

	// Get top teams from quiz results
	cursor, err := resultColl.Find(ctx,
		bson.M{"quizId": quizID},
		options.Find().
			SetSort(bson.D{{Key: "totalScore", Value: -1}, {Key: "correctAnswers", Value: -1}}).
			SetLimit(int64(limit)),
	)
	if err != nil {
		return 0, err
	}
	defer cursor.Close(ctx)

	count := 0
	now := time.Now()

	for cursor.Next(ctx) {
		var result Result
		if err := cursor.Decode(&result); err != nil {
			continue
		}

		// Never qualify teams eliminated in Round 1
		if IsTeamEliminatedFromRound(ctx, eventID, result.TeamID, 1) {
			continue
		}

		// Create or update team points record
		tp := TeamPoints{
			ID:                primitive.NewObjectID(),
			EventID:           eventID,
			TeamID:            result.TeamID,
			TotalPoints:       0,
			PointHistory:      []PointEntry{},
			QualifiedFromQuiz: true,
			CreatedAt:         now,
			UpdatedAt:         now,
		}

		_, err := pointsColl.UpdateOne(ctx,
			bson.M{"eventId": eventID, "teamId": result.TeamID},
			bson.M{"$setOnInsert": tp},
			options.Update().SetUpsert(true),
		)
		if err == nil {
			count++
		}
	}

	return count, nil
}

// QualifyTeamsForRound3 marks top teams for Round 3
func QualifyTeamsForRound3(ctx context.Context, eventID primitive.ObjectID, limit int) (int, error) {
	coll := config.GetCollection(GetTeamPointsCollectionName())

	// First, reset all qualifications
	coll.UpdateMany(ctx,
		bson.M{"eventId": eventID},
		bson.M{"$set": bson.M{"qualifiedForRound3": false}},
	)

	// Get top teams
	cursor, err := coll.Find(ctx,
		bson.M{"eventId": eventID},
		options.Find().
			SetSort(bson.D{{Key: "totalPoints", Value: -1}, {Key: "issuesResolved", Value: -1}}).
			SetLimit(int64(limit)),
	)
	if err != nil {
		return 0, err
	}
	defer cursor.Close(ctx)

	var teamIDs []primitive.ObjectID
	for cursor.Next(ctx) {
		var tp TeamPoints
		if err := cursor.Decode(&tp); err != nil {
			continue
		}
		// Never qualify teams eliminated in Round 1 or Round 2
		if IsTeamEliminatedFromRound(ctx, eventID, tp.TeamID, 1) || IsTeamEliminatedFromRound(ctx, eventID, tp.TeamID, 2) {
			continue
		}
		teamIDs = append(teamIDs, tp.TeamID)
	}

	if len(teamIDs) == 0 {
		return 0, nil
	}

	// Mark as qualified
	result, err := coll.UpdateMany(ctx,
		bson.M{"eventId": eventID, "teamId": bson.M{"$in": teamIDs}},
		bson.M{"$set": bson.M{"qualifiedForRound3": true, "updatedAt": time.Now()}},
	)
	if err != nil {
		return 0, err
	}

	return int(result.ModifiedCount), nil
}

// IsTeamQualifiedForRound2 checks if a team can access Round 2
func IsTeamQualifiedForRound2(ctx context.Context, eventID, teamID primitive.ObjectID) bool {
	coll := config.GetCollection(GetTeamPointsCollectionName())
	count, err := coll.CountDocuments(ctx, bson.M{
		"eventId":           eventID,
		"teamId":            teamID,
		"qualifiedFromQuiz": true,
	})
	return err == nil && count > 0
}

// IsTeamQualifiedForRound3 checks if a team can access Round 3
func IsTeamQualifiedForRound3(ctx context.Context, eventID, teamID primitive.ObjectID) bool {
	coll := config.GetCollection(GetTeamPointsCollectionName())
	count, err := coll.CountDocuments(ctx, bson.M{
		"eventId":            eventID,
		"teamId":             teamID,
		"qualifiedForRound3": true,
	})
	return err == nil && count > 0
}

// EnsureTeamPointsIndexes creates necessary indexes
func EnsureTeamPointsIndexes(ctx context.Context) error {
	coll := config.GetCollection(GetTeamPointsCollectionName())

	indexes := []mongo.IndexModel{
		{
			Keys:    bson.D{{Key: "eventId", Value: 1}, {Key: "teamId", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
		{Keys: bson.D{{Key: "eventId", Value: 1}, {Key: "totalPoints", Value: -1}}},
	}

	_, err := coll.Indexes().CreateMany(ctx, indexes)
	return err
}
