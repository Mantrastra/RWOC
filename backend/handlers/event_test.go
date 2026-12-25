package handlers

import (
	"testing"
	"time"
)

func TestParseEventDateValue(t *testing.T) {
	validInputs := []string{
		"2026-12-25T14:30:00.000Z",
		"2026-12-25T14:30:00Z",
		"2026-12-25T14:30:05",
		"2006-01-02T15:04",
		"2026-12-25",
	}
	for _, in := range validInputs {
		got, err := parseEventDateValue(in)
		if err != nil {
			t.Fatalf("expected %q to parse, got error: %v", in, err)
		}
		if _, ok := got.(time.Time); !ok {
			t.Fatalf("expected time.Time for %q, got %T", in, got)
		}
	}

	for _, empty := range []interface{}{nil, "", "   "} {
		got, err := parseEventDateValue(empty)
		if err != nil || got != nil {
			t.Fatalf("expected (nil, nil) for %#v, got (%#v, %v)", empty, got, err)
		}
	}

	for _, bad := range []interface{}{"not-a-date", 12345} {
		if _, err := parseEventDateValue(bad); err == nil {
			t.Fatalf("expected error for invalid input %#v, got nil", bad)
		}
	}
}
