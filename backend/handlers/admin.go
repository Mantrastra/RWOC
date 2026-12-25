package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/models"
	wsv2 "github.com/vknow360/Rwoc_Backend/websocket/v2"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// LoginAdmin handles admin login
func LoginAdmin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid request body"})
		return
	}

	if body.Email == "" || body.Password == "" {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Email and password are required"})
		return
	}

	ctx := context.Background()
	admin, err := models.FindAdminByEmail(ctx, strings.ToLower(body.Email))
	if err != nil {
		respondJSON(w, 401, map[string]interface{}{"success": false, "error": "Invalid credentials"})
		return
	}

	if !admin.IsActive {
		respondJSON(w, 401, map[string]interface{}{"success": false, "error": "Account is deactivated"})
		return
	}

	if !models.CheckAdminPassword(body.Password, admin.Password) {
		respondJSON(w, 401, map[string]interface{}{"success": false, "error": "Invalid credentials"})
		return
	}

	// Generate JWT token
	token, err := models.GenerateAdminToken(admin)
	if err != nil {
		respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to generate token"})
		return
	}

	// Update last login
	models.UpdateAdminLastLogin(ctx, admin.ID)

	// Log audit
	models.LogAudit(admin.ID, admin.Email, models.AuditActionLogin, "admin", admin.ID, nil, r.RemoteAddr)

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"token":   token,
		"admin": map[string]interface{}{
			"_id":   admin.ID,
			"email": admin.Email,
			"name":  admin.Name,
			"role":  admin.Role,
		},
	})
}

// RegisterAdmin creates a new admin (super_admin only)
func RegisterAdmin(w http.ResponseWriter, r *http.Request) {
	// Get current admin from context
	claims, ok := r.Context().Value("adminClaims").(*models.AdminClaims)
	if !ok || claims.Role != models.RoleSuperAdmin {
		respondJSON(w, 403, map[string]interface{}{"success": false, "error": "Forbidden: Super admin access required"})
		return
	}

	var body struct {
		Email    string           `json:"email"`
		Password string           `json:"password"`
		Name     string           `json:"name"`
		Role     models.AdminRole `json:"role"`
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid request body"})
		return
	}

	if body.Email == "" || body.Password == "" || body.Name == "" {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Email, password, and name are required"})
		return
	}

	// Validate role
	if body.Role == "" {
		body.Role = models.RoleAdmin
	}
	if body.Role != models.RoleSuperAdmin && body.Role != models.RoleAdmin {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid role. Must be 'super_admin' or 'admin'"})
		return
	}

	ctx := context.Background()

	// Check if email already exists
	existing, _ := models.FindAdminByEmail(ctx, strings.ToLower(body.Email))
	if existing != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Email already registered"})
		return
	}

	admin := &models.Admin{
		Email:     strings.ToLower(body.Email),
		Password:  body.Password,
		Name:      body.Name,
		Role:      body.Role,
		CreatedBy: claims.AdminID,
	}

	if err := models.CreateAdmin(ctx, admin); err != nil {
		respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to create admin: " + err.Error()})
		return
	}

	// Log audit
	models.LogAudit(claims.AdminID, claims.Email, models.AuditActionCreate, "admin", admin.ID,
		bson.M{"email": admin.Email, "role": admin.Role}, r.RemoteAddr)

	respondJSON(w, 201, map[string]interface{}{
		"success": true,
		"message": "Admin created successfully",
		"admin": map[string]interface{}{
			"_id":   admin.ID,
			"email": admin.Email,
			"name":  admin.Name,
			"role":  admin.Role,
		},
	})
}

// GetCurrentAdmin returns the current admin profile
func GetCurrentAdmin(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("adminClaims").(*models.AdminClaims)
	if !ok {
		respondJSON(w, 401, map[string]interface{}{"success": false, "error": "Unauthorized"})
		return
	}

	ctx := context.Background()
	admin, err := models.FindAdminByID(ctx, claims.AdminID)
	if err != nil {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Admin not found"})
		return
	}

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"data":    admin,
	})
}

// UpdateCurrentAdmin updates the current admin's profile
func UpdateCurrentAdmin(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("adminClaims").(*models.AdminClaims)
	if !ok {
		respondJSON(w, 401, map[string]interface{}{"success": false, "error": "Unauthorized"})
		return
	}

	var body struct {
		Name            string `json:"name"`
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid request body"})
		return
	}

	ctx := context.Background()
	admin, err := models.FindAdminByID(ctx, claims.AdminID)
	if err != nil {
		respondJSON(w, 404, map[string]interface{}{"success": false, "error": "Admin not found"})
		return
	}

	update := bson.M{}

	if body.Name != "" {
		update["name"] = body.Name
	}

	// Password change
	if body.NewPassword != "" {
		if body.CurrentPassword == "" {
			respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Current password is required"})
			return
		}
		if !models.CheckAdminPassword(body.CurrentPassword, admin.Password) {
			respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Current password is incorrect"})
			return
		}
		hashedPassword, err := models.HashAdminPassword(body.NewPassword)
		if err != nil {
			respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to hash password"})
			return
		}
		update["password"] = hashedPassword
	}

	if len(update) == 0 {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "No updates provided"})
		return
	}

	if err := models.UpdateAdmin(ctx, claims.AdminID, update); err != nil {
		respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to update profile"})
		return
	}

	// Log audit
	models.LogAudit(claims.AdminID, claims.Email, models.AuditActionUpdate, "admin", claims.AdminID, nil, r.RemoteAddr)

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"message": "Profile updated successfully",
	})
}

