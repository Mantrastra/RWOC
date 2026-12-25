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

// AuditAction defines the type of action being audited
type AuditAction string

const (
	AuditActionCreate AuditAction = "create"
	AuditActionUpdate AuditAction = "update"
	AuditActionDelete AuditAction = "delete"
	AuditActionLogin  AuditAction = "login"
	AuditActionExport AuditAction = "export"
)

// AuditLog represents an audit log entry
type AuditLog struct {
	ID         primitive.ObjectID `bson:"_id,omitempty" json:"_id,omitempty"`
	AdminID    primitive.ObjectID `bson:"adminId" json:"adminId"`
	AdminEmail string             `bson:"adminEmail" json:"adminEmail"`
	Action     AuditAction        `bson:"action" json:"action"`
	Resource   string             `bson:"resource" json:"resource"` // "quiz", "team", "result", "admin"
	ResourceID primitive.ObjectID `bson:"resourceId,omitempty" json:"resourceId,omitempty"`
	Details    bson.M             `bson:"details,omitempty" json:"details,omitempty"`
	IPAddress  string             `bson:"ipAddress,omitempty" json:"ipAddress,omitempty"`
	UserAgent  string             `bson:"userAgent,omitempty" json:"userAgent,omitempty"`
	CreatedAt  time.Time          `bson:"createdAt" json:"createdAt"`
}

// GetAuditCollectionName returns the collection name for audit logs
func GetAuditCollectionName() string {
	return "auditlogs"
}

// CreateAuditLog creates a new audit log entry
func CreateAuditLog(ctx context.Context, log *AuditLog) error {
	coll := config.GetCollection(GetAuditCollectionName())
	log.ID = primitive.NewObjectID()
	log.CreatedAt = time.Now()
	_, err := coll.InsertOne(ctx, log)
	return err
}

// LogAudit is a helper to quickly create an audit log (runs in goroutine)
func LogAudit(adminID primitive.ObjectID, adminEmail string, action AuditAction, resource string, resourceID primitive.ObjectID, details bson.M, ipAddress string) {
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		log := &AuditLog{
			AdminID:    adminID,
			AdminEmail: adminEmail,
			Action:     action,
			Resource:   resource,
			ResourceID: resourceID,
			Details:    details,
			IPAddress:  ipAddress,
		}
		CreateAuditLog(ctx, log)
	}()
}

// GetAuditLogs retrieves audit logs with deterministic pagination
func GetAuditLogs(ctx context.Context, page, limit int) ([]AuditLog, int64, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 {
		limit = 50
	} else if limit > 100 {
		limit = 100
	}

	coll := config.GetCollection(GetAuditCollectionName())

	// Get total count
	total, err := coll.CountDocuments(ctx, bson.M{})
	if err != nil {
		return nil, 0, err
	}

	// Get paginated results with deterministic tie-breaker sort on _id
	skip := int64(page-1) * int64(limit)
	cursor, err := coll.Find(ctx, bson.M{},
		options.Find().
			SetSort(bson.D{{Key: "createdAt", Value: -1}, {Key: "_id", Value: -1}}).
			SetSkip(skip).
			SetLimit(int64(limit)),
	)
	if err != nil {
		return nil, 0, err
	}
	defer cursor.Close(ctx)

	var logs []AuditLog
	if err := cursor.All(ctx, &logs); err != nil {
		return nil, 0, err
	}
	if logs == nil {
		logs = []AuditLog{}
	}

	return logs, total, nil
}

// GetAuditLogsByResource retrieves audit logs for a specific resource
func GetAuditLogsByResource(ctx context.Context, resource string, resourceID primitive.ObjectID) ([]AuditLog, error) {
	coll := config.GetCollection(GetAuditCollectionName())

	filter := bson.M{"resource": resource}
	if !resourceID.IsZero() {
		filter["resourceId"] = resourceID
	}

	cursor, err := coll.Find(ctx, filter,
		options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}, {Key: "_id", Value: -1}}).SetLimit(100),
	)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var logs []AuditLog
	if err := cursor.All(ctx, &logs); err != nil {
		return nil, err
	}
	if logs == nil {
		logs = []AuditLog{}
	}
	return logs, nil
}

// EnsureAuditIndexes creates necessary indexes for audit collection including TTL
func EnsureAuditIndexes(ctx context.Context) error {
	coll := config.GetCollection(GetAuditCollectionName())

	// TTL index: 5 days = 432000 seconds
	indexes := []mongo.IndexModel{
		{
			Keys:    bson.D{{Key: "createdAt", Value: 1}},
			Options: options.Index().SetExpireAfterSeconds(432000), // 5 days
		},
		{
			Keys: bson.D{{Key: "createdAt", Value: -1}, {Key: "_id", Value: -1}},
		},
		{
			Keys: bson.D{{Key: "adminId", Value: 1}},
		},
		{
			Keys: bson.D{{Key: "resource", Value: 1}, {Key: "resourceId", Value: 1}},
		},
	}

	_, err := coll.Indexes().CreateMany(ctx, indexes)
	return err
}
