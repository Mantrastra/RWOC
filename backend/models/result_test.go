package models

import (
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

func TestBuildQuizParticipationResults_IncludesTeamsWithoutQuizResults(t *testing.T) {
	quizID := primitive.NewObjectID()
	teamA := Team{ID: primitive.NewObjectID(), TeamID: "T001", TeamName: "Alpha", CollegeName: "MMMUT"}
	teamB := Team{ID: primitive.NewObjectID(), TeamID: "T002", TeamName: "Beta", CollegeName: "MMMUT"}
	teamC := Team{ID: primitive.NewObjectID(), TeamID: "T003", TeamName: "Charlie", CollegeName: "IIT"}

	now := time.Now()
	results := []Result{
		{
			ID:             primitive.NewObjectID(),
			QuizID:         quizID,
			TeamID:         teamB.ID,
			TotalScore:     80,
			Score:          80,
			Total:          10,
			CorrectAnswers: 8,
			WrongAnswers:   2,
			SubmittedAt:    now,
			CreatedAt:      now,
		},
	}

	report, attemptedCount := BuildQuizParticipationResults([]Team{teamC, teamA, teamB}, results, quizID, 10)

	if attemptedCount != 1 {
		t.Fatalf("expected attemptedCount=1, got %d", attemptedCount)
	}
	if len(report) != 3 {
		t.Fatalf("expected 3 teams in participation report, got %d", len(report))
	}

	// First entry should be attempted team B with rank 1
	if report[0]["hasAttempted"] != true || report[0]["rank"] != 1 {
		t.Fatalf("expected first entry to be attempted rank 1, got hasAttempted=%v rank=%v", report[0]["hasAttempted"], report[0]["rank"])
	}
	if gotTeam, ok := report[0]["teamId"].(Team); !ok || gotTeam.ID != teamB.ID {
		t.Fatalf("expected first entry to be team Beta, got %+v", report[0]["teamId"])
	}

	// Remaining entries should be unattempted teams sorted alphabetically: Alpha, Charlie
	for idx, expected := range []Team{teamA, teamC} {
		row := report[idx+1]
		if row["hasAttempted"] != false {
			t.Fatalf("expected row %d hasAttempted=false, got %v", idx+1, row["hasAttempted"])
		}
		if row["status"] != "not_attempted" {
			t.Fatalf("expected row %d status=not_attempted, got %v", idx+1, row["status"])
		}
		if row["rank"] != nil {
			t.Fatalf("expected row %d rank=nil, got %v", idx+1, row["rank"])
		}
		if row["unanswered"] != 10 {
			t.Fatalf("expected row %d unanswered=10, got %v", idx+1, row["unanswered"])
		}
		if gotTeam, ok := row["teamId"].(Team); !ok || gotTeam.ID != expected.ID {
			t.Fatalf("expected row %d team %s, got %+v", idx+1, expected.TeamName, row["teamId"])
		}
	}
}

func TestBuildQuizParticipationResults_NoResultsStillListsAllTeams(t *testing.T) {
	quizID := primitive.NewObjectID()
	teamA := Team{ID: primitive.NewObjectID(), TeamID: "T001", TeamName: "Alpha"}
	teamB := Team{ID: primitive.NewObjectID(), TeamID: "T002", TeamName: "Beta"}

	report, attemptedCount := BuildQuizParticipationResults([]Team{teamB, teamA}, nil, quizID, 5)

	if attemptedCount != 0 {
		t.Fatalf("expected attemptedCount=0, got %d", attemptedCount)
	}
	if len(report) != 2 {
		t.Fatalf("expected 2 teams in report, got %d", len(report))
	}
	for i, row := range report {
		if row["hasAttempted"] != false || row["rank"] != nil {
			t.Fatalf("expected unattempted team at index %d, got hasAttempted=%v rank=%v", i, row["hasAttempted"], row["rank"])
		}
	}
}
