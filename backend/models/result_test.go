package models

import (
	"errors"
	"testing"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

func TestIsDuplicateResultError(t *testing.T) {
	dupWriteErr := mongo.WriteException{
		WriteErrors: mongo.WriteErrors{
			{Code: 11000, Message: "E11000 duplicate key error collection: events.results index: quizId_1_teamId_1"},
		},
	}

	tests := []struct {
		name string
		err  error
		want bool
	}{
		{name: "nil error", err: nil, want: false},
		{name: "duplicate key E11000", err: dupWriteErr, want: true},
		{name: "no documents", err: mongo.ErrNoDocuments, want: true},
		{name: "wrapped no documents", err: errors.Join(errors.New("update failed"), mongo.ErrNoDocuments), want: true},
		{name: "generic error", err: errors.New("connection refused"), want: false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := IsDuplicateResultError(tc.err); got != tc.want {
				t.Errorf("IsDuplicateResultError(%v) = %v, want %v", tc.err, got, tc.want)
			}
		})
	}
}

func TestBuildLiveAnswerFilter(t *testing.T) {
	quizID := primitive.NewObjectID()
	teamID := primitive.NewObjectID()
	otherQuizID := primitive.NewObjectID()
	otherTeamID := primitive.NewObjectID()

	filter := BuildLiveAnswerFilter(quizID, teamID, 2)
	if filter["quizId"] != quizID {
		t.Fatalf("expected quizId %v, got %v", quizID, filter["quizId"])
	}
	if filter["teamId"] != teamID {
		t.Fatalf("expected teamId %v, got %v", teamID, filter["teamId"])
	}

	qFilter, ok := filter["answers.questionIndex"].(bson.M)
	if !ok || qFilter["$ne"] != 2 {
		t.Fatalf("expected answers.questionIndex $ne 2, got %v", filter["answers.questionIndex"])
	}

	// Different questionIndex, quiz, or team produces a distinct non-conflicting filter.
	diffQFilter := BuildLiveAnswerFilter(quizID, teamID, 3)
	if diffQFilter["answers.questionIndex"].(bson.M)["$ne"] != 3 {
		t.Fatalf("expected answers.questionIndex $ne 3, got %v", diffQFilter["answers.questionIndex"])
	}

	diffQuizFilter := BuildLiveAnswerFilter(otherQuizID, teamID, 2)
	if diffQuizFilter["quizId"] == quizID {
		t.Fatalf("expected different quizId filter")
	}

	diffTeamFilter := BuildLiveAnswerFilter(quizID, otherTeamID, 2)
	if diffTeamFilter["teamId"] == teamID {
		t.Fatalf("expected different teamId filter")
	}
}

