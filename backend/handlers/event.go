package handlers

import (
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/middleware"
	"github.com/vknow360/Rwoc_Backend/models"
	"github.com/vknow360/Rwoc_Backend/services"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// ============================================================================
// EVENT CRUD HANDLERS
// ============================================================================

// CreateEventHandler creates a new event
func (h *EventHandler) CreateEventHandler(w http.ResponseWriter, r *http.Request) {
	var event models.Event
	if err := json.NewDecoder(r.Body).Decode(&event); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if event.Title == "" {
		respondError(w, http.StatusBadRequest, "Title is required")
		return
	}

	if event.Slug == "" {
		respondError(w, http.StatusBadRequest, "Slug is required")
		return
	}

	if err := models.CreateEvent(r.Context(), &event); err != nil {
		slog.Error("Event creation failed", "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to create event")
		return
	}

	respondSuccess(w, http.StatusCreated, event, "Event created successfully")
}

// GetEvents returns all events
func (h *EventHandler) GetEvents(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	// Check if admin
	isAdmin := ctx.Value("adminClaims") != nil

	if isAdmin {
		events, err := models.GetAllEvents(ctx)
		if err != nil {
			respondError(w, http.StatusInternalServerError, "Failed to fetch events")
			return
		}
		// Ensure we return empty array instead of null
		if events == nil {
			events = []map[string]interface{}{}
		}
		respondSuccess(w, http.StatusOK, events, "")
		return
	}

	// Public: only published events
	events, err := models.GetPublishedEvents(ctx)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to fetch events")
		return
	}
	// Ensure we return empty array instead of null
	if events == nil {
		events = []models.EventListItem{}
	}

	for i := range events {
		events[i].PopulateVirtualFields()
	}

	respondSuccess(w, http.StatusOK, events, "")
}

// GetEventByID returns a single event
func (h *EventHandler) GetEventByID(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid event ID")
		return
	}

	event, err := models.GetEvent(r.Context(), id)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	event.PopulateVirtualFields()

	respondSuccess(w, http.StatusOK, event, "")
}

// GetEventBySlugHandler returns an event by its slug (from context)
func (h *EventHandler) GetEventBySlugHandler(w http.ResponseWriter, r *http.Request) {
	eventSlug, ok := middleware.GetEventSlugFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}
	event, err := models.GetEventWithDetailsBySlug(r.Context(), eventSlug)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	respondSuccess(w, http.StatusOK, event, "")
}

var eventDateLayouts = []string{
	time.RFC3339Nano,
	time.RFC3339,
	"2006-01-02T15:04:05",
	"2006-01-02T15:04",
	"2006-01-02",
}

// parseEventDateValue converts an incoming JSON date value into time.Time (or nil for empty/null)
// so MongoDB never stores a raw string in a *time.Time field.
func parseEventDateValue(val interface{}) (interface{}, error) {
	if val == nil {
		return nil, nil
	}

	str, ok := val.(string)
	if !ok {
		return nil, fmt.Errorf("expected ISO date string or null")
	}

	str = strings.TrimSpace(str)
	if str == "" {
		return nil, nil
	}

	for _, layout := range eventDateLayouts {
		if parsed, err := time.Parse(layout, str); err == nil {
			return parsed, nil
		}
	}

	return nil, fmt.Errorf("invalid date format %q", str)
}

