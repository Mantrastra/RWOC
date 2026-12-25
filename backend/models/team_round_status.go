package models

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// RoundStatus represents a team's status in a specific round
type RoundStatus string

const (
	RoundStatusPending    RoundStatus = "pending"    // Registered, waiting to participate
	RoundStatusEligible   RoundStatus = "eligible"   // Can participate in this round
	RoundStatusCompleted  RoundStatus = "completed"  // Submitted/participated in this round
	RoundStatusQualified  RoundStatus = "qualified"  // Passed to next round
	RoundStatusEliminated RoundStatus = "eliminated" // Did not qualify for next round
)

// TeamRoundStatus tracks a team's status in each round of an event
type TeamRoundStatus struct {
	ID             primitive.ObjectID `bson:"_id,omitempty" json:"_id,omitempty"`
	EventID        primitive.ObjectID `bson:"eventId" json:"eventId"`
	TeamID         primitive.ObjectID `bson:"teamId" json:"teamId"`
	RoundNumber    int                `bson:"roundNumber" json:"roundNumber"`
	Status         RoundStatus        `bson:"status" json:"status"`
	Score          float64            `bson:"score,omitempty" json:"score,omitempty"` // Score achieved in this round
	Rank           int                `bson:"rank,omitempty" json:"rank,omitempty"`   // Rank in this round
	QualifiedAt    *time.Time         `bson:"qualifiedAt,omitempty" json:"qualifiedAt,omitempty"`
	EliminatedAt   *time.Time         `bson:"eliminatedAt,omitempty" json:"eliminatedAt,omitempty"`
	ManualOverride bool               `bson:"manualOverride" json:"manualOverride"` // Was this set manually by admin?
	OverrideBy     primitive.ObjectID `bson:"overrideBy,omitempty" json:"overrideBy,omitempty"`
	Notes          string             `bson:"notes,omitempty" json:"notes,omitempty"`
	CreatedAt      time.Time          `bson:"createdAt" json:"createdAt"`
	UpdatedAt      time.Time          `bson:"updatedAt" json:"updatedAt"`
}

// GetTeamRoundStatusCollectionName returns the collection name
func GetTeamRoundStatusCollectionName() string {
	return "team_round_status"
}

// EnsureTeamRoundStatusIndexes creates necessary indexes
func EnsureTeamRoundStatusIndexes(ctx context.Context) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())

	indexes := []mongo.IndexModel{
		{
			// Unique compound index: one status record per team per round per event
			Keys:    bson.D{{Key: "eventId", Value: 1}, {Key: "teamId", Value: 1}, {Key: "roundNumber", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
		{
			// For querying teams in a specific round
			Keys: bson.D{{Key: "eventId", Value: 1}, {Key: "roundNumber", Value: 1}, {Key: "status", Value: 1}},
		},
		{
			// For leaderboard queries
			Keys: bson.D{{Key: "eventId", Value: 1}, {Key: "roundNumber", Value: 1}, {Key: "score", Value: -1}},
		},
	}

	_, err := coll.Indexes().CreateMany(ctx, indexes)
	return err
}

// CreateTeamRoundStatus creates a new round status record for a team
func CreateTeamRoundStatus(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int, status RoundStatus) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())

	now := time.Now()
	trs := TeamRoundStatus{
		ID:          primitive.NewObjectID(),
		EventID:     eventID,
		TeamID:      teamID,
		RoundNumber: roundNumber,
		Status:      status,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	_, err := coll.InsertOne(ctx, trs)
	return err
}

// GetTeamRoundStatus retrieves a team's status for a specific round
func GetTeamRoundStatus(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int) (*TeamRoundStatus, error) {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	var status TeamRoundStatus
	err := coll.FindOne(ctx, bson.M{
		"eventId":     eventID,
		"teamId":      teamID,
		"roundNumber": roundNumber,
	}).Decode(&status)
	if err != nil {
		return nil, err
	}
	return &status, nil
}

// UpdateTeamRoundStatus updates a team's round status
func UpdateTeamRoundStatus(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int, update bson.M) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	update["updatedAt"] = time.Now()
	_, err := coll.UpdateOne(ctx,
		bson.M{"eventId": eventID, "teamId": teamID, "roundNumber": roundNumber},
		bson.M{"$set": update},
	)
	return err
}

