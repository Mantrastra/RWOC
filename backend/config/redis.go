package config

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
)

var RedisClient *redis.Client
var redisAvailable bool
var redisMu sync.RWMutex

const (
	TTLQuizState   = 2 * time.Hour
	TTLLeaderboard = 2 * time.Hour
	TTLSubmitted   = 1 * time.Hour
	TTLConnected   = 1 * time.Hour
)

func ConnectRedis() error {
	if AppConfig.RedisDisabled || AppConfig.RedisHost == "" {
		redisMu.Lock()
		RedisClient = nil
		redisAvailable = false
		redisMu.Unlock()
		if AppConfig.RedisDisabled {
			log.Println("[Redis] Disabled via env - single-server mode")
		} else {
			log.Println("[Redis] REDIS_HOST not set - single-server mode")
		}
		return nil
	}

	client := redis.NewClient(&redis.Options{
		Addr:         fmt.Sprintf("%s:%d", AppConfig.RedisHost, AppConfig.RedisPort),
		Username:     AppConfig.RedisUsername,
		Password:     AppConfig.RedisPassword,
		DB:           0,
		DialTimeout:  2 * time.Second,
		ReadTimeout:  2 * time.Second,
		WriteTimeout: 2 * time.Second,
		MaxRetries:   1,
		PoolSize:     10,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	if err := client.Ping(ctx).Err(); err != nil {
		_ = client.Close()
		redisMu.Lock()
		RedisClient = nil
		redisAvailable = false
		redisMu.Unlock()
		log.Printf("[Redis] Not available: %v - single-server mode", err)
		return nil
	}

	redisMu.Lock()
	RedisClient = client
	redisAvailable = true
	redisMu.Unlock()
	log.Println("[Redis] Connected (25MB optimized mode)")
	return nil
}

// GetRedisClient returns the active Redis client safely, or nil if unavailable.
func GetRedisClient() *redis.Client {
	redisMu.RLock()
	defer redisMu.RUnlock()
	if !redisAvailable || RedisClient == nil {
		return nil
	}
	return RedisClient
}

func IsRedisAvailable() bool {
	return GetRedisClient() != nil
}

// Quiz2Redis operations
type Quiz2RedisOps struct{}

var Quiz2Redis = &Quiz2RedisOps{}

func (r *Quiz2RedisOps) key(quizID, suffix string) string {
	return fmt.Sprintf("q2:%s:%s", quizID, suffix)
}

func (r *Quiz2RedisOps) teamOffset(teamID string) int64 {
	h := sha256.Sum256([]byte(teamID))
	return int64(h[0])<<12 | int64(h[1])<<4 | int64(h[2]>>4)
}

type QuizState struct {
	Status             string `json:"st"`
	CurrentQuestionIdx int    `json:"qi"`
	QuestionStartedAt  string `json:"qs,omitempty"`
	AutoAdvance        int    `json:"aa"`
}

func (r *Quiz2RedisOps) SetQuizState(ctx context.Context, quizID string, status string, questionIdx int, startedAt time.Time, autoAdvance bool) error {
	client := GetRedisClient()
	if client == nil {
		return nil
	}
	aa := 0
	if autoAdvance {
		aa = 1
	}
	state := QuizState{
		Status:             status,
		CurrentQuestionIdx: questionIdx,
		QuestionStartedAt:  startedAt.Format(time.RFC3339),
		AutoAdvance:        aa,
	}
	data, _ := json.Marshal(state)
	return client.Set(ctx, r.key(quizID, "s"), data, TTLQuizState).Err()
}

func (r *Quiz2RedisOps) GetQuizState(ctx context.Context, quizID string) (*QuizState, error) {
	client := GetRedisClient()
	if client == nil {
		return nil, nil
	}
	data, err := client.Get(ctx, r.key(quizID, "s")).Bytes()
	if err != nil {
		return nil, nil
	}
	var state QuizState
	json.Unmarshal(data, &state)
	return &state, nil
}

func (r *Quiz2RedisOps) UpdateLeaderboard(ctx context.Context, quizID, teamID string, score float64) error {
	client := GetRedisClient()
	if client == nil {
		return nil
	}
	key := r.key(quizID, "lb")
	pipe := client.Pipeline()
	pipe.ZAdd(ctx, key, redis.Z{Score: score, Member: teamID})
	pipe.ZRemRangeByRank(ctx, key, 0, -101)
	pipe.Expire(ctx, key, TTLLeaderboard)
	_, err := pipe.Exec(ctx)
	return err
}

func (r *Quiz2RedisOps) GetLeaderboard(ctx context.Context, quizID string, limit int64) ([]redis.Z, error) {
	client := GetRedisClient()
	if client == nil {
		return nil, nil
	}
	if limit > 50 {
		limit = 50
	}
	return client.ZRevRangeWithScores(ctx, r.key(quizID, "lb"), 0, limit-1).Result()
}

func (r *Quiz2RedisOps) MarkAnswerSubmitted(ctx context.Context, quizID, teamID string, questionIdx int) (bool, error) {
	client := GetRedisClient()
	if client == nil {
		return true, nil
	}
	key := r.key(quizID, fmt.Sprintf("a%d", questionIdx))
	offset := r.teamOffset(teamID)

	wasSet, err := client.GetBit(ctx, key, offset).Result()
	if err != nil {
		return true, nil
	}
	if wasSet == 1 {
		return false, nil
	}

	pipe := client.Pipeline()
	pipe.SetBit(ctx, key, offset, 1)
	pipe.Expire(ctx, key, TTLSubmitted)
	pipe.Exec(ctx)
	return true, nil
}

func (r *Quiz2RedisOps) HasSubmittedAnswer(ctx context.Context, quizID, teamID string, questionIdx int) bool {
	client := GetRedisClient()
	if client == nil {
		return false
	}
	key := r.key(quizID, fmt.Sprintf("a%d", questionIdx))
	val, _ := client.GetBit(ctx, key, r.teamOffset(teamID)).Result()
	return val == 1
}

func (r *Quiz2RedisOps) AddConnectedTeam(ctx context.Context, quizID, teamID, socketID string) error {
	client := GetRedisClient()
	if client == nil {
		return nil
	}
	key := r.key(quizID, "c")
	// Store full socket ID for session tracking
	pipe := client.Pipeline()
	pipe.HSet(ctx, key, teamID, socketID)
	pipe.Expire(ctx, key, TTLConnected)
	_, err := pipe.Exec(ctx)
	return err
}

// GetTeamSocket returns the socket ID for a team connected to a quiz
func (r *Quiz2RedisOps) GetTeamSocket(ctx context.Context, quizID, teamID string) (string, error) {
	client := GetRedisClient()
	if client == nil {
		return "", nil
	}
	return client.HGet(ctx, r.key(quizID, "c"), teamID).Result()
}

func (r *Quiz2RedisOps) RemoveConnectedTeam(ctx context.Context, quizID, teamID string) error {
	client := GetRedisClient()
	if client == nil {
		return nil
	}
	return client.HDel(ctx, r.key(quizID, "c"), teamID).Err()
}

func (r *Quiz2RedisOps) GetConnectedCount(ctx context.Context, quizID string) (int64, error) {
	client := GetRedisClient()
	if client == nil {
		return 0, nil
	}
	return client.HLen(ctx, r.key(quizID, "c")).Result()
}

func (r *Quiz2RedisOps) CleanupQuiz(ctx context.Context, quizID string) error {
	client := GetRedisClient()
	if client == nil {
		return nil
	}
	pattern := fmt.Sprintf("q2:%s:*", quizID)
	iter := client.Scan(ctx, 0, pattern, 100).Iterator()
	var keys []string
	for iter.Next(ctx) {
		keys = append(keys, iter.Val())
	}
	if len(keys) > 0 {
		client.Del(ctx, keys...)
		log.Printf("[Redis] Cleaned up %d keys for quiz %s", len(keys), quizID)
	}
	return nil
}