// ListAdmins returns all admins (super_admin only)
func ListAdmins(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("adminClaims").(*models.AdminClaims)
	if !ok || claims.Role != models.RoleSuperAdmin {
		respondJSON(w, 403, map[string]interface{}{"success": false, "error": "Forbidden: Super admin access required"})
		return
	}

	ctx := context.Background()
	admins, err := models.GetAllAdmins(ctx)
	if err != nil {
		respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to fetch admins"})
		return
	}

	// Ensure we return empty array instead of null
	if admins == nil {
		admins = []models.Admin{}
	}

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"count":   len(admins),
		"data":    admins,
	})
}

// UpdateAdminByID updates an admin by ID (super_admin only)
func UpdateAdminByID(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("adminClaims").(*models.AdminClaims)
	if !ok || claims.Role != models.RoleSuperAdmin {
		respondJSON(w, 403, map[string]interface{}{"success": false, "error": "Forbidden: Super admin access required"})
		return
	}

	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid admin ID"})
		return
	}

	var body struct {
		Name     string           `json:"name"`
		Role     models.AdminRole `json:"role"`
		IsActive *bool            `json:"isActive"`
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid request body"})
		return
	}

	ctx := context.Background()

	// Prevent self-modification via this endpoint
	if id == claims.AdminID {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Use /api/admin/me to update your own profile"})
		return
	}

	update := bson.M{}
	if body.Name != "" {
		update["name"] = body.Name
	}
	if body.Role != "" {
		if body.Role != models.RoleSuperAdmin && body.Role != models.RoleAdmin {
			respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid role"})
			return
		}
		update["role"] = body.Role
	}
	if body.IsActive != nil {
		update["isActive"] = *body.IsActive
	}

	if len(update) == 0 {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "No updates provided"})
		return
	}

	if err := models.UpdateAdmin(ctx, id, update); err != nil {
		respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to update admin"})
		return
	}

	// Log audit
	models.LogAudit(claims.AdminID, claims.Email, models.AuditActionUpdate, "admin", id, update, r.RemoteAddr)

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"message": "Admin updated successfully",
	})
}

// DeleteAdminByID deactivates an admin (super_admin only)
func DeleteAdminByID(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("adminClaims").(*models.AdminClaims)
	if !ok || claims.Role != models.RoleSuperAdmin {
		respondJSON(w, 403, map[string]interface{}{"success": false, "error": "Forbidden: Super admin access required"})
		return
	}

	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, "id"))
	if err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid admin ID"})
		return
	}

	// Prevent self-deletion
	if id == claims.AdminID {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Cannot deactivate yourself"})
		return
	}

	ctx := context.Background()
	if err := models.DeleteAdmin(ctx, id); err != nil {
		respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to deactivate admin"})
		return
	}

	// Log audit
	models.LogAudit(claims.AdminID, claims.Email, models.AuditActionDelete, "admin", id, nil, r.RemoteAddr)

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"message": "Admin deactivated successfully",
	})
}

// GetAuditLogs returns audit logs with pagination
func GetAuditLogs(w http.ResponseWriter, r *http.Request) {
	_, ok := r.Context().Value("adminClaims").(*models.AdminClaims)
	if !ok {
		respondJSON(w, 401, map[string]interface{}{"success": false, "error": "Unauthorized"})
		return
	}

	// Pagination (1-based)
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	if page < 1 {
		page = 1
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit < 1 {
		limit = 50
	} else if limit > 100 {
		limit = 100
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	logs, total, err := models.GetAuditLogs(ctx, page, limit)
	if err != nil {
		respondJSON(w, 500, map[string]interface{}{"success": false, "error": "Failed to fetch audit logs"})
		return
	}
	if logs == nil {
		logs = []models.AuditLog{}
	}

	totalPages := 0
	if total > 0 {
		totalPages = int((total + int64(limit) - 1) / int64(limit))
	}

	respondJSON(w, 200, map[string]interface{}{
		"success":    true,
		"data":       logs,
		"total":      total,
		"totalPages": totalPages,
		"page":       page,
		"limit":      limit,
		"hasPrev":    page > 1,
		"hasNext":    totalPages > 0 && page < totalPages,
	})
}

// ============================================================================
// WEBSOCKET CONTROL HANDLERS
// ============================================================================

// GetWebSocketStatus returns the current WebSocket enabled status
func GetWebSocketStatus(w http.ResponseWriter, r *http.Request) {
	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"enabled": config.IsWebSocketEnabled(),
	})
}

// SetWebSocketStatus enables or disables WebSocket connections
func SetWebSocketStatus(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("adminClaims").(*models.AdminClaims)
	if !ok {
		respondJSON(w, 401, map[string]interface{}{"success": false, "error": "Unauthorized"})
		return
	}

	var body struct {
		Enabled bool `json:"enabled"`
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		respondJSON(w, 400, map[string]interface{}{"success": false, "error": "Invalid request body"})
		return
	}

	config.SetWebSocketEnabled(body.Enabled)

	// If disabled, force disconnect current clients
	if !body.Enabled {
		wsv2.GlobalServerV2.DisconnectAllClients()
	}

	// Log audit
	action := "disabled"
	if body.Enabled {
		action = "enabled"
	}
	models.LogAudit(claims.AdminID, claims.Email, models.AuditActionUpdate, "settings",
		primitive.NilObjectID, bson.M{"websocket": action}, r.RemoteAddr)

	respondJSON(w, 200, map[string]interface{}{
		"success": true,
		"enabled": body.Enabled,
		"message": "WebSocket " + action,
	})
}