// UpdateEventHandler updates an event
func (h *EventHandler) UpdateEventHandler(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid event ID")
		return
	}

	var update map[string]interface{}
	if err := json.NewDecoder(r.Body).Decode(&update); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Strict field validation
	allowedFields := models.GetAllowedEventFields()
	filteredUpdate := make(map[string]interface{})
	for k, v := range update {
		if allowedFields[k] {
			filteredUpdate[k] = v
		}
	}

	// Remove fields that shouldn't be updated directly
	delete(filteredUpdate, "_id")
	delete(filteredUpdate, "createdAt")

	// Parse top-level date fields from ISO/datetime strings to time.Time so MongoDB stores BSON Dates
	for _, dateField := range []string{"registrationStart", "registrationEnd", "eventStart", "eventEnd"} {
		if val, ok := filteredUpdate[dateField]; ok {
			parsed, err := parseEventDateValue(val)
			if err != nil {
				respondError(w, http.StatusBadRequest, fmt.Sprintf("Invalid %s: %v", dateField, err))
				return
			}
			filteredUpdate[dateField] = parsed
		}
	}

	// Parse nested round date fields (startDate, endDate) when rounds are included in the update
	if roundsVal, ok := filteredUpdate["rounds"]; ok && roundsVal != nil {
		if roundsSlice, isSlice := roundsVal.([]interface{}); isSlice {
			for i, item := range roundsSlice {
				roundMap, isMap := item.(map[string]interface{})
				if !isMap {
					continue
				}
				for _, dateField := range []string{"startDate", "endDate"} {
					if val, exists := roundMap[dateField]; exists {
						parsed, err := parseEventDateValue(val)
						if err != nil {
							respondError(w, http.StatusBadRequest, fmt.Sprintf("Invalid rounds[%d].%s: %v", i, dateField, err))
							return
						}
						roundMap[dateField] = parsed
					}
				}
			}
		}
	}

	// Get current event for cache invalidation
	currentEvent, _ := models.GetEvent(r.Context(), id)

	if err := models.UpdateEvent(r.Context(), id, filteredUpdate); err != nil {
		slog.Error("Event update failed", "id", id, "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to update event")
		return
	}

	if currentEvent != nil && config.IsRedisAvailable() {
		config.RedisClient.Del(r.Context(), "event:slug:"+currentEvent.Slug)
	}

	respondSuccess(w, http.StatusOK, nil, "Event updated")
}

// DeleteEventHandler deletes an event
func (h *EventHandler) DeleteEventHandler(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid event ID")
		return
	}

	if err := models.DeleteEvent(r.Context(), id); err != nil {
		slog.Error("Event deletion failed", "id", id, "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to delete event")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Event deleted")
}

// UpdateEventStatus changes the event status
func (h *EventHandler) UpdateEventStatus(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	status := models.EventStatus(req.Status)
	if err := models.UpdateEventStatus(r.Context(), eventID, status); err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to update status")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Event status updated")
}

// AdvanceEventRound moves to the next round
func (h *EventHandler) AdvanceEventRound(w http.ResponseWriter, r *http.Request) {
	// Get eventId from context
	eventID, ok := middleware.GetEventIDFromContext(r.Context())
	if !ok {
		respondError(w, http.StatusBadRequest, "Event context not found")
		return
	}

	event, err := models.GetEvent(r.Context(), eventID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Event not found")
		return
	}

	if err := models.AdvanceToNextRound(r.Context(), eventID, event.CurrentRound); err != nil {
		respondError(w, http.StatusInternalServerError, "Failed to advance round")
		return
	}

	respondSuccess(w, http.StatusOK, nil, "Advanced to next round")
}

// ============================================================================
// EVENT COPY HANDLERS
// ============================================================================

