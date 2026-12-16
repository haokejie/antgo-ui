package date_test

import (
	"encoding/json"
	"errors"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/codec"
	"testing"
	"time"
)

func must(t *testing.T, v date.Value, err error) date.Value {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
	return v
}
func TestSevenKindsRoundTripWithoutLosingPresence(t *testing.T) {
	dateOnly, e := date.Date(2024, 2, 29)
	day := must(t, dateOnly, e)
	local, e := date.Local(date.Civil{Year: 2024, Month: 2, Day: 29, Hour: 23, Minute: 59, Second: 58, Millisecond: 123})
	local = must(t, local, e)
	offset, e := date.Offset(date.Civil{Year: 2024, Month: 2, Day: 29, Hour: 23, Minute: 59, Second: 58, Millisecond: 123}, 19813)
	offset = must(t, offset, e)
	zoned, e := date.Zoned(1705278600123, "Asia/Shanghai", time.LoadLocation)
	zoned = must(t, zoned, e)
	values := []date.Value{{}, date.Null(), date.Invalid(), day, local, offset, zoned}
	seen := map[date.Kind]bool{}
	for _, v := range values {
		raw, e := json.Marshal(v)
		if e != nil {
			t.Fatal(e)
		}
		var decoded date.Value
		if e = json.Unmarshal(raw, &decoded); e != nil {
			t.Fatal(e)
		}
		next, e := json.Marshal(decoded)
		if e != nil {
			t.Fatal(e)
		}
		if string(raw) != string(next) || v.Kind() != decoded.Kind() {
			t.Fatalf("changed date wire: %s / %s", raw, next)
		}
		seen[v.Kind()] = true
	}
	if len(seen) != 7 {
		t.Fatal(seen)
	}
	type form struct {
		Absent    *date.Value  `json:"absent,omitempty"`
		Nil       *date.Value  `json:"nil"`
		Undefined date.Value   `json:"undefined"`
		Null      date.Value   `json:"null"`
		Many      []date.Value `json:"many"`
	}
	raw, e := json.Marshal(form{Null: date.Null(), Many: []date.Value{}})
	if e != nil {
		t.Fatal(e)
	}
	var fields map[string]json.RawMessage
	if e = json.Unmarshal(raw, &fields); e != nil {
		t.Fatal(e)
	}
	if _, exists := fields["absent"]; exists || string(fields["nil"]) != "null" || string(fields["many"]) != "[]" || string(fields["undefined"]) != `{"kind":"undefined"}` || string(fields["null"]) != `{"kind":"null"}` {
		t.Fatal(string(raw))
	}
	shape, e := codec.For[date.Value]()
	if e != nil || shape.Kind != "date" {
		t.Fatal(shape, e)
	}
}
func TestConstructorsRejectNormalizationAndValuesRemainImmutable(t *testing.T) {
	if _, e := date.Date(2023, 2, 29); e == nil {
		t.Fatal("invalid leap day normalized")
	}
	if _, e := date.Local(date.Civil{Year: 2024, Month: 1, Day: 1, Hour: 24}); e == nil {
		t.Fatal("hour 24 normalized")
	}
	v, e := date.Local(date.Civil{Year: 2024, Month: 1, Day: 1, Millisecond: 123})
	v = must(t, v, e)
	copy := v
	c, ok := v.Civil()
	if !ok {
		t.Fatal("missing civil")
	}
	c.Year = 1999
	original, _ := v.Civil()
	if original.Year != 2024 {
		t.Fatal(original)
	}
	if e = json.Unmarshal([]byte(`{"kind":"null"}`), &copy); e != nil {
		t.Fatal(e)
	}
	if !copy.IsNull() || v.Kind() != date.KindLocalDateTime {
		t.Fatal("copy mutated original")
	}
	before, _ := json.Marshal(v)
	if e = json.Unmarshal([]byte(`{"kind":"local-datetime","civil":{"year":2024,"month":2,"day":30,"hour":0,"minute":0,"second":0,"millisecond":0}}`), &v); e == nil {
		t.Fatal("malformed civil accepted")
	}
	after, _ := json.Marshal(v)
	if string(before) != string(after) {
		t.Fatal("failed decode mutated value")
	}
}
func TestFromTimeAndToTimeUseExplicitPrecisionKindAndZone(t *testing.T) {
	source := time.Date(2024, 1, 15, 9, 30, 0, 123000000, time.FixedZone("business", 19813))
	if _, e := date.FromTime(source, date.FromTimeOptions{}); e == nil {
		t.Fatal("kind inferred")
	}
	if _, e := date.FromTime(source.Add(time.Nanosecond), date.FromTimeOptions{Kind: date.KindOffsetDateTime}); !errors.Is(e, date.ErrPrecision) {
		t.Fatal(e)
	}
	for _, kind := range []date.Kind{date.KindDateOnly, date.KindLocalDateTime, date.KindOffsetDateTime} {
		v, e := date.FromTime(source, date.FromTimeOptions{Kind: kind})
		v = must(t, v, e)
		if kind == date.KindOffsetDateTime {
			converted, e := v.ToTime(date.ToTimeOptions{})
			if e != nil || !converted.Equal(source) {
				t.Fatal(converted, e)
			}
			_, offset := converted.Zone()
			if offset != 19813 {
				t.Fatal(offset)
			}
		} else {
			if _, e = v.ToTime(date.ToTimeOptions{}); !errors.Is(e, date.ErrLocationRequired) {
				t.Fatal(e)
			}
		}
	}
	local, e := date.Local(date.Civil{Year: 2024, Month: 1, Day: 15, Hour: 9, Minute: 30, Millisecond: 123})
	local = must(t, local, e)
	converted, e := local.ToTime(date.ToTimeOptions{Location: time.FixedZone("explicit", 19800)})
	if e != nil || converted.UnixMilli() != 1705291200123 {
		t.Fatal(converted, e)
	}
	if _, e = date.Zoned(1705278600123, "Asia/Shanghai", nil); !errors.Is(e, date.ErrZoneUnavailable) {
		t.Fatal(e)
	}
	zoned, e := date.FromTime(source, date.FromTimeOptions{Kind: date.KindZonedInstant, Zone: "America/New_York", Resolver: time.LoadLocation})
	zoned = must(t, zoned, e)
	converted, e = zoned.ToTime(date.ToTimeOptions{Resolver: time.LoadLocation})
	if e != nil || !converted.Equal(source) {
		t.Fatal(converted, e)
	}
	if _, e = zoned.ToTime(date.ToTimeOptions{}); !errors.Is(e, date.ErrZoneUnavailable) {
		t.Fatal(e)
	}
	wrong := func(string) (*time.Location, error) { return time.UTC, nil }
	if _, e = zoned.ToTime(date.ToTimeOptions{Resolver: wrong}); !errors.Is(e, date.ErrZoneMismatch) {
		t.Fatal(e)
	}
	for _, v := range []date.Value{{}, date.Null(), date.Invalid()} {
		if _, e = v.ToTime(date.ToTimeOptions{}); !errors.Is(e, date.ErrNoTime) {
			t.Fatal(e)
		}
	}
}
func TestExplicitDSTDisambiguation(t *testing.T) {
	for _, tc := range []struct {
		name, zone     string
		civil          date.Civil
		earlier, later string
		missing        bool
	}{
		{"fold", "America/New_York", date.Civil{Year: 2024, Month: 11, Day: 3, Hour: 1, Minute: 30}, "2024-11-03T05:30:00Z", "2024-11-03T06:30:00Z", false},
		{"gap", "America/New_York", date.Civil{Year: 2024, Month: 3, Day: 10, Hour: 2, Minute: 30}, "2024-03-10T06:30:00Z", "2024-03-10T07:30:00Z", true},
		{"half-hour fold", "Australia/Lord_Howe", date.Civil{Year: 2024, Month: 4, Day: 7, Hour: 1, Minute: 45}, "2024-04-06T14:45:00Z", "2024-04-06T15:15:00Z", false},
		{"skipped date", "Pacific/Apia", date.Civil{Year: 2011, Month: 12, Day: 30, Hour: 12}, "2011-12-29T22:00:00Z", "2011-12-30T22:00:00Z", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			loc, e := time.LoadLocation(tc.zone)
			if e != nil {
				t.Fatal(e)
			}
			v, e := date.Local(tc.civil)
			v = must(t, v, e)
			_, e = v.ToTime(date.ToTimeOptions{Location: loc})
			want := date.ErrAmbiguous
			if tc.missing {
				want = date.ErrNonexistent
			}
			if !errors.Is(e, want) {
				t.Fatal(e)
			}
			for _, policy := range []date.Disambiguation{date.Earlier, date.Later, date.Compatible} {
				converted, e := v.ToTime(date.ToTimeOptions{Location: loc, Disambiguation: policy})
				if e != nil {
					t.Fatal(e)
				}
				want := tc.earlier
				if policy == date.Later || policy == date.Compatible && tc.missing {
					want = tc.later
				}
				if converted.UTC().Format(time.RFC3339) != want {
					t.Fatalf("%s got %s want %s", policy, converted.UTC().Format(time.RFC3339), want)
				}
			}
		})
	}
}
func TestJSONRejectsMissingKindAndRawNull(t *testing.T) {
	for _, raw := range []string{`null`, `{}`, `{"kind":"undefined","epochMs":0}`, `{"kind":"date-only","civil":{"year":2024,"month":1,"day":1},"civil":{}}`} {
		var v date.Value
		if e := json.Unmarshal([]byte(raw), &v); e == nil {
			t.Fatal("accepted", raw)
		}
	}
	var value *date.Value
	if e := json.Unmarshal([]byte(`null`), &value); e != nil || value != nil {
		t.Fatal(value, e)
	}
}
