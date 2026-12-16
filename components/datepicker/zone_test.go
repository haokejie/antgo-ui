package datepicker

import (
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
	"time"
)

func TestNamedZoneSingleRangeMultipleAndEmptyPolicy(t *testing.T) {
	const zone = "America/New_York"
	start, err := date.Zoned(time.Date(2024, 3, 9, 14, 30, 0, 0, time.UTC).UnixMilli(), zone, time.LoadLocation)
	if err != nil {
		t.Fatal(err)
	}
	end, err := date.Zoned(time.Date(2024, 3, 10, 13, 30, 0, 0, time.UTC).UnixMilli(), zone, time.LoadLocation)
	if err != nil {
		t.Fatal(err)
	}
	now := day(t, 2024, 3, 9)
	html, c, err := direct(t, Props{ID: "zone", DefaultValue: start, Now: now, Format: "YYYY-MM-DD HH:mm Z"})
	if err != nil || c.ValueKind != "zoned-instant" || c.Value == nil || c.Value.Zone == nil || *c.Value.Zone != zone || !strings.Contains(html, `value="2024-03-09 09:30 -05:00"`) {
		t.Fatalf("single zone: %v, kind=%s", err, c.ValueKind)
	}
	_, c, err = direct(t, Props{ID: "empty-zone", Now: now, ValueKind: date.KindZonedInstant, ValueZone: zone})
	if err != nil || c.ValueZone == nil || *c.ValueZone != zone {
		t.Fatalf("empty zone policy: %v", err)
	}
	pair := RangeValue{start, end}
	html, c, err = directComponent(t, Range(RangeProps{ID: "zone-range", Now: now, Value: option.Some(&pair), Format: "YYYY-MM-DD HH:mm Z"}))
	if err != nil || c.ValueKind != "zoned-instant" || !strings.Contains(html, `value="2024-03-10 09:30 -04:00"`) {
		t.Fatalf("range zone: %v, kind=%s", err, c.ValueKind)
	}
	_, c, err = directMultiple(t, MultipleProps{ID: "zone-multiple", Now: now, DefaultValue: option.Some([]date.Value{start, end})})
	if err != nil || c.ValueKind != "zoned-instant" {
		t.Fatalf("multiple zone: %v, kind=%s", err, c.ValueKind)
	}
	for _, p := range []Props{{ValueKind: date.KindZonedInstant}, {ValueKind: date.KindZonedInstant, ValueZone: "Local"}, {ValueKind: date.KindLocalDateTime, ValueZone: zone}, {ValueKind: date.KindZonedInstant, ValueZone: zone, ValueOffsetSeconds: option.Some(-18000)}} {
		if _, _, err := representation(p, date.Null()); err == nil {
			t.Fatalf("invalid zone policy accepted: %+v", p.ValueZone)
		}
	}
	if _, _, err := representation(Props{ValueKind: date.KindZonedInstant, ValueZone: "Europe/Berlin"}, start); err == nil {
		t.Fatal("zone disagreement accepted")
	}
}
