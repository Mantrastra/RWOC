package v2

import (
	"encoding/json"
	"time"
)

// Message types for WebSocket communication
type WSMessage struct {
	Event     string          `json:"event"`
	Data      json.RawMessage `json:"data,omitempty"`
	RequestID string          `json:"requestId,omitempty"`
}

type WSResponse struct {
	Event     string      `json:"event"`
	Success   bool        `json:"success"`
	Data      interface{} `json:"data,omitempty"`
	Error     string      `json:"error,omitempty"`
	RequestID string      `json:"requestId,omitempty"`
}

// Client context for authenticated connections
type ClientContext struct {
	QuizID   string
	TeamID   string
	TeamName string
	IsAdmin  bool
}

// Quiz state stored in Redis
type QuizState struct {
	Status              string    `json:"status"`
	CurrentQuestionIdx  int       `json:"currentQuestionIndex"`
	QuestionStartedAt   time.Time `json:"questionStartedAt,omitempty"`
	TotalQuestions      int       `json:"totalQuestions"`
	AutoAdvance         bool      `json:"autoAdvance"`
}

// Question data sent to clients (without correct answer)
type QuestionPayload struct {
	Index         int                 `json:"index"`
	QuestionText  string              `json:"questionText"`
	QuestionImage string              `json:"questionImage,omitempty"`
	Options       []OptionPayload     `json:"options"`
	TimeLimit     int                 `json:"timeLimit"`
	TotalQuestions int                `json:"totalQuestions"`
	RemainingTime  int                `json:"remainingTime,omitempty"`
	HasAnswered    bool               `json:"hasAnswered,omitempty"`
}

type OptionPayload struct {
	Text  string `json:"text"`
	Image string `json:"image,omitempty"`
}

// Answer submission from client
type AnswerSubmission struct {
	QuestionIndex  int `json:"questionIndex"`
	SelectedOption int `json:"selectedOption"`
}

// Answer response to client
type AnswerResult struct {
	Success       bool `json:"success"`
	IsCorrect     bool `json:"isCorrect"`
	PointsEarned  int  `json:"pointsEarned"`
	NewTotalScore int  `json:"newTotalScore"`
}

// Team join request
type TeamJoinRequest struct {
	QuizID string `json:"quizId"`
	TeamID string `json:"teamId,omitempty"`
	Token  string `json:"token"`
}

// Admin join request
type AdminJoinRequest struct {
	QuizID string `json:"quizId"`
	Token  string `json:"token"`
}

// Pub/Sub event wrapper for cross-instance broadcasting
type PubSubEvent struct {
	QuizID    string      `json:"quizId"`
	EventType string      `json:"eventType"`
	RoomType  string      `json:"roomType"` // "all", "admin", "teams"
	Data      interface{} `json:"data"`
}

// Leaderboard entry
type LeaderboardEntry struct {
	Rank      int    `json:"rank"`
	TeamID    string `json:"teamId"`
	TeamName  string `json:"teamName"`
	Score     int    `json:"score"`
}
