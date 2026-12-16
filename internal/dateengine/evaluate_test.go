package dateengine

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/datevalue"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"strings"
	"testing"
)

func snapshot(t *testing.T) protocol.DateValue {
	t.Helper()
	v, err := datevalue.Decode([]byte(`{"kind":"local-datetime","civil":{"year":2024,"month":1,"day":15,"hour":9,"minute":30,"second":0,"millisecond":123}}`))
	if err != nil {
		t.Fatal(err)
	}
	return v
}
func pointer[T any](value T) *T { return &value }

func TestOriginalCivilAdapter(t *testing.T) {
	now := snapshot(t)
	request := Request{Now: now, Locale: "en_US", Operation: "fixedDate", Text: pointer("2024-01-15")}
	result, err := Evaluate(context.Background(), request)
	if err != nil {
		t.Fatal(err)
	}
	day, err := datevalue.Decode(result.Value)
	if err != nil || day.Kind != "date-only" || day.Civil.Year != 2024 || day.Civil.Month != 1 || day.Civil.Day != 15 {
		t.Fatalf("fixedDate: %s, %v", result.Value, err)
	}
	request.Operation, request.Text, request.Formats, request.Kind = "parse", pointer("2024-02-30"), []string{"YYYY-MM-DD"}, "date-only"
	result, err = Evaluate(context.Background(), request)
	if err != nil || string(result.Value) != "null" {
		t.Fatalf("invalid parse must remain explicit null: %s, %v", result.Value, err)
	}
	request.Operation, request.Value, request.Text = "format", &now, pointer("YYYY-MM-DD HH:mm:ss.SSS")
	result, err = Evaluate(context.Background(), request)
	if err != nil || result.Text == nil || *result.Text != "2024-01-15 09:30:00.123" {
		t.Fatalf("civil format: %+v, %v", result, err)
	}
	request.Operation, request.Locale = "weekFirstDay", "zh_CN"
	result, err = Evaluate(context.Background(), request)
	if err != nil || result.Number == nil || *result.Number != 1 {
		t.Fatalf("zh_CN locale: %+v, %v", result, err)
	}
}

func TestOffsetCapabilityAndCalendarIdentity(t *testing.T) {
	now := snapshot(t)
	request := Request{Now: now, Locale: "en_US", Operation: "parse", Text: pointer("2024-01-15 09:30:00.123"), Formats: []string{"YYYY-MM-DD HH:mm:ss.SSS"}, Kind: "offset-datetime", OffsetSeconds: pointer(19800)}
	result, err := Evaluate(context.Background(), request)
	if err != nil {
		t.Fatal(err)
	}
	value, err := datevalue.Decode(result.Value)
	if err != nil || *value.EpochMs != 1705291200123 {
		t.Fatalf("offset parse: %s, %v", result.Value, err)
	}
	request.Operation, request.Value, request.Text = "format", &value, pointer("YYYY-MM-DD HH:mm:ss.SSS Z")
	result, err = Evaluate(context.Background(), request)
	if err != nil || result.Text == nil || *result.Text != "2024-01-15 09:30:00.123 +05:30" {
		t.Fatalf("offset format: %+v, %v", result, err)
	}
	request.Operation, request.Unit, request.Amount = "add", "date", pointer(float64(1))
	result, err = Evaluate(context.Background(), request)
	if err != nil {
		t.Fatal(err)
	}
	added, err := datevalue.Decode(result.Value)
	if err != nil || *added.EpochMs-*value.EpochMs != 86400000 || *added.OffsetSeconds != 19800 {
		t.Fatalf("offset calendar identity: %s, %v", result.Value, err)
	}
	value.Kind, value.Zone = "zoned-instant", pointer("Asia/Kolkata")
	request.Operation = "fields"
	if _, err := Evaluate(context.Background(), request); err != nil {
		t.Fatalf("valid named zone: %v", err)
	}
	value.Zone = pointer("America/New_York")
	if _, err := Evaluate(context.Background(), request); err == nil || !strings.Contains(err.Error(), "zone rules") {
		t.Fatalf("incorrect named zone was accepted: %v", err)
	}
	value.Kind, value.Zone = "offset-datetime", nil
	value.OffsetSeconds = pointer(float64(1))
	ms, err := datevalue.Epoch(*value.Civil, 1)
	if err != nil {
		t.Fatal(err)
	}
	value.EpochMs = pointer(float64(ms))
	if _, err := Evaluate(context.Background(), request); err == nil || !strings.Contains(err.Error(), "whole-minute") {
		t.Fatalf("seconds-only offset was not gated: %v", err)
	}
	// Verify the valid wire atom is still preserved despite the engine gate.
	if _, err := json.Marshal(value); err != nil || datevalue.Validate(value) != nil {
		t.Fatalf("engine gate must not weaken the codec: %v", err)
	}
}

func TestZoneCivilArithmeticAndCompatibleDisambiguation(t *testing.T) {
	for _, tc := range []struct {
		start, want string
		seconds     int
		diff        int
	}{
		{"2024-03-09 09:30", "2024-03-10 09:30 -04:00", -14400, 23},
		{"2024-11-02 09:30", "2024-11-03 09:30 -05:00", -18000, 25},
		{"2024-03-09 02:30", "2024-03-10 03:30 -04:00", -14400, 24},
		{"2024-11-02 01:30", "2024-11-03 01:30 -04:00", -14400, 24},
	} {
		r := Request{Now: snapshot(t), Locale: "en_US", Operation: "parse", Text: &tc.start, Formats: []string{"YYYY-MM-DD HH:mm"}, Kind: "zoned-instant", Zone: "America/New_York"}
		result, err := Evaluate(context.Background(), r)
		if err != nil {
			t.Fatal(err)
		}
		start, err := datevalue.Decode(result.Value)
		if err != nil {
			t.Fatal(err)
		}
		r.Operation, r.Value, r.Unit, r.Amount = "add", &start, "date", pointer(1.0)
		result, err = Evaluate(context.Background(), r)
		if err != nil {
			t.Fatal(err)
		}
		next, err := datevalue.Decode(result.Value)
		if err != nil || next.Kind != "zoned-instant" || next.Zone == nil || *next.Zone != r.Zone || int(*next.OffsetSeconds) != tc.seconds || *next.EpochMs-*start.EpochMs != float64(tc.diff*3600000) {
			t.Fatalf("%s: %s, %v", tc.start, result.Value, err)
		}
		r.Operation, r.Value, r.Text = "format", &next, pointer("YYYY-MM-DD HH:mm Z")
		result, err = Evaluate(context.Background(), r)
		if err != nil || result.Text == nil || *result.Text != tc.want {
			t.Fatalf("%s: %+v %v", tc.start, result, err)
		}
	}
}