// SetTeamRoundQualified marks a team as qualified for the next round
func SetTeamRoundQualified(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int, score float64, rank int) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	now := time.Now()

	_, err := coll.UpdateOne(ctx,
		bson.M{"eventId": eventID, "teamId": teamID, "roundNumber": roundNumber},
		bson.M{
			"$set": bson.M{
				"status":      RoundStatusQualified,
				"score":       score,
				"rank":        rank,
				"qualifiedAt": now,
				"updatedAt":   now,
			},
		},
		options.Update().SetUpsert(true),
	)
	return err
}

// SetTeamRoundEliminated marks a team as eliminated
func SetTeamRoundEliminated(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int, score float64, rank int) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	now := time.Now()

	_, err := coll.UpdateOne(ctx,
		bson.M{"eventId": eventID, "teamId": teamID, "roundNumber": roundNumber},
		bson.M{
			"$set": bson.M{
				"status":       RoundStatusEliminated,
				"score":        score,
				"rank":         rank,
				"eliminatedAt": now,
				"updatedAt":    now,
			},
		},
		options.Update().SetUpsert(true),
	)
	return err
}

// ErrTeamEliminated is returned when attempting to promote an eliminated team.
var ErrTeamEliminated = errors.New("cannot promote an eliminated team")

// ManuallyPromoteTeam allows admin to manually promote a non-eliminated team
func ManuallyPromoteTeam(ctx context.Context, eventID, teamID, adminID primitive.ObjectID, roundNumber int, notes string) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())

	// Reject if team has been eliminated in this round or any earlier round
	eliminatedCount, err := coll.CountDocuments(ctx, bson.M{
		"eventId":     eventID,
		"teamId":      teamID,
		"roundNumber": bson.M{"$lte": roundNumber},
		"status":      RoundStatusEliminated,
	})
	if err != nil {
		return err
	}
	if eliminatedCount > 0 {
		return ErrTeamEliminated
	}

	now := time.Now()

	_, err = coll.UpdateOne(ctx,
		bson.M{
			"eventId":     eventID,
			"teamId":      teamID,
			"roundNumber": roundNumber,
			"status":      bson.M{"$ne": RoundStatusEliminated},
		},
		bson.M{
			"$set": bson.M{
				"status":         RoundStatusQualified,
				"qualifiedAt":    now,
				"manualOverride": true,
				"overrideBy":     adminID,
				"notes":          notes,
				"updatedAt":      now,
			},
			"$unset": bson.M{"eliminatedAt": ""},
		},
		options.Update().SetUpsert(true),
	)
	if mongo.IsDuplicateKeyError(err) {
		return ErrTeamEliminated
	}
	return err
}

// ManuallyEliminateTeam allows admin to manually eliminate a team
func ManuallyEliminateTeam(ctx context.Context, eventID, teamID, adminID primitive.ObjectID, roundNumber int, notes string) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	now := time.Now()

	_, err := coll.UpdateOne(ctx,
		bson.M{"eventId": eventID, "teamId": teamID, "roundNumber": roundNumber},
		bson.M{
			"$set": bson.M{
				"status":         RoundStatusEliminated,
				"eliminatedAt":   now,
				"manualOverride": true,
				"overrideBy":     adminID,
				"notes":          notes,
				"updatedAt":      now,
			},
			"$unset": bson.M{"qualifiedAt": ""},
		},
		options.Update().SetUpsert(true),
	)
	return err
}

// IsTeamQualifiedForRound checks if a team is qualified for a specific round
func IsTeamQualifiedForRound(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int) bool {
	// For round 1, all registered teams are eligible
	if roundNumber == 1 {
		return true
	}

	// For later rounds, check if they qualified from previous round
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	count, err := coll.CountDocuments(ctx, bson.M{
		"eventId":     eventID,
		"teamId":      teamID,
		"roundNumber": roundNumber - 1,
		"status":      RoundStatusQualified,
	})
	return err == nil && count > 0
}

// IsTeamEliminatedFromRound checks if a team has been eliminated from a specific round
func IsTeamEliminatedFromRound(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int) bool {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	count, err := coll.CountDocuments(ctx, bson.M{
		"eventId":     eventID,
		"teamId":      teamID,
		"roundNumber": roundNumber,
		"status":      RoundStatusEliminated,
	})
	return err == nil && count > 0
}

// GetTeamsByRound retrieves all teams with their status for a specific round
func GetTeamsByRound(ctx context.Context, eventID primitive.ObjectID, roundNumber int, statusFilter *RoundStatus) ([]TeamRoundStatus, error) {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())

	filter := bson.M{"eventId": eventID, "roundNumber": roundNumber}
	if statusFilter != nil {
		filter["status"] = *statusFilter
	}

	cursor, err := coll.Find(ctx, filter, options.Find().SetSort(bson.D{{Key: "rank", Value: 1}}))
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var results []TeamRoundStatus
	if err := cursor.All(ctx, &results); err != nil {
		return nil, err
	}
	return results, nil
}

