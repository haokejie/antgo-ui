package dateclock

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/date"
	"testing"
	"time"
)

func TestCaptureKeepsClockDomainSeparateFromTheHost(t *testing.T) {
	instant := time.Date(2024, 2, 29, 23, 45, 30, 123456789, time.UTC)
	for _, host := range []*time.Location{time.UTC, time.FixedZone("host", 8*60*60)} {
		for _, tc := range []struct {
			policy                   date.ClockPolicy
			kind                     date.Kind
			month, day, hour, minute int
		}{
			{date.ClockPolicy{}, date.KindLocalDateTime, 2, 29, 23, 45},
			{date.ClockPolicy{Domain: date.ClockFixedOffset, OffsetSeconds: 19800}, date.KindOffsetDateTime, 3, 1, 5, 15},
		} {
			v, clock, err := capture(date.Undefined(), tc.policy, instant.In(host))
			if err != nil {
				t.Fatal(err)
			}
			c, ok := v.Civil()
			if !ok || v.Kind() != tc.kind || c.Month != tc.month || c.Day != tc.day || c.Hour != tc.hour || c.Minute != tc.minute || c.Millisecond != 123 {
				t.Fatal(v, clock)
			}
			if tc.kind == date.KindOffsetDateTime {
				ms, ok := v.UnixMilli()
				if !ok || ms != instant.UnixMilli() {
					t.Fatal("offset clock changed its instant", v)
				}
			} else if _, ok := v.UnixMilli(); ok {
				t.Fatal("UTC civil projection acquired an instant")
			}
		}
	}
}

func TestSnapshotPreservesTheExplicitValueAndRejectsInvalidPolicies(t *testing.T) {
	v, err := date.Date(2026, 11, 12)
	if err != nil {
		t.Fatal(err)
	}
	actual, clock, err := capture(v, date.ClockPolicy{}, time.Unix(0, 0))
	if err != nil {
		t.Fatal(err)
	}
	left, _ := json.Marshal(v)
	right, _ := json.Marshal(actual)
	if string(left) != string(right) || clock.Domain != "snapshot" {
		t.Fatal(actual, clock)
	}
	for _, tc := range []struct {
		value  date.Value
		policy date.ClockPolicy
	}{
		{date.Undefined(), date.ClockPolicy{Domain: date.ClockSnapshot}},
		{date.Null(), date.ClockPolicy{}},
		{date.Invalid(), date.ClockPolicy{}},
		{v, date.ClockPolicy{Domain: "host-local"}},
		{v, date.ClockPolicy{Domain: date.ClockUTC, OffsetSeconds: 60}},
		{v, date.ClockPolicy{Domain: date.ClockFixedOffset, OffsetSeconds: 13}},
	} {
		if _, _, err := capture(tc.value, tc.policy, time.Unix(0, 0)); err == nil {
			t.Fatal("invalid clock accepted", tc.policy)
		}
	}
}

func TestZoneClockUsesCivilTimeAcrossMidnightAndDST(t *testing.T) {
	for _, tc := range []struct {
		zone              string
		instant           string
		day, hour, minute int
	}{
		{"Asia/Shanghai", "2026-12-14T16:30:00Z", 15, 0, 30},
		{"America/New_York", "2026-03-08T06:59:00Z", 8, 1, 59},
		{"America/New_York", "2026-03-08T07:00:00Z", 8, 3, 0},
		{"America/New_York", "2026-11-01T05:45:00Z", 1, 1, 45},
		{"America/New_York", "2026-11-01T06:45:00Z", 1, 1, 45},
	} {
		instant, err := time.Parse(time.RFC3339, tc.instant)
		if err != nil {
			t.Fatal(err)
		}
		value, clock, err := capture(date.Undefined(), date.ClockPolicy{Domain: date.ClockZone, Zone: tc.zone}, instant)
		if err != nil {
			t.Fatal(err)
		}
		v, ok := value.Civil()
		if !ok || v.Day != tc.day || v.Hour != tc.hour || v.Minute != tc.minute || clock.Domain != "zone" || clock.Zone == nil || *clock.Zone != tc.zone || value.Kind() != date.KindLocalDateTime {
			t.Fatal(tc, value, clock)
		}
	}
	for _, policy := range []date.ClockPolicy{{Domain: date.ClockZone}, {Domain: date.ClockZone, Zone: "Local"}, {Domain: date.ClockZone, Zone: "Antgo/Missing"}, {Domain: date.ClockBrowser, Zone: "Asia/Shanghai"}, {Domain: date.ClockZone, Zone: "UTC", OffsetSeconds: 60}} {
		if _, _, err := capture(date.Undefined(), policy, time.Unix(0, 0)); err == nil {
			t.Error("invalid time zone", policy)
		}
	}
}
