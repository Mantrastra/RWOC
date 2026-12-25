package models

import (
	"testing"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

func TestMatchesTeamSearch(t *testing.T) {
	tests := []struct {
		name        string
		teamName    string
		teamID      interface{}
		leaderEmail string
		query       string
		want        bool
	}{
		{
			name:        "exact team name",
			teamName:    "Alpha Coders",
			teamID:      "Mantrastra1042",
			leaderEmail: "2023021001@mmmut.ac.in",
			query:       "Alpha Coders",
			want:        true,
		},
		{
			name:        "lowercase team name",
			teamName:    "Alpha Coders",
			teamID:      "Mantrastra1042",
			leaderEmail: "2023021001@mmmut.ac.in",
			query:       "alpha coders",
			want:        true,
		},
		{
			name:        "uppercase team name",
			teamName:    "Alpha Coders",
			teamID:      "Mantrastra1042",
			leaderEmail: "2023021001@mmmut.ac.in",
			query:       "ALPHA CODERS",
			want:        true,
		},
		{
			name:        "string team ID case-insensitive",
			teamName:    "Alpha Coders",
			teamID:      "Mantrastra1042",
			leaderEmail: "2023021001@mmmut.ac.in",
			query:       "mantrastra1042",
			want:        true,
		},
		{
			name:        "numeric team ID as int",
			teamName:    "Byte Warriors",
			teamID:      4096,
			leaderEmail: "Leader.Priya@MMMUT.ac.in",
			query:       "4096",
			want:        true,
		},
		{
			name:        "numeric team ID as float64",
			teamName:    "Byte Warriors",
			teamID:      float64(4096),
			leaderEmail: "Leader.Priya@MMMUT.ac.in",
			query:       "4096",
			want:        true,
		},
		{
			name:        "leader email exact",
			teamName:    "Alpha Coders",
			teamID:      "Mantrastra1042",
			leaderEmail: "2023021001@mmmut.ac.in",
			query:       "2023021001@mmmut.ac.in",
			want:        true,
		},
		{
			name:        "leader email lowercase",
			teamName:    "Byte Warriors",
			teamID:      4096,
			leaderEmail: "Leader.Priya@MMMUT.ac.in",
			query:       "leader.priya@mmmut.ac.in",
			want:        true,
		},
		{
			name:        "leader email uppercase",
			teamName:    "Byte Warriors",
			teamID:      4096,
			leaderEmail: "Leader.Priya@MMMUT.ac.in",
			query:       "LEADER.PRIYA@MMMUT.AC.IN",
			want:        true,
		},
		{
			name:        "query with leading and trailing spaces",
			teamName:    "Alpha Coders",
			teamID:      "Mantrastra1042",
			leaderEmail: "2023021001@mmmut.ac.in",
			query:       "   alpha coders   ",
			want:        true,
		},
		{
			name:        "non-existing team name",
			teamName:    "Alpha Coders",
			teamID:      "Mantrastra1042",
			leaderEmail: "2023021001@mmmut.ac.in",
			query:       "Non Existent Team",
			want:        false,
		},
		{
			name:        "empty query matches all",
			teamName:    "Alpha Coders",
			teamID:      "Mantrastra1042",
			leaderEmail: "2023021001@mmmut.ac.in",
			query:       "   ",
			want:        true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := MatchesTeamSearch(tc.teamName, tc.teamID, tc.leaderEmail, tc.query)
			if got != tc.want {
				t.Errorf("MatchesTeamSearch(%q, %v, %q, %q) = %v, want %v",
					tc.teamName, tc.teamID, tc.leaderEmail, tc.query, got, tc.want)
			}
		})
	}
}

func TestBuildTeamSearchFilter(t *testing.T) {
	eventID := primitive.NewObjectID()

	// Empty or whitespace-only search returns only eventId filter
	emptyFilter := BuildTeamSearchFilter(eventID, "   ")
	if len(emptyFilter) != 1 || emptyFilter["eventId"] != eventID {
		t.Fatalf("expected only eventId filter for blank search, got %v", emptyFilter)
	}

	// Non-empty search builds normalized $or filter across teamName, teamId ($toString), and teamLeader.email
	filter := BuildTeamSearchFilter(eventID, "  A.B+C@MMMUT.ac.in  ")
	if filter["eventId"] != eventID {
		t.Fatalf("expected eventId %v, got %v", eventID, filter["eventId"])
	}

	orClauses, ok := filter["$or"].([]bson.M)
	if !ok || len(orClauses) != 3 {
		t.Fatalf("expected 3 $or clauses, got %T (%v)", filter["$or"], filter["$or"])
	}
}

func TestFilterRoundTeamsBySearch(t *testing.T) {
	teams := []primitive.M{
		{
			"_id": "r1",
			"team": bson.M{
				"teamName": "Alpha Coders",
				"teamId":   "Mantrastra1042",
				"teamLeader": bson.M{
					"email": "2023021001@mmmut.ac.in",
				},
			},
		},
		{
			"_id": "r2",
			"team": bson.M{
				"teamName": "Byte Warriors",
				"teamId":   4096,
				"teamLeader": bson.M{
					"email": "Leader.Priya@MMMUT.ac.in",
				},
			},
		},
	}

	if got := FilterRoundTeamsBySearch(teams, "4096"); len(got) != 1 || got[0]["_id"] != "r2" {
		t.Fatalf("expected r2 for numeric teamId search, got %v", got)
	}

	if got := FilterRoundTeamsBySearch(teams, "  LEADER.PRIYA@mmmut.ac.in "); len(got) != 1 || got[0]["_id"] != "r2" {
		t.Fatalf("expected r2 for case-insensitive trimmed email search, got %v", got)
	}

	if got := FilterRoundTeamsBySearch(teams, "NoSuchTeam"); len(got) != 0 {
		t.Fatalf("expected 0 results for non-existing team, got %v", got)
	}
}