// GetStatusesByTeam retrieves all round statuses for a team in an event
func GetStatusesByTeam(ctx context.Context, eventID, teamID primitive.ObjectID) ([]TeamRoundStatus, error) {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	cursor, err := coll.Find(ctx, bson.M{"eventId": eventID, "teamId": teamID}, options.Find().SetSort(bson.D{{Key: "roundNumber", Value: 1}}))
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var results []TeamRoundStatus
	if err := cursor.All(ctx, &results); err != nil {
		return nil, err
	}
	return results, nil
}

// GetTeamsByRoundWithDetails retrieves teams with their details for a specific round
func GetTeamsByRoundWithDetails(ctx context.Context, eventID primitive.ObjectID, roundNumber int, statusFilter *RoundStatus) ([]bson.M, error) {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())

	matchStage := bson.M{"eventId": eventID, "roundNumber": roundNumber}
	if statusFilter != nil {
		matchStage["status"] = *statusFilter
	}

	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: matchStage}},
		{{Key: "$lookup", Value: bson.M{
			"from":         "teams",
			"localField":   "teamId",
			"foreignField": "_id",
			"as":           "team",
		}}},
		{{Key: "$unwind", Value: bson.M{"path": "$team", "preserveNullAndEmptyArrays": true}}},
		{{Key: "$sort", Value: bson.D{{Key: "score", Value: -1}, {Key: "rank", Value: 1}, {Key: "_id", Value: 1}}}},
		{{Key: "$project", Value: bson.M{
			"_id":                  1,
			"eventId":              1,
			"teamId":               1,
			"roundNumber":          1,
			"status":               1,
			"score":                1,
			"rank":                 1,
			"qualifiedAt":          1,
			"eliminatedAt":         1,
			"manualOverride":       1,
			"notes":                1,
			"team._id":             1,
			"team.teamName":        1,
			"team.collegeName":     1,
			"team.teamId":          1,
			"team.teamLeader.name": 1,
		}}},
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

// GetRoundSummary returns team counts by status for a round
func GetRoundSummary(ctx context.Context, eventID primitive.ObjectID, roundNumber int) (map[string]int, error) {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())

	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.M{"eventId": eventID, "roundNumber": roundNumber}}},
		{{Key: "$group", Value: bson.M{
			"_id":   "$status",
			"count": bson.M{"$sum": 1},
		}}},
	}

	cursor, err := coll.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	result := make(map[string]int)
	for cursor.Next(ctx) {
		var doc struct {
			Status string `bson:"_id"`
			Count  int    `bson:"count"`
		}
		if err := cursor.Decode(&doc); err != nil {
			continue
		}
		result[doc.Status] = doc.Count
	}
	return result, nil
}

