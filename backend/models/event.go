package models

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// EventStatus defines the event lifecycle
type EventStatus string

const (
	EventStatusDraft        EventStatus = "draft"        // Not visible to users
	EventStatusPublished    EventStatus = "published"    // Visible, registration not open
	EventStatusRegistration EventStatus = "registration" // Registration open
	EventStatusOngoing      EventStatus = "ongoing"      // Event in progress
	EventStatusCompleted    EventStatus = "completed"    // Event finished
)

// Prize represents a prize for event winners
type Prize struct {
	Rank        int    `bson:"rank" json:"rank"`               // 1, 2, 3, etc.
	Title       string `bson:"title" json:"title"`             // "First Place"
	Description string `bson:"description" json:"description"` // "₹10,000 + Certificate"
}

// RoundConfig defines configuration for each round
type RoundConfig struct {
	RoundNumber          int                 `bson:"roundNumber" json:"roundNumber"`
	Name                 string              `bson:"name" json:"name"` // "Quiz Phase", "Issue Resolution"
	Type                 string              `bson:"type" json:"type"` // "quiz", "issues", "submission"
	QuizID               *primitive.ObjectID `bson:"quizId,omitempty" json:"quizId,omitempty"`
	StartDate            *time.Time          `bson:"startDate,omitempty" json:"startDate,omitempty"`
	EndDate              *time.Time          `bson:"endDate,omitempty" json:"endDate,omitempty"`
	QualifyTop           int                 `bson:"qualifyTop,omitempty" json:"qualifyTop,omitempty"`                     // Top N qualify for next round
	LeaderboardPublished bool                `bson:"leaderboardPublished,omitempty" json:"leaderboardPublished,omitempty"` // Whether leaderboard is visible
}

