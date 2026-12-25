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

const (
	defaultLeaderboardLimit = 50
	maxLeaderboardLimit     = 500
)

func normalizeLeaderboardLimit(limit int) int {
	if limit <= 0 {
		return defaultLeaderboardLimit
	}
	if limit > maxLeaderboardLimit {
		return maxLeaderboardLimit
	}
	return limit
}

// getLeaderboardCacheKey generates a cache key scoped by eventID, round, and normalized limit
func getLeaderboardCacheKey(eventID primitive.ObjectID, round, limit int) string {
	if round <= 0 {
		round = 3
	}
	return fmt.Sprintf("lb:%s:r%d:l%d", eventID.Hex(), round, normalizeLeaderboardLimit(limit))
}

// getQuizLeaderboardCacheKey generates a cache key scoped by quizID and normalized limit
func getQuizLeaderboardCacheKey(quizID primitive.ObjectID, limit int) string {
	return fmt.Sprintf("quiz_lb:%s:l%d", quizID.Hex(), normalizeLeaderboardLimit(limit))
}

// GetCachedIssuesLeaderboard retrieves the Round 3 issues leaderboard from cache or database
// Uses cache-aside pattern: check cache first, fallback to DB, then cache result
func (c *CacheService) GetCachedIssuesLeaderboard(
	ctx context.Context,
	eventID primitive.ObjectID,
	limit int,
) ([]models.LeaderboardEntry, error) {
	return c.GetCachedIssuesLeaderboardForRound(ctx, eventID, 3, limit)
}

// GetCachedIssuesLeaderboardForRound retrieves an event/round leaderboard from cache or database,
// keying by eventID, round, and normalized limit so different events, rounds, and limits never collide.
func (c *CacheService) GetCachedIssuesLeaderboardForRound(
	ctx context.Context,
	eventID primitive.ObjectID,
	round int,
	limit int,
) ([]models.LeaderboardEntry, error) {
	normalizedLimit := normalizeLeaderboardLimit(limit)
	if !config.IsRedisAvailable() || eventID.IsZero() {
		// Redis not available or zero eventID, fallback to direct DB query
		return models.GetIssuesLeaderboard(ctx, eventID, normalizedLimit)
	}

	cacheKey := getLeaderboardCacheKey(eventID, round, normalizedLimit)

	// Try cache first
	cached, err := config.RedisClient.Get(ctx, cacheKey).Bytes()
	if err == nil {
		var entries []models.LeaderboardEntry
		if jsonErr := json.Unmarshal(cached, &entries); jsonErr == nil {
			slog.Debug("leaderboard cache hit", "eventId", eventID.Hex(), "round", round, "limit", normalizedLimit)
			return entries, nil
		}
		// Cache data corrupted, continue to DB fetch
		slog.Warn("leaderboard cache corrupted, fetching from DB", "eventId", eventID.Hex(), "round", round, "limit", normalizedLimit)
	}

	// Cache miss - fetch from database
	slog.Debug("leaderboard cache miss", "eventId", eventID.Hex(), "round", round, "limit", normalizedLimit)
	entries, err := models.GetIssuesLeaderboard(ctx, eventID, normalizedLimit)
	if err != nil {
		return nil, err
	}

	// Store in cache (async to not block response)
	go func() {
		if !config.IsRedisAvailable() {
			return
		}
		cacheCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()

		data, marshalErr := json.Marshal(entries)
		if marshalErr != nil {
			slog.Warn("failed to marshal leaderboard for cache", "error", marshalErr)
			return
		}

		if setErr := config.RedisClient.Set(cacheCtx, cacheKey, data, LeaderboardCacheTTL).Err(); setErr != nil {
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
	normalizedLimit := normalizeLeaderboardLimit(limit)
	if !config.IsRedisAvailable() || quizID.IsZero() {
		return models.GetLeaderboard(ctx, quizID, normalizedLimit)
	}

	cacheKey := getQuizLeaderboardCacheKey(quizID, normalizedLimit)

	// Try cache first
	cached, err := config.RedisClient.Get(ctx, cacheKey).Bytes()
	if err == nil {
		var entries []models.ResultWithTeam
		if jsonErr := json.Unmarshal(cached, &entries); jsonErr == nil {
			return entries, nil
		}
	}

	// Cache miss - fetch from database
	entries, err := models.GetLeaderboard(ctx, quizID, normalizedLimit)
	if err != nil {
		return nil, err
	}

	// Store in cache
	go func() {
		if !config.IsRedisAvailable() {
			return
		}
		cacheCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()

		data, marshalErr := json.Marshal(entries)
		if marshalErr != nil {
			slog.Warn("failed to marshal quiz leaderboard for cache", "error", marshalErr)
			return
		}
		if setErr := config.RedisClient.Set(cacheCtx, cacheKey, data, LeaderboardCacheTTL).Err(); setErr != nil {
			slog.Warn("failed to cache quiz leaderboard", "error", setErr)
		}
	}()

	return entries, nil
}

// InvalidateLeaderboard clears all cached leaderboard variants (all rounds and limits) for an event
// Should be called after point updates, qualification changes, or visibility toggles
func (c *CacheService) InvalidateLeaderboard(ctx context.Context, eventID primitive.ObjectID) error {
	if !config.IsRedisAvailable() || eventID.IsZero() {
		return nil
	}

	// Use SCAN to find and batch-delete all leaderboard keys for this event
	pattern := fmt.Sprintf("lb:%s:*", eventID.Hex())
	iter := config.RedisClient.Scan(ctx, 0, pattern, 100).Iterator()

	var keys []string
	for iter.Next(ctx) {
		keys = append(keys, iter.Val())
	}
	if err := iter.Err(); err != nil {
		return err
	}

	if len(keys) > 0 {
		if err := config.RedisClient.Del(ctx, keys...).Err(); err != nil {
			slog.Warn("failed to delete leaderboard cache keys", "eventId", eventID.Hex(), "count", len(keys), "error", err)
			return err
		}
		slog.Debug("invalidated leaderboard cache", "eventId", eventID.Hex(), "keysDeleted", len(keys))
	}

	return nil
}

// InvalidateQuizLeaderboard clears all cached leaderboard limit variants for a quiz
func (c *CacheService) InvalidateQuizLeaderboard(ctx context.Context, quizID primitive.ObjectID) error {
	if !config.IsRedisAvailable() || quizID.IsZero() {
		return nil
	}

	pattern := fmt.Sprintf("quiz_lb:%s:*", quizID.Hex())
	iter := config.RedisClient.Scan(ctx, 0, pattern, 100).Iterator()

	var keys []string
	for iter.Next(ctx) {
		keys = append(keys, iter.Val())
	}
	if err := iter.Err(); err != nil {
		return err
	}

	if len(keys) > 0 {
		if err := config.RedisClient.Del(ctx, keys...).Err(); err != nil {
			slog.Warn("failed to delete quiz leaderboard cache keys", "quizId", quizID.Hex(), "count", len(keys), "error", err)
			return err
		}
	}

	return nil
}