// QualifyTeamsForNextRound qualifies top N teams from a round based on score
// It respects manually promoted/eliminated teams and won't create duplicates
func QualifyTeamsForNextRound(ctx context.Context, eventID primitive.ObjectID, fromRound, limit int) (int, error) {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())

	// First, count how many are already manually qualified
	alreadyQualified, _ := coll.CountDocuments(ctx, bson.M{
		"eventId":     eventID,
		"roundNumber": fromRound,
		"status":      RoundStatusQualified,
	})

	// Adjust limit to account for already qualified teams
	remainingSlots := limit - int(alreadyQualified)
	if remainingSlots <= 0 {
		// Already have enough qualified teams, just eliminate the rest
		now := time.Now()
		_, err := coll.UpdateMany(ctx,
			bson.M{
				"eventId":     eventID,
				"roundNumber": fromRound,
				"status":      bson.M{"$in": []RoundStatus{RoundStatusCompleted, RoundStatusPending, RoundStatusEligible}},
			},
			bson.M{"$set": bson.M{
				"status":       RoundStatusEliminated,
				"eliminatedAt": now,
				"updatedAt":    now,
			}},
		)
		return int(alreadyQualified), err
	}

	// Get teams that haven't been manually promoted/eliminated, sorted by score
	cursor, err := coll.Find(ctx,
		bson.M{
			"eventId":     eventID,
			"roundNumber": fromRound,
			"status":      bson.M{"$in": []RoundStatus{RoundStatusCompleted, RoundStatusPending, RoundStatusEligible}},
		},
		options.Find().SetSort(bson.D{{Key: "score", Value: -1}, {Key: "_id", Value: 1}}).SetLimit(int64(remainingSlots)),
	)
	if err != nil {
		return 0, err
	}
	defer cursor.Close(ctx)

	now := time.Now()
	newlyQualified := 0

	// Get the next rank number (after manually qualified teams)
	rank := int(alreadyQualified) + 1

	for cursor.Next(ctx) {
		var status TeamRoundStatus
		if err := cursor.Decode(&status); err != nil {
			continue
		}

		// Mark as qualified in current round
		_, err := coll.UpdateOne(ctx,
			bson.M{"_id": status.ID},
			bson.M{"$set": bson.M{
				"status":      RoundStatusQualified,
				"rank":        rank,
				"qualifiedAt": now,
				"updatedAt":   now,
			}},
		)
		if err != nil {
			continue
		}

		// Check if next round status already exists (from manual promotion)
		existingNext, _ := coll.CountDocuments(ctx, bson.M{
			"eventId":     eventID,
			"teamId":      status.TeamID,
			"roundNumber": fromRound + 1,
		})

		if existingNext == 0 {
			// Create eligible status for next round only if not exists
			nextRoundStatus := TeamRoundStatus{
				ID:          primitive.NewObjectID(),
				EventID:     eventID,
				TeamID:      status.TeamID,
				RoundNumber: fromRound + 1,
				Status:      RoundStatusEligible,
				CreatedAt:   now,
				UpdatedAt:   now,
			}
			coll.InsertOne(ctx, nextRoundStatus)
		}

		newlyQualified++
		rank++
	}

	// Mark remaining teams as eliminated
	_, err = coll.UpdateMany(ctx,
		bson.M{
			"eventId":     eventID,
			"roundNumber": fromRound,
			"status":      bson.M{"$in": []RoundStatus{RoundStatusCompleted, RoundStatusPending, RoundStatusEligible}},
		},
		bson.M{"$set": bson.M{
			"status":       RoundStatusEliminated,
			"eliminatedAt": now,
			"updatedAt":    now,
		}},
	)

	return int(alreadyQualified) + newlyQualified, err
}

// InitializeTeamForEvent creates round 1 status when a team registers
func InitializeTeamForEvent(ctx context.Context, eventID, teamID primitive.ObjectID) error {
	return CreateTeamRoundStatus(ctx, eventID, teamID, 1, RoundStatusEligible)
}

func UpdateTeamRoundScore(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int, score float64) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	now := time.Now()

	slog.Info("UpdateTeamRoundScore called",
		"eventId", eventID.Hex(),
		"teamId", teamID.Hex(),
		"roundNumber", roundNumber,
		"score", score)

	res, err := coll.UpdateOne(ctx,
		bson.M{"eventId": eventID, "teamId": teamID, "roundNumber": roundNumber},
		bson.M{
			"$set": bson.M{
				"score":     score,
				"status":    RoundStatusCompleted,
				"updatedAt": now,
			},
		},
		options.Update().SetUpsert(true),
	)

	if err != nil {
		slog.Error("UpdateTeamRoundScore failed", "error", err)
	} else {
		slog.Info("UpdateTeamRoundScore success", "matched", res.MatchedCount, "upserted", res.UpsertedCount)
	}

	return err
}

// UpdateTeamRoundScoreOnly updates only the score without changing status
// Use this for rounds like Issues where points accumulate over time
func UpdateTeamRoundScoreOnly(ctx context.Context, eventID, teamID primitive.ObjectID, roundNumber int, score float64) error {
	coll := config.GetCollection(GetTeamRoundStatusCollectionName())
	now := time.Now()

	slog.Info("UpdateTeamRoundScoreOnly called",
		"eventId", eventID.Hex(),
		"teamId", teamID.Hex(),
		"roundNumber", roundNumber,
		"score", score)

	res, err := coll.UpdateOne(ctx,
		bson.M{"eventId": eventID, "teamId": teamID, "roundNumber": roundNumber},
		bson.M{
			"$set": bson.M{
				"score":     score,
				"updatedAt": now,
			},
		},
		options.Update().SetUpsert(true),
	)

	if err != nil {
		slog.Error("UpdateTeamRoundScoreOnly failed", "error", err)
	} else {
		slog.Info("UpdateTeamRoundScoreOnly success", "matched", res.MatchedCount, "upserted", res.UpsertedCount)
	}

	return err
}
