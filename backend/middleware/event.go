package middleware

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// EventContextKey is used to store the event ID in the request context
type EventContextKey string

const (
	EventIDKey   EventContextKey = "eventId"
	EventSlugKey EventContextKey = "eventSlug"
)

// EventSlugMiddleware extracts the event slug from the URL, validates the event exists,
// and injects the EventID into the request context.
func EventSlugMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		slug := chi.URLParam(r, "eventSlug")
		if slug == "" {
			http.Error(w, `{"error": "event slug is required"}`, http.StatusBadRequest)
			return
		}

		// Try Redis cache first
		var eventID primitive.ObjectID
		cacheKey := "event:slug:" + slug

		if client := config.GetRedisClient(); client != nil {
			cached, err := client.Get(r.Context(), cacheKey).Result()
			if err == nil && cached != "" {
				eventID, _ = primitive.ObjectIDFromHex(cached)
			}
		}

		// If not in cache, query MongoDB
		if eventID.IsZero() {
			event, err := models.GetEventBySlug(r.Context(), slug)
			if err != nil {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusNotFound)
				json.NewEncoder(w).Encode(map[string]interface{}{
					"success": false,
					"error":   "event not found",
				})
				return
			}
			eventID = event.ID

			// Cache for 24 hours
			if client := config.GetRedisClient(); client != nil {
				client.Set(r.Context(), cacheKey, eventID.Hex(), 24*60*60*1000000000) // 24h in nanoseconds
			}
		}

		// Inject into context
		ctx := context.WithValue(r.Context(), EventIDKey, eventID)
		ctx = context.WithValue(ctx, EventSlugKey, slug)

		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// GetEventIDFromContext retrieves the event ID from the request context
func GetEventIDFromContext(ctx context.Context) (primitive.ObjectID, bool) {
	eventID, ok := ctx.Value(EventIDKey).(primitive.ObjectID)
	return eventID, ok
}

// GetEventSlugFromContext retrieves the event slug from the request context
func GetEventSlugFromContext(ctx context.Context) (string, bool) {
	slug, ok := ctx.Value(EventSlugKey).(string)
	return slug, ok
}