// Event represents a competition containing multiple rounds
type Event struct {
	ID primitive.ObjectID `bson:"_id,omitempty" json:"_id,omitempty"`

	// Slug for URL-friendly identification (unique)
	Slug string `bson:"slug" json:"slug"`

	// Basic Info
	Title       string `bson:"title" json:"title"`
	Description string `bson:"description,omitempty" json:"description,omitempty"`
	Banner      string `bson:"banner,omitempty" json:"banner,omitempty"` // Image URL
	Rules       string `bson:"rules,omitempty" json:"rules,omitempty"`   // Markdown/HTML

	// Status
	Status EventStatus `bson:"status" json:"status"`

	// Customization
	IDPrefix string `bson:"idPrefix,omitempty" json:"idPrefix,omitempty"` // Default prefix for team IDs (e.g., "RWOC")

	// Schedule
	RegistrationStart *time.Time `bson:"registrationStart,omitempty" json:"registrationStart,omitempty"`
	RegistrationEnd   *time.Time `bson:"registrationEnd,omitempty" json:"registrationEnd,omitempty"`
	EventStart        *time.Time `bson:"eventStart,omitempty" json:"eventStart,omitempty"`
	EventEnd          *time.Time `bson:"eventEnd,omitempty" json:"eventEnd,omitempty"`

	// Capacity
	MaxTeams          int `bson:"maxTeams,omitempty" json:"maxTeams,omitempty"`                   // 0 = unlimited
	MaxMembersPerTeam int `bson:"maxMembersPerTeam,omitempty" json:"maxMembersPerTeam,omitempty"` // Default 3 if not set

	// Rounds Configuration
	Rounds []RoundConfig `bson:"rounds,omitempty" json:"rounds,omitempty"`

	// Linked Quizzes (for backward compatibility)
	QuizIDs []primitive.ObjectID `bson:"quizIds,omitempty" json:"quizIds,omitempty"`

	// Prizes
	Prizes []Prize `bson:"prizes,omitempty" json:"prizes,omitempty"`

	// Current Round (for real-time tracking)
	CurrentRound int `bson:"currentRound" json:"currentRound"` // 0 = not started

	// Publishing Controls
	LeaderboardPublished   bool `bson:"leaderboardPublished" json:"leaderboardPublished"`
	FinalRankingsPublished bool `bson:"finalRankingsPublished" json:"finalRankingsPublished"`

	// Timestamps
	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`

	// Virtual fields (not stored in DB)
	IsRegistrationOpen bool `bson:"-" json:"isRegistrationOpen"`
}

// EventListItem is a lightweight event for list views
type EventListItem struct {
	ID                primitive.ObjectID `bson:"_id" json:"_id"`
	Slug              string             `bson:"slug" json:"slug"`
	Title             string             `bson:"title" json:"title"`
	Description       string             `bson:"description,omitempty" json:"description,omitempty"`
	Banner            string             `bson:"banner,omitempty" json:"banner,omitempty"`
	Status            EventStatus        `bson:"status" json:"status"`
	IDPrefix          string             `bson:"idPrefix,omitempty" json:"idPrefix,omitempty"`
	RegistrationStart *time.Time         `bson:"registrationStart,omitempty" json:"registrationStart,omitempty"`
	RegistrationEnd   *time.Time         `bson:"registrationEnd,omitempty" json:"registrationEnd,omitempty"`
	EventStart        *time.Time         `bson:"eventStart,omitempty" json:"eventStart,omitempty"`
	EventEnd          *time.Time         `bson:"eventEnd,omitempty" json:"eventEnd,omitempty"`
	RegisteredCount   int                `bson:"registeredCount" json:"registeredCount"`

	// Virtual fields (not stored in DB)
	IsRegistrationOpen bool `bson:"-" json:"isRegistrationOpen"`
}

// PopulateVirtualFields populates fields that are not stored in the DB
func (e *Event) PopulateVirtualFields() {
	e.IsRegistrationOpen = e.CanRegister()
}

// PopulateVirtualFields populates fields that are not stored in the DB
func (e *EventListItem) PopulateVirtualFields() {
	e.IsRegistrationOpen = e.CanRegister()
}

// CanRegister checks if registration is currently open for EventListItem
func (e *EventListItem) CanRegister() bool {
	if e.Status != EventStatusRegistration {
		return false
	}

	now := time.Now()

	// Block if event has already ended
	if e.EventEnd != nil && now.After(*e.EventEnd) {
		return false
	}

	// Must be within registration window if dates are provided
	if e.RegistrationStart != nil && now.Before(*e.RegistrationStart) {
		return false
	}

	if e.RegistrationEnd != nil && now.After(*e.RegistrationEnd) {
		return false
	}

	// If no dates are provided but status is "registration", allow it
	// Otherwise, if we follow "automatic", we need at least one registration date
	// But according to the model, dates are always filled.
	return e.RegistrationStart != nil && e.RegistrationEnd != nil
}

// GetAllowedEventFields returns the list of BSON tags that are allowed to be updated
func GetAllowedEventFields() map[string]bool {
	// This is a manual list of valid BSON tags from the Event struct
	return map[string]bool{
		"slug":                   true,
		"title":                  true,
		"description":            true,
		"banner":                 true,
		"rules":                  true,
		"status":                 true,
		"registrationStart":      true,
		"registrationEnd":        true,
		"eventStart":             true,
		"eventEnd":               true,
		"maxTeams":               true,
		"maxMembersPerTeam":      true,
		"rounds":                 true,
		"quizIds":                true,
		"prizes":                 true,
		"currentRound":           true,
		"leaderboardPublished":   true,
		"finalRankingsPublished": true,
	}
}

// GetEventCollectionName returns the collection name
func GetEventCollectionName() string {
	return "events"
}

// CreateEvent creates a new event
func CreateEvent(ctx context.Context, event *Event) error {
	coll := config.GetCollection(GetEventCollectionName())

	event.ID = primitive.NewObjectID()
	if event.Status == "" {
		event.Status = EventStatusDraft
	}
	event.CurrentRound = 0
	event.CreatedAt = time.Now()
	event.UpdatedAt = time.Now()

	_, err := coll.InsertOne(ctx, event)
	return err
}

// GetEvent retrieves an event by ID
func GetEvent(ctx context.Context, id primitive.ObjectID) (*Event, error) {
	coll := config.GetCollection(GetEventCollectionName())
	var event Event
	err := coll.FindOne(ctx, bson.M{"_id": id}).Decode(&event)
	if err != nil {
		return nil, err
	}
	return &event, nil
}

// GetPublishedEvents returns all published events
func GetPublishedEvents(ctx context.Context) ([]EventListItem, error) {
	coll := config.GetCollection(GetEventCollectionName())

	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.M{"status": bson.M{"$ne": EventStatusDraft}}}},
		{{Key: "$lookup", Value: bson.M{
			"from": "team_points",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "registrations",
		}}},
		{{Key: "$project", Value: bson.M{
			"title":             1,
			"slug":              1,
			"description":       1,
			"banner":            1,
			"status":            1,
			"idPrefix":          1,
			"registrationStart": 1,
			"registrationEnd":   1,
			"eventStart":        1,
			"eventEnd":          1,
			"maxTeams":          1,
			"registeredCount": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$registrations.count", 0}},
					0,
				},
			},
		}}},
		{{Key: "$sort", Value: bson.M{"eventStart": -1}}},
	}

	cursor, err := coll.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var events []EventListItem
	if err := cursor.All(ctx, &events); err != nil {
		return nil, err
	}
	return events, nil
}

// GetAllEvents returns all events (admin view) with counts
func GetAllEvents(ctx context.Context) ([]map[string]interface{}, error) {
	coll := config.GetCollection(GetEventCollectionName())

	pipeline := mongo.Pipeline{
		{{Key: "$lookup", Value: bson.M{
			"from": "teams",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "team_counts",
		}}},
		{{Key: "$lookup", Value: bson.M{
			"from": "quiz",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "quiz_counts",
		}}},
		{{Key: "$lookup", Value: bson.M{
			"from": "issues",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "issue_counts",
		}}},
		{{Key: "$lookup", Value: bson.M{
			"from": "submissions",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "submission_counts",
		}}},
		{{Key: "$addFields", Value: bson.M{
			"team_count": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$team_counts.count", 0}},
					0,
				},
			},
			"quiz_count": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$quiz_counts.count", 0}},
					0,
				},
			},
			"issue_count": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$issue_counts.count", 0}},
					0,
				},
			},
			"submission_count": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$submission_counts.count", 0}},
					0,
				},
			},
			"isRegistrationOpen": bson.M{
				"$and": []interface{}{
					bson.M{"$eq": []interface{}{"$status", "registration"}},
					bson.M{"$or": []interface{}{
						bson.M{"$not": []interface{}{"$registrationStart"}},
						bson.M{"$lte": []interface{}{"$registrationStart", "$$NOW"}},
					}},
					bson.M{"$or": []interface{}{
						bson.M{"$not": []interface{}{"$registrationEnd"}},
						bson.M{"$gte": []interface{}{"$registrationEnd", "$$NOW"}},
					}},
				},
			},
		}}},
		{{Key: "$project", Value: bson.M{
			"team_counts":       0,
			"quiz_counts":       0,
			"issue_counts":      0,
			"submission_counts": 0,
		}}},
		{{Key: "$sort", Value: bson.M{"createdAt": -1}}},
	}

	cursor, err := coll.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var events []map[string]interface{}
	if err := cursor.All(ctx, &events); err != nil {
		return nil, err
	}
	// Debug logging
	if len(events) > 0 {
		// Just print the first one's counts to console
		// fmt.Printf("DEBUG EVENT 0: %+v\n", events[0])
	}
	return events, nil
}

// UpdateEvent updates an event
func UpdateEvent(ctx context.Context, id primitive.ObjectID, update bson.M) error {
	coll := config.GetCollection(GetEventCollectionName())
	update["updatedAt"] = time.Now()
	_, err := coll.UpdateOne(ctx, bson.M{"_id": id}, bson.M{"$set": update})
	return err
}

// DeleteEvent deletes an event and all associated data (cascading delete)
func DeleteEvent(ctx context.Context, id primitive.ObjectID) error {
	// Collections that have eventId field
	eventLinkedCollections := []string{
		"teams",
		"quiz",
		"issues",
		"submissions",
		"team_round_status",
		"team_points",
	}

	// 1. Delete associated results (which are linked via quizId, not eventId)
	quizColl := config.GetCollection("quiz")
	cursor, err := quizColl.Find(ctx, bson.M{"eventId": id})
	if err == nil {
		defer cursor.Close(ctx)
		var quizIDs []primitive.ObjectID
		for cursor.Next(ctx) {
			var q struct {
				ID primitive.ObjectID `bson:"_id"`
			}
			if err := cursor.Decode(&q); err == nil {
				quizIDs = append(quizIDs, q.ID)
			}
		}

		if len(quizIDs) > 0 {
			resultColl := config.GetCollection("results")
			_, _ = resultColl.DeleteMany(ctx, bson.M{"quizId": bson.M{"$in": quizIDs}})
		}
	}

	// 2. Delete all collections linked directly by eventId
	for _, collName := range eventLinkedCollections {
		coll := config.GetCollection(collName)
		_, err := coll.DeleteMany(ctx, bson.M{"eventId": id})
		if err != nil {
			slog.Error("Failed to delete event-linked data", "collection", collName, "eventId", id, "error", err)
		}
	}

	// 3. Finally delete the event itself
	eventColl := config.GetCollection(GetEventCollectionName())
	_, err = eventColl.DeleteOne(ctx, bson.M{"_id": id})
	return err
}

// UpdateEventStatus changes the event status
func UpdateEventStatus(ctx context.Context, id primitive.ObjectID, status EventStatus) error {
	return UpdateEvent(ctx, id, bson.M{"status": status})
}

// AdvanceToNextRound sets the event's current round to the next round number
// completedRound is the round number that was just completed
func AdvanceToNextRound(ctx context.Context, id primitive.ObjectID, completedRound int) error {
	coll := config.GetCollection(GetEventCollectionName())
	nextRound := completedRound + 1
	res, err := coll.UpdateOne(ctx,
		bson.M{
			"_id": id,
		},
		bson.M{
			"$set": bson.M{
				"currentRound": nextRound,
				"updatedAt":    time.Now(),
			},
		},
	)
	if err != nil {
		return err
	}
	if res.ModifiedCount == 0 {
		return fmt.Errorf("failed to advance round: event not found")
	}
	return nil
}

// SetCurrentRound sets the event's currentRound to a specific value
// Only updates if the new round is greater than the current one (forward progress)
func SetCurrentRound(ctx context.Context, id primitive.ObjectID, roundNum int) error {
	coll := config.GetCollection(GetEventCollectionName())
	// Only update if currentRound is less than roundNum (don't go backwards)
	res, err := coll.UpdateOne(ctx,
		bson.M{
			"_id":          id,
			"currentRound": bson.M{"$lt": roundNum},
		},
		bson.M{
			"$set": bson.M{
				"currentRound": roundNum,
				"updatedAt":    time.Now(),
			},
		},
	)
	if err != nil {
		return err
	}
	// Not an error if no update - might already be at or past this round
	_ = res
	return nil
}

// CanRegister checks if registration is currently open
func (e *Event) CanRegister() bool {
	if e.Status != EventStatusRegistration {
		return false
	}

	now := time.Now()

	// Block if event has already ended
	if e.EventEnd != nil && now.After(*e.EventEnd) {
		return false
	}

	// Must be within registration window if dates are provided
	if e.RegistrationStart != nil && now.Before(*e.RegistrationStart) {
		return false
	}

	if e.RegistrationEnd != nil && now.After(*e.RegistrationEnd) {
		return false
	}

	return e.RegistrationStart != nil && e.RegistrationEnd != nil
}

// GetCurrentRoundConfig returns the configuration for the current round
func (e *Event) GetCurrentRoundConfig() *RoundConfig {
	if e.CurrentRound <= 0 || e.CurrentRound > len(e.Rounds) {
		return nil
	}
	return &e.Rounds[e.CurrentRound-1]
}

// EnsureEventIndexes creates necessary indexes
func EnsureEventIndexes(ctx context.Context) error {
	coll := config.GetCollection(GetEventCollectionName())

	indexes := []mongo.IndexModel{
		{Keys: bson.D{{Key: "status", Value: 1}}},
		{Keys: bson.D{{Key: "eventStart", Value: 1}}},
		{
			Keys:    bson.D{{Key: "slug", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
	}

	_, err := coll.Indexes().CreateMany(ctx, indexes)
	return err
}

// GetEventBySlug retrieves an event by its URL slug
func GetEventBySlug(ctx context.Context, slug string) (*Event, error) {
	coll := config.GetCollection(GetEventCollectionName())
	var event Event
	err := coll.FindOne(ctx, bson.M{"slug": slug}).Decode(&event)
	if err != nil {
		return nil, err
	}
	return &event, nil
}

// GetEventWithDetailsBySlug retrieves an event by slug with all counts
func GetEventWithDetailsBySlug(ctx context.Context, slug string) (map[string]interface{}, error) {
	coll := config.GetCollection(GetEventCollectionName())

	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.M{"slug": slug}}},
		{{Key: "$lookup", Value: bson.M{
			"from": "teams",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "team_counts",
		}}},
		{{Key: "$lookup", Value: bson.M{
			"from": "quiz",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "quiz_counts",
		}}},
		{{Key: "$lookup", Value: bson.M{
			"from": "issues",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "issue_counts",
		}}},
		{{Key: "$lookup", Value: bson.M{
			"from": "submissions",
			"let":  bson.M{"eventId": "$_id"},
			"pipeline": mongo.Pipeline{
				{{Key: "$match", Value: bson.M{
					"$expr": bson.M{"$eq": []interface{}{"$eventId", "$$eventId"}},
				}}},
				{{Key: "$count", Value: "count"}},
			},
			"as": "submission_counts",
		}}},
		{{Key: "$addFields", Value: bson.M{
			"team_count": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$team_counts.count", 0}},
					0,
				},
			},
			"quiz_count": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$quiz_counts.count", 0}},
					0,
				},
			},
			"issue_count": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$issue_counts.count", 0}},
					0,
				},
			},
			"submission_count": bson.M{
				"$ifNull": []interface{}{
					bson.M{"$arrayElemAt": []interface{}{"$submission_counts.count", 0}},
					0,
				},
			},
			"isRegistrationOpen": bson.M{
				"$and": []interface{}{
					bson.M{"$eq": []interface{}{"$status", "registration"}},
					bson.M{"$or": []interface{}{
						bson.M{"$not": []interface{}{"$registrationStart"}},
						bson.M{"$lte": []interface{}{"$registrationStart", "$$NOW"}},
					}},
					bson.M{"$or": []interface{}{
						bson.M{"$not": []interface{}{"$registrationEnd"}},
						bson.M{"$gte": []interface{}{"$registrationEnd", "$$NOW"}},
					}},
				},
			},
		}}},
		{{Key: "$project", Value: bson.M{
			"team_counts":       0,
			"quiz_counts":       0,
			"issue_counts":      0,
			"submission_counts": 0,
		}}},
	}

	cursor, err := coll.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var events []map[string]interface{}
	if err := cursor.All(ctx, &events); err != nil {
		return nil, err
	}

	if len(events) == 0 {
		return nil, mongo.ErrNoDocuments
	}

	return events[0], nil
}
