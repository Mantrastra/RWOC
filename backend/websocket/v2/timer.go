package v2

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
	"github.com/vknow360/Rwoc_Backend/models"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// TimerManager manages distributed question timers
type TimerManager struct {
	mu     sync.Mutex
	timers map[string]*timerEntry
	hub    *Hub
}

type timerEntry struct {
	timer         *time.Timer
	quizID        string
	questionIndex int
	autoAdvance   bool
	cancelled     bool
}

// NewTimerManager creates a new TimerManager
func NewTimerManager(hub *Hub) *TimerManager {
	return &TimerManager{
		timers: make(map[string]*timerEntry),
		hub:    hub,
	}
}

// SetTimer sets a timer for a question
func (tm *TimerManager) SetTimer(quizID string, timeLimit int, questionIndex int, autoAdvance bool) {
	tm.mu.Lock()
	defer tm.mu.Unlock()

	// Cancel existing timer if any
	if existing, ok := tm.timers[quizID]; ok && existing.timer != nil {
		existing.cancelled = true
		existing.timer.Stop()
	}

	entry := &timerEntry{
		quizID:        quizID,
		questionIndex: questionIndex,
		autoAdvance:   autoAdvance,
		cancelled:     false,
	}

	entry.timer = time.AfterFunc(time.Duration(timeLimit)*time.Second, func() {
		tm.mu.Lock()
		// Verify this timer is still active
		current, ok := tm.timers[quizID]
		if !ok || current.cancelled || current.questionIndex != questionIndex {
			tm.mu.Unlock()
			return
		}
		delete(tm.timers, quizID)
		tm.mu.Unlock()

		tm.HandleTimeout(quizID, questionIndex, autoAdvance)
	})

	tm.timers[quizID] = entry

	slog.Info("[Timer] Set timer", "quizId", quizID, "questionIndex", questionIndex, "timeLimit", timeLimit)
}

// ClearTimer clears the timer for a quiz
func (tm *TimerManager) ClearTimer(quizID string) {
	tm.mu.Lock()
	defer tm.mu.Unlock()

	if entry, ok := tm.timers[quizID]; ok {
		entry.cancelled = true
		if entry.timer != nil {
			entry.timer.Stop()
		}
		delete(tm.timers, quizID)
		slog.Info("[Timer] Cleared timer", "quizId", quizID)
	}
}

// HandleTimeout handles question timeout
func (tm *TimerManager) HandleTimeout(quizID string, questionIndex int, autoAdvance bool) {
	ctx := context.Background()
	quizOID, _ := primitive.ObjectIDFromHex(quizID)

	// Get current quiz state
	quizColl := config.GetCollection(models.GetQuizCollectionName())
	var quiz models.Quiz
	if err := quizColl.FindOne(ctx, bson.M{"_id": quizOID}).Decode(&quiz); err != nil {
		slog.Error("[Timer] Failed to get quiz", "quizId", quizID, "error", err)
		return
	}

	// Broadcast timeout to all clients
	tm.hub.PublishEvent(ctx, quizID, "question:timeout", "all", map[string]interface{}{
		"questionIndex": questionIndex,
	})

	slog.Info("[Timer] Question timed out", "quizId", quizID, "questionIndex", questionIndex)

	// Auto-advance only if the quiz is still live
	if autoAdvance {
		if quiz.Status != models.QuizStatusLive {
			slog.Info("[Timer] Skipping auto-advance because quiz is not live", "quizId", quizID, "status", quiz.Status)
			return
		}
		nextIndex := questionIndex + 1
		if nextIndex >= len(quiz.Questions) {
			// End quiz
			EndLiveQuizV2(ctx, tm.hub, quizID, quizOID)
		} else {
			// Push next question
			now := time.Now()
			quizColl.UpdateOne(ctx, bson.M{"_id": quizOID}, bson.M{
				"$set": bson.M{
					"currentQuestionIndex": nextIndex,
					"questionStartedAt":    now,
				},
			})

			question := quiz.Questions[nextIndex]
			options := make([]OptionPayload, len(question.Options))
			for i, opt := range question.Options {
				options[i] = OptionPayload{Text: opt.Text, Image: opt.Image}
			}

			tm.hub.PublishEvent(ctx, quizID, "question:new", "all", QuestionPayload{
				Index:          nextIndex,
				QuestionText:   question.QuestionText,
				QuestionImage:  question.QuestionImage,
				Options:        options,
				TimeLimit:      question.TimeLimit,
				TotalQuestions: len(quiz.Questions),
			})

			tm.SetTimer(quizID, question.TimeLimit, nextIndex, autoAdvance)
		}
	}
}
