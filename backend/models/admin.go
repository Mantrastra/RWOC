package models

import (
	"context"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"golang.org/x/crypto/bcrypt"
)

// AdminRole defines the admin role type
type AdminRole string

const (
	RoleSuperAdmin AdminRole = "super_admin"
	RoleAdmin      AdminRole = "admin"
)

// Admin represents an admin user
type Admin struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"_id,omitempty"`
	Email     string             `bson:"email" json:"email"`
	Password  string             `bson:"password" json:"-"`
	Name      string             `bson:"name" json:"name"`
	Role      AdminRole          `bson:"role" json:"role"`
	IsActive  bool               `bson:"isActive" json:"isActive"`
	LastLogin *time.Time         `bson:"lastLogin,omitempty" json:"lastLogin,omitempty"`
	CreatedBy primitive.ObjectID `bson:"createdBy,omitempty" json:"createdBy,omitempty"`
	CreatedAt time.Time          `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time          `bson:"updatedAt" json:"updatedAt"`
}

// AdminClaims represents JWT claims for admin authentication
type AdminClaims struct {
	AdminID primitive.ObjectID `json:"adminId"`
	Email   string             `json:"email"`
	Name    string             `json:"name"`
	Role    AdminRole          `json:"role"`
	jwt.RegisteredClaims
}

// GetAdminCollectionName returns the collection name for admins
func GetAdminCollectionName() string {
	return "admins"
}

// HashAdminPassword hashes a password using bcrypt
func HashAdminPassword(password string) (string, error) {
	bytes, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	return string(bytes), err
}

// CheckAdminPassword compares a password with its hash
func CheckAdminPassword(password, hash string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
	return err == nil
}

// GenerateAdminToken generates a JWT token for an admin
func GenerateAdminToken(admin *Admin) (string, error) {
	expiryMinutes := 15
	if config.AppConfig.JWTAccessExpiry > 0 {
		expiryMinutes = config.AppConfig.JWTAccessExpiry
	}

	claims := AdminClaims{
		AdminID: admin.ID,
		Email:   admin.Email,
		Name:    admin.Name,
		Role:    admin.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Duration(expiryMinutes) * time.Minute)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Subject:   admin.ID.Hex(),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	secret := config.AppConfig.JWTSecret
	return token.SignedString([]byte(secret))
}

// ValidateAdminToken validates a JWT token and returns the claims
func ValidateAdminToken(tokenString string) (*AdminClaims, error) {
	secret := config.AppConfig.JWTSecret

	token, err := jwt.ParseWithClaims(tokenString, &AdminClaims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, jwt.ErrSignatureInvalid
		}
		return []byte(secret), nil
	})

	if err != nil {
		return nil, err
	}

	if claims, ok := token.Claims.(*AdminClaims); ok && token.Valid {
		if claims.AdminID.IsZero() {
			return nil, jwt.ErrTokenInvalidClaims
		}
		if claims.Role != RoleAdmin && claims.Role != RoleSuperAdmin {
			return nil, jwt.ErrTokenInvalidClaims
		}
		return claims, nil
	}

	return nil, jwt.ErrSignatureInvalid
}

// FindAdminByEmail finds an admin by email
func FindAdminByEmail(ctx context.Context, email string) (*Admin, error) {
	coll := config.GetCollection(GetAdminCollectionName())
	var admin Admin
	err := coll.FindOne(ctx, bson.M{"email": email}).Decode(&admin)
	if err != nil {
		return nil, err
	}
	return &admin, nil
}

// FindAdminByID finds an admin by ID
func FindAdminByID(ctx context.Context, id primitive.ObjectID) (*Admin, error) {
	coll := config.GetCollection(GetAdminCollectionName())
	var admin Admin
	err := coll.FindOne(ctx, bson.M{"_id": id}).Decode(&admin)
	if err != nil {
		return nil, err
	}
	return &admin, nil
}

// CreateAdmin creates a new admin
func CreateAdmin(ctx context.Context, admin *Admin) error {
	coll := config.GetCollection(GetAdminCollectionName())

	// Hash password
	hashedPassword, err := HashAdminPassword(admin.Password)
	if err != nil {
		return err
	}
	admin.Password = hashedPassword

	admin.ID = primitive.NewObjectID()
	admin.IsActive = true
	admin.CreatedAt = time.Now()
	admin.UpdatedAt = time.Now()

	_, err = coll.InsertOne(ctx, admin)
	return err
}

// UpdateAdminLastLogin updates the last login time
func UpdateAdminLastLogin(ctx context.Context, adminID primitive.ObjectID) error {
	coll := config.GetCollection(GetAdminCollectionName())
	now := time.Now()
	_, err := coll.UpdateOne(ctx,
		bson.M{"_id": adminID},
		bson.M{"$set": bson.M{"lastLogin": now, "updatedAt": now}},
	)
	return err
}

// GetAllAdmins returns all admins
func GetAllAdmins(ctx context.Context) ([]Admin, error) {
	coll := config.GetCollection(GetAdminCollectionName())
	cursor, err := coll.Find(ctx, bson.M{}, options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}}))
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var admins []Admin
	if err := cursor.All(ctx, &admins); err != nil {
		return nil, err
	}
	return admins, nil
}

// UpdateAdmin updates an admin
func UpdateAdmin(ctx context.Context, id primitive.ObjectID, update bson.M) error {
	coll := config.GetCollection(GetAdminCollectionName())
	update["updatedAt"] = time.Now()
	_, err := coll.UpdateOne(ctx, bson.M{"_id": id}, bson.M{"$set": update})
	return err
}

// DeleteAdmin deactivates an admin (soft delete)
func DeleteAdmin(ctx context.Context, id primitive.ObjectID) error {
	return UpdateAdmin(ctx, id, bson.M{"isActive": false})
}

// EnsureAdminIndexes creates necessary indexes for admin collection
func EnsureAdminIndexes(ctx context.Context) error {
	coll := config.GetCollection(GetAdminCollectionName())
	_, err := coll.Indexes().CreateOne(ctx, mongo.IndexModel{
		Keys:    bson.D{{Key: "email", Value: 1}},
		Options: options.Index().SetUnique(true),
	})
	return err
}

// IsSuperAdmin checks if the admin has super_admin role
func (a *Admin) IsSuperAdmin() bool {
	return a.Role == RoleSuperAdmin
}
