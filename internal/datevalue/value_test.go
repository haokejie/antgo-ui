package datevalue

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"strings"
	"testing"
	"time"
)

func TestStrictDateEnvelope(t *testing.T) {
	for _, raw := range []string{
		`{"kind":"undefined","kind":"null"}`,
		`{"kind":"date-only","civil":{"year":2024,"month":2,"day":29,"day":28}}`,
		`{"kind":"date-only","civil":{"year":2024,"month":2,"day":29,"hour":0}}`,
		`{"kind":"local-datetime","civil":{"year":2024,"month":2,"day":29}}`,
		`{"kind":"date-only","civil":{"year":2023,"month":2,"day":29}}`,
		`{"kind":"undefined","civil":null}`,
		`null`,
		`{"kind":"null"} {"kind":"null"}`,
	} {
		if _, err := Decode([]byte(raw)); err == nil {
			t.Fatalf("accepted %s", raw)
		}
	}
	for _, raw := range []string{
		`{"kind":"undefined"}`, `{"kind":"null"}`, `{"kind":"invalid"}`,
		`{"kind":"date-only","civil":{"year":0,"month":2,"day":29}}`,
	} {
		got, err := Decode([]byte(raw))
		if err != nil || Validate(got) != nil {
			t.Fatalf("rejected %s: %v", raw, err)
		}
	}
}

func TestExactEpochAgainstStandardTime(t *testing.T) {
	for _, year := range []int{-10000, 0, 99, 1900, 2000, 2024, 300000} {
		native := time.Date(year, 3, 1, 12, 34, 56, 789000000, time.UTC).UnixMilli()
		// A large civil carrier and offset may each exceed 2^53 milliseconds
		// while their exact difference remains inside TimeClip.
		offset := 0
		if year == 300000 {
			offset = int(native / 1000)
		}
		var c protocol.DateCivil
		raw, _ := json.Marshal(map[string]int{"year": year, "month": 3, "day": 1, "hour": 12, "minute": 34, "second": 56, "millisecond": 789})
		if err := json.Unmarshal(raw, &c); err != nil {
			t.Fatal(err)
		}
		got, err := Epoch(c, offset)
		want := native - int64(offset)*1000
		if err != nil || got != want {
			t.Fatalf("year %d: epoch %d, want %d: %v", year, got, want, err)
		}
		ms, seconds := float64(want), float64(offset)
		value := protocol.DateValue{Kind: "offset-datetime", Civil: &c, EpochMs: &ms, OffsetSeconds: &seconds}
		if err := Validate(value); err != nil {
			t.Fatal(err)
		}
		ms++
		if err := Validate(value); err == nil || !strings.Contains(err.Error(), "equation") {
			t.Fatalf("accepted inexact equation: %v", err)
		}
	}
}
