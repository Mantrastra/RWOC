package models

import (
	"context"
	cryptoRand "crypto/rand"
	"encoding/hex"
	"fmt"
	"math/big"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"golang.org/x/crypto/bcrypt"
)

// TeamClaims represents JWT claims for team authentication
type TeamClaims struct {
	TeamID  primitive.ObjectID `json:"id"`
	EventID primitive.ObjectID `json:"eventId"`
	jwt.RegisteredClaims
}

type Member struct {
	Name        string `bson:"name" json:"name"`
	Branch      string `bson:"branch" json:"branch"`
	Photo       string `bson:"photo,omitempty" json:"photo,omitempty"`
	PhoneNumber string `bson:"phoneNumber" json:"phoneNumber"`
	Email       string `bson:"email" json:"email"`
}

type TeamLeader struct {
	Name        string `bson:"name" json:"name"`
	PhoneNumber string `bson:"phoneNumber" json:"phoneNumber"`
	Email       string `bson:"email" json:"email"`
	Branch      string `bson:"branch" json:"branch"`
	Photo       string `bson:"photo,omitempty" json:"photo,omitempty"`
}

type Team struct {
	ID          primitive.ObjectID `bson:"_id,omitempty" json:"_id,omitempty"`
	EventID     primitive.ObjectID `bson:"eventId" json:"eventId"`
	TeamName    string             `bson:"teamName" json:"teamName"`
	CollegeName string             `bson:"collegeName" json:"collegeName"`
	TeamLeader  TeamLeader         `bson:"teamLeader" json:"teamLeader"`
	Members     []Member           `bson:"members,omitempty" json:"members,omitempty"`
	TeamID      string             `bson:"teamId" json:"teamId"`
	Password    string             `bson:"password,omitempty" json:"-"`
	IsActive    bool               `bson:"isActive" json:"isActive"`
	CreatedAt   time.Time          `bson:"createdAt" json:"createdAt"`
	UpdatedAt   time.Time          `bson:"updatedAt" json:"updatedAt"`
}

func HashPassword(password string) (string, error) {
	bytes, err := bcrypt.GenerateFromPassword([]byte(password), 10)
	return string(bytes), err
}

func CheckPassword(password, hash string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
	return err == nil
}

func GenerateTeamID(ctx context.Context, eventID primitive.ObjectID, prefix string) (string, error) {
	coll := config.GetCollection("teams")
	maxNum := big.NewInt(9000)

	for i := 0; i < 50; i++ {
		n, err := cryptoRand.Int(cryptoRand.Reader, maxNum)
		if err != nil {
			return "", err
		}
		candidate := fmt.Sprintf("Mantrastra%04d", 1000+n.Int64())
		count, err := coll.CountDocuments(ctx, bson.M{
			"eventId": eventID,
			"teamId":  candidate,
		})
		if err == nil && count == 0 {
			return candidate, nil
		}
	}

	return "", fmt.Errorf("failed to generate unique team ID")
}

// GetTeam retrieves a team by ID from the database
func GetTeam(ctx context.Context, id primitive.ObjectID) (*Team, error) {
	coll := config.GetCollection("teams")
	var team Team
	err := coll.FindOne(ctx, bson.M{"_id": id}).Decode(&team)
	if err != nil {
		return nil, err
	}
	return &team, nil
}

// EnsureTeamIndexes creates necessary indexes for teams collection
func EnsureTeamIndexes(ctx context.Context) error {
	coll := config.GetCollection("teams")
	indexes := []mongo.IndexModel{
		{
			Keys:    bson.D{{Key: "eventId", Value: 1}, {Key: "teamId", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
		{
			Keys: bson.D{{Key: "eventId", Value: 1}},
		},
		{
			Keys: bson.D{{Key: "teamLeader.email", Value: 1}},
		},
	}
	_, err := coll.Indexes().CreateMany(ctx, indexes)
	return err
}

// ValidateTeamToken validates a JWT token for a team
func ValidateTeamToken(tokenString string) (*TeamClaims, error) {
	secret := config.AppConfig.JWTSecret

	token, err := jwt.ParseWithClaims(tokenString, &TeamClaims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, jwt.ErrSignatureInvalid
		}
		return []byte(secret), nil
	})

	if err != nil {
		return nil, err
	}

	if claims, ok := token.Claims.(*TeamClaims); ok && token.Valid {
		if claims.TeamID.IsZero() {
			return nil, jwt.ErrTokenInvalidClaims
		}
		return claims, nil
	}

	return nil, jwt.ErrSignatureInvalid
}

type TeamCredentials struct {
	Email    string
	Name     string
	TeamName string
	TeamID   string
	Password string
}

// CopyTeamsToEvent copies teams from sourceEventID to targetEventID
// If teamIDs is provided, only those specific teams are copied
// Returns the list of generated credentials for the new teams
func CopyTeamsToEvent(ctx context.Context, sourceEventID, targetEventID primitive.ObjectID, teamIDs []primitive.ObjectID) ([]TeamCredentials, error) {
	coll := config.GetCollection("teams")

	// Build filter
	filter := bson.M{"eventId": sourceEventID}
	if len(teamIDs) > 0 {
		filter["_id"] = bson.M{"$in": teamIDs}
	}

	// Find teams from source event
	cursor, err := coll.Find(ctx, filter)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var sourceTeams []Team
	if err := cursor.All(ctx, &sourceTeams); err != nil {
		return nil, err
	}

	if len(sourceTeams) == 0 {
		return nil, nil
	}

	// Get target event prefix
	targetEvent, _ := GetEvent(ctx, targetEventID)
	prefix := "RWOC"
	if targetEvent != nil && targetEvent.IDPrefix != "" {
		prefix = targetEvent.IDPrefix
	}

	var credentials []TeamCredentials
	for _, team := range sourceTeams {
		// Generate new credentials
		newTeamID, _ := GenerateTeamID(ctx, targetEventID, prefix)
		rawPassword := generateRandomPassword()
		hashedPassword, _ := HashPassword(rawPassword)

		newTeam := Team{
			ID:          primitive.NewObjectID(),
			EventID:     targetEventID,
			TeamName:    team.TeamName,
			CollegeName: team.CollegeName,
			TeamLeader:  team.TeamLeader,
			Members:     team.Members,
			TeamID:      newTeamID,
			Password:    hashedPassword,
			IsActive:    true,
			CreatedAt:   time.Now(),
			UpdatedAt:   time.Now(),
		}

		_, err := coll.InsertOne(ctx, newTeam)
		if err != nil {
			continue // Skip failed inserts
		}

		// Initialize team for new event
		InitializeTeamForEvent(ctx, targetEventID, newTeam.ID)

		// Collect credentials for handler to send emails
		credentials = append(credentials, TeamCredentials{
			Email:    team.TeamLeader.Email,
			Name:     team.TeamLeader.Name,
			TeamName: team.TeamName,
			TeamID:   newTeamID,
			Password: rawPassword,
		})
	}

	return credentials, nil
}

// generateRandomPassword creates a random 8-character hex password
func generateRandomPassword() string {
	b := make([]byte, 4)
	_, _ = cryptoRand.Read(b)
	return hex.EncodeToString(b)
}