// CopyEventHandler creates a copy of an event (without teams)
func (h *EventHandler) CopyEventHandler(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	sourceID, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid event ID")
		return
	}

	var req struct {
		Slug string `json:"slug"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Slug == "" {
		respondError(w, http.StatusBadRequest, "New slug is required")
		return
	}

	// Get source event
	sourceEvent, err := models.GetEvent(r.Context(), sourceID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Source event not found")
		return
	}

	// Create new event with copied fields
	newEvent := models.Event{
		Slug:              req.Slug,
		Title:             sourceEvent.Title + " (Copy)",
		Description:       sourceEvent.Description,
		Banner:            sourceEvent.Banner,
		Rules:             sourceEvent.Rules,
		Status:            models.EventStatusDraft,
		RegistrationStart: sourceEvent.RegistrationStart,
		RegistrationEnd:   sourceEvent.RegistrationEnd,
		EventStart:        sourceEvent.EventStart,
		EventEnd:          sourceEvent.EventEnd,
		MaxTeams:          sourceEvent.MaxTeams,
		Prizes:            sourceEvent.Prizes,
	}

	if err := models.CreateEvent(r.Context(), &newEvent); err != nil {
		slog.Error("Event copy failed", "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to copy event")
		return
	}

	respondSuccess(w, http.StatusCreated, newEvent, "Event copied successfully")
}

// CopyEventWithTeamsHandler creates a copy of an event including all teams
func (h *EventHandler) CopyEventWithTeamsHandler(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	sourceID, err := primitive.ObjectIDFromHex(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid event ID")
		return
	}

	var req struct {
		Slug     string `json:"slug"`
		IDPrefix string `json:"idPrefix"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Slug == "" {
		respondError(w, http.StatusBadRequest, "New slug is required")
		return
	}

	ctx := r.Context()

	// Get source event
	sourceEvent, err := models.GetEvent(ctx, sourceID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Source event not found")
		return
	}

	// Create new event
	prefix := req.IDPrefix
	if prefix == "" {
		prefix = sourceEvent.IDPrefix
	}

	newEvent := models.Event{
		Slug:              req.Slug,
		Title:             sourceEvent.Title + " (Copy)",
		Description:       sourceEvent.Description,
		Banner:            sourceEvent.Banner,
		Rules:             sourceEvent.Rules,
		Status:            models.EventStatusDraft,
		IDPrefix:          prefix,
		RegistrationStart: sourceEvent.RegistrationStart,
		RegistrationEnd:   sourceEvent.RegistrationEnd,
		EventStart:        sourceEvent.EventStart,
		EventEnd:          sourceEvent.EventEnd,
		MaxTeams:          sourceEvent.MaxTeams,
		Prizes:            sourceEvent.Prizes,
	}

	if err := models.CreateEvent(ctx, &newEvent); err != nil {
		slog.Error("Event copy failed", "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to copy event")
		return
	}

	// Copy teams
	creds, err := models.CopyTeamsToEvent(ctx, sourceID, newEvent.ID, nil)
	if err != nil {
		slog.Error("Failed to copy teams", "error", err)
		// Event was created but teams failed - still return success with warning
		respondSuccess(w, http.StatusCreated, map[string]interface{}{
			"event":       newEvent,
			"teamsCopied": 0,
			"warning":     "Event created but failed to copy teams",
		}, "Event copied with warnings")
		return
	}

	// Send emails with fresh credentials
	for _, c := range creds {
		go services.SendTeamCredentials(newEvent.Title, c.Email, c.Name, c.TeamName, c.TeamID, c.Password)
	}

	respondSuccess(w, http.StatusCreated, map[string]interface{}{
		"event":       newEvent,
		"teamsCopied": len(creds),
	}, "Event and teams copied successfully")
}

// CopyTeamsToEventHandler copies teams from one event to another
func (h *EventHandler) CopyTeamsToEventHandler(w http.ResponseWriter, r *http.Request) {
	sourceIDStr := chi.URLParam(r, "sourceId")
	targetIDStr := chi.URLParam(r, "targetId")

	sourceID, err := primitive.ObjectIDFromHex(sourceIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid source event ID")
		return
	}

	targetID, err := primitive.ObjectIDFromHex(targetIDStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "Invalid target event ID")
		return
	}

	var req struct {
		TeamIDs []string `json:"teamIds"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)

	var teamIDs []primitive.ObjectID
	for _, idStr := range req.TeamIDs {
		if id, err := primitive.ObjectIDFromHex(idStr); err == nil {
			teamIDs = append(teamIDs, id)
		}
	}

	ctx := r.Context()

	// Verify both events exist
	if _, err := models.GetEvent(ctx, sourceID); err != nil {
		respondError(w, http.StatusNotFound, "Source event not found")
		return
	}
	targetEvent, err := models.GetEvent(ctx, targetID)
	if err != nil {
		respondError(w, http.StatusNotFound, "Target event not found")
		return
	}

	// Copy teams
	creds, err := models.CopyTeamsToEvent(ctx, sourceID, targetID, teamIDs)
	if err != nil {
		slog.Error("Failed to copy teams", "error", err)
		respondError(w, http.StatusInternalServerError, "Failed to copy teams")
		return
	}

	// Send emails with fresh credentials
	for _, c := range creds {
		go services.SendTeamCredentials(targetEvent.Title, c.Email, c.Name, c.TeamName, c.TeamID, c.Password)
	}

	respondSuccess(w, http.StatusOK, map[string]interface{}{
		"teamsCopied": len(creds),
	}, "Teams copied successfully")
}
