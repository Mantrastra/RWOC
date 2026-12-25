package handlers

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

func withChiParams(req *http.Request, params map[string]string) *http.Request {
	rctx := chi.NewRouteContext()
	for k, v := range params {
		rctx.URLParams.Add(k, v)
	}
	return req.WithContext(context.WithValue(req.Context(), chi.RouteCtxKey, rctx))
}

func TestQuizHandlersRejectMalformedID(t *testing.T) {
	h := &QuizHandler{}

	tests := []struct {
		name    string
		method  string
		body    string
		params  map[string]string
		handler http.HandlerFunc
	}{
		{
			name:    "GetQuiz malformed id",
			method:  http.MethodGet,
			params:  map[string]string{"id": "not-a-valid-objectid"},
			handler: h.GetQuiz,
		},
		{
			name:    "GetQuizResults malformed id",
			method:  http.MethodGet,
			params:  map[string]string{"id": "not-a-valid-objectid"},
			handler: h.GetQuizResults,
		},
		{
			name:    "ToggleQuizResultsPublish malformed id",
			method:  http.MethodPut,
			body:    `{"published":true}`,
			params:  map[string]string{"id": "not-a-valid-objectid"},
			handler: h.ToggleQuizResultsPublish,
		},
		{
			name:    "UpdateQuizResultScore malformed quiz id",
			method:  http.MethodPut,
			body:    `{"totalScore":10,"correctAnswers":5}`,
			params:  map[string]string{"id": "not-a-valid-objectid", "teamId": "507f1f77bcf86cd799439011"},
			handler: h.UpdateQuizResultScore,
		},
		{
			name:    "UpdateQuizResultScore malformed team id",
			method:  http.MethodPut,
			body:    `{"totalScore":10,"correctAnswers":5}`,
			params:  map[string]string{"id": "507f1f77bcf86cd799439011", "teamId": "bad-team-id"},
			handler: h.UpdateQuizResultScore,
		},
		{
			name:    "GetTeamAnswers malformed quiz id",
			method:  http.MethodGet,
			params:  map[string]string{"id": "not-a-valid-objectid", "teamId": "507f1f77bcf86cd799439011"},
			handler: h.GetTeamAnswers,
		},
		{
			name:    "GetTeamAnswers malformed team id",
			method:  http.MethodGet,
			params:  map[string]string{"id": "507f1f77bcf86cd799439011", "teamId": "bad-team-id"},
			handler: h.GetTeamAnswers,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(tc.method, "/quiz/test", strings.NewReader(tc.body))
			req = withChiParams(req, tc.params)
			rr := httptest.NewRecorder()

			tc.handler(rr, req)

			if rr.Code != http.StatusBadRequest {
				t.Fatalf("expected status 400, got %d (body: %s)", rr.Code, rr.Body.String())
			}
		})
	}
}
