package services

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// CacheService handles caching operations for performance optimization
type CacheService struct{}

// NewCacheService creates a new cache service instance
func NewCacheService() *CacheService {
	return &CacheService{}
}

// LeaderboardCacheTTL is the time-to-live for cached leaderboard data
const LeaderboardCacheTTL = 30 * time.Second

// getLeaderboardCacheKey generates a cache key for leaderboard data
func getLeaderboardCacheKey(eventID primitive.ObjectID, round, limit int) string {
	return fmt.Sprintf("lb:%s:r%d:l%d", eventID.Hex(), round, limit)
}

// GetCachedIssuesLeaderboard retrieves leaderboard from cache or database
// Uses cache-aside pattern: check cache first, fallback to DB, then cache result
func (c *CacheService) GetCachedIssuesLeaderboard(
	ctx context.Context,
	eventID primitive.ObjectID,
	limit int,
) ([]models.LeaderboardEntry, error) {
	client := config.GetRedisClient()
	if client == nil {
		// Redis not available, fallback to direct DB query
		return models.GetIssuesLeaderboard(ctx, eventID, limit)
	}

	cacheKey := getLeaderboardCacheKey(eventID, 3, limit) // Round 3 = Issues

	// Try cache first
	cached, err := client.Get(ctx, cacheKey).Bytes()
	if err == nil {
		var entries []models.LeaderboardEntry
		if jsonErr := json.Unmarshal(cached, &entries); jsonErr == nil {
			slog.Debug("leaderboard cache hit", "eventId", eventID.Hex())
			return entries, nil
		}
		// Cache data corrupted, continue to DB fetch
		slog.Warn("leaderboard cache corrupted, fetching from DB", "eventId", eventID.Hex())
	}

	// Cache miss - fetch from database
	slog.Debug("leaderboard cache miss", "eventId", eventID.Hex())
	entries, err := models.GetIssuesLeaderboard(ctx, eventID, limit)
	if err != nil {
		return nil, err
	}

	// Store in cache (async to not block response)
	go func() {
		c := config.GetRedisClient()
		if c == nil {
			return
		}
		cacheCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()

		data, marshalErr := json.Marshal(entries)
		if marshalErr != nil {
			slog.Warn("failed to marshal leaderboard for cache", "error", marshalErr)
			return
		}

		if setErr := c.Set(cacheCtx, cacheKey, data, LeaderboardCacheTTL).Err(); setErr != nil {
			slog.Warn("failed to cache leaderboard", "error", setErr)
		}
	}()

	return entries, nil
}

// GetCachedQuizLeaderboard retrieves quiz leaderboard from cache or database
func (c *CacheService) GetCachedQuizLeaderboard(
	ctx context.Context,
	quizID primitive.ObjectID,
	limit int,
) ([]models.ResultWithTeam, error) {
	client := config.GetRedisClient()
	if client == nil {
		return models.GetLeaderboard(ctx, quizID, limit)
	}

	cacheKey := fmt.Sprintf("quiz_lb:%s:l%d", quizID.Hex(), limit)

	// Try cache first
	cached, err := client.Get(ctx, cacheKey).Bytes()
	if err == nil {
		var entries []models.ResultWithTeam
		if jsonErr := json.Unmarshal(cached, &entries); jsonErr == nil {
			return entries, nil
		}
	}

	// Cache miss - fetch from database
	entries, err := models.GetLeaderboard(ctx, quizID, limit)
	if err != nil {
		return nil, err
	}

	// Store in cache
	go func() {
		c := config.GetRedisClient()
		if c == nil {
			return
		}
		cacheCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()

		data, _ := json.Marshal(entries)
		c.Set(cacheCtx, cacheKey, data, LeaderboardCacheTTL).Err()
	}()

	return entries, nil
}

// InvalidateLeaderboard clears leaderboard cache for an event
// Should be called after point updates
func (c *CacheService) InvalidateLeaderboard(ctx context.Context, eventID primitive.ObjectID) error {
	client := config.GetRedisClient()
	if client == nil {
		return nil
	}

	// Use SCAN to find and delete all leaderboard keys for this event
	pattern := fmt.Sprintf("lb:%s:*", eventID.Hex())
	iter := client.Scan(ctx, 0, pattern, 100).Iterator()

	deletedCount := 0
	for iter.Next(ctx) {
		if err := client.Del(ctx, iter.Val()).Err(); err != nil {
			slog.Warn("failed to delete cache key", "key", iter.Val(), "error", err)
		} else {
			deletedCount++
		}
	}

	if deletedCount > 0 {
		slog.Debug("invalidated leaderboard cache", "eventId", eventID.Hex(), "keysDeleted", deletedCount)
	}

	return iter.Err()
}

// InvalidateQuizLeaderboard clears quiz leaderboard cache
func (c *CacheService) InvalidateQuizLeaderboard(ctx context.Context, quizID primitive.ObjectID) error {
	client := config.GetRedisClient()
	if client == nil {
		return nil
	}

	pattern := fmt.Sprintf("quiz_lb:%s:*", quizID.Hex())
	iter := client.Scan(ctx, 0, pattern, 100).Iterator()

	for iter.Next(ctx) {
		client.Del(ctx, iter.Val())
	}

	return iter.Err()
}
