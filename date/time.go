package date

import (
	"errors"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/datevalue"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"slices"
	"time"
)

var (
	ErrPrecision        = errors.New("date: time has sub-millisecond precision; truncate explicitly")
	ErrNoTime           = errors.New("date: undefined, null or invalid has no time")
	ErrLocationRequired = errors.New("date: civil conversion requires an explicit location")
	ErrZoneUnavailable  = errors.New("date: named-zone conversion requires an explicit resolver")
	ErrZoneMismatch     = errors.New("date: resolver zone rules disagree with the stored civil/offset")
	ErrAmbiguous        = errors.New("date: civil time occurs more than once in this location")
	ErrNonexistent      = errors.New("date: civil time does not exist in this location")
)

// ZoneResolver is explicitly supplied by the caller, for example time.LoadLocation.
// A resolver must return the rules for the requested IANA identifier.
type ZoneResolver func(string) (*time.Location, error)
type Disambiguation string

const (
	Reject     Disambiguation = "reject"
	Earlier    Disambiguation = "earlier"
	Later      Disambiguation = "later"
	Compatible Disambiguation = "compatible"
)

type FromTimeOptions struct {
	Kind     Kind
	Zone     string
	Resolver ZoneResolver
}
type ToTimeOptions struct {
	Location       *time.Location
	Disambiguation Disambiguation
	Resolver       ZoneResolver
}

func fields(t time.Time) Civil {
	return Civil{Year: t.Year(), Month: int(t.Month()), Day: t.Day(), Hour: t.Hour(), Minute: t.Minute(), Second: t.Second(), Millisecond: t.Nanosecond() / int(time.Millisecond)}
}
func resolveZone(zone string, resolver ZoneResolver) (*time.Location, error) {
	if resolver == nil {
		return nil, ErrZoneUnavailable
	}
	if zone == "" || zone == "Local" {
		return nil, fmt.Errorf("date: named-zone identifier is required")
	}
	loc, err := resolver(zone)
	if err != nil {
		return nil, fmt.Errorf("date: resolve zone %q: %w", zone, err)
	}
	if loc == nil {
		return nil, fmt.Errorf("date: resolver returned no location for %q", zone)
	}
	return loc, nil
}
func Zoned(epochMs int64, zone string, resolver ZoneResolver) (Value, error) {
	loc, err := resolveZone(zone, resolver)
	if err != nil {
		return Value{}, err
	}
	t := time.UnixMilli(epochMs).In(loc)
	_, offset := t.Zone()
	c := civilWire(fields(t), true)
	ms := float64(epochMs)
	return checked(protocol.DateValue{Kind: string(KindZonedInstant), Civil: &c, EpochMs: &ms, OffsetSeconds: pointer(offset), Zone: &zone})
}
func FromTime(t time.Time, options FromTimeOptions) (Value, error) {
	if t.Nanosecond()%int(time.Millisecond) != 0 {
		return Value{}, ErrPrecision
	}
	if options.Kind != KindZonedInstant && (options.Zone != "" || options.Resolver != nil) {
		return Value{}, fmt.Errorf("date: zone/resolver requires ZonedInstant kind")
	}
	switch options.Kind {
	case KindDateOnly:
		return Date(t.Year(), int(t.Month()), t.Day())
	case KindLocalDateTime:
		return Local(fields(t))
	case KindOffsetDateTime:
		_, offset := t.Zone()
		return Offset(fields(t), offset)
	case KindZonedInstant:
		_, offset := t.Zone()
		epoch, err := datevalue.Epoch(civilWire(fields(t), true), offset)
		if err != nil {
			return Value{}, err
		}
		return Zoned(epoch, options.Zone, options.Resolver)
	default:
		return Value{}, fmt.Errorf("date: FromTime requires an explicit valid kind")
	}
}
func (v Value) ToTime(options ToTimeOptions) (time.Time, error) {
	if options.Disambiguation != "" && options.Disambiguation != Reject && options.Disambiguation != Earlier && options.Disambiguation != Later && options.Disambiguation != Compatible {
		return time.Time{}, fmt.Errorf("date: invalid disambiguation")
	}
	switch v.Kind() {
	case KindDateOnly, KindLocalDateTime:
		if options.Location == nil {
			return time.Time{}, ErrLocationRequired
		}
		if options.Resolver != nil {
			return time.Time{}, fmt.Errorf("date: civil conversion uses Location, not Resolver")
		}
		civil, _ := v.Civil()
		return resolveCivil(civil, options.Location, options.Disambiguation)
	case KindOffsetDateTime:
		if options.Location != nil || options.Resolver != nil {
			return time.Time{}, fmt.Errorf("date: offset conversion already has an explicit offset")
		}
		ms, _ := v.UnixMilli()
		offset, _ := v.OffsetSeconds()
		return time.UnixMilli(ms).In(time.FixedZone("", offset)), nil
	case KindZonedInstant:
		if options.Location != nil {
			return time.Time{}, fmt.Errorf("date: named-zone conversion uses Resolver, not Location")
		}
		zone, _ := v.Zone()
		loc, err := resolveZone(zone, options.Resolver)
		if err != nil {
			return time.Time{}, err
		}
		ms, _ := v.UnixMilli()
		t := time.UnixMilli(ms).In(loc)
		civil, _ := v.Civil()
		offset, _ := v.OffsetSeconds()
		_, actualOffset := t.Zone()
		if fields(t) != civil || actualOffset != offset {
			return time.Time{}, ErrZoneMismatch
		}
		return t, nil
	default:
		return time.Time{}, ErrNoTime
	}
}

type zoneTransition struct {
	at            time.Time
	before, after int
}

// TZif offsets are signed 32-bit seconds (Go time/zoneinfo_read.go). Searching
// this instant window covers every possible inverse; fixed zones need no scan.
func locationOffsets(wall time.Time, loc *time.Location) ([]int, []zoneTransition, error) {
	start, end := wall.In(loc).ZoneBounds()
	_, initial := wall.In(loc).Zone()
	if start.IsZero() && end.IsZero() {
		return []int{initial}, nil, nil
	}
	const bound = time.Duration(1<<31) * time.Second
	cursor, limit := wall.Add(-bound), wall.Add(bound)
	offsets := map[int]bool{}
	transitions := []zoneTransition{}
	for {
		_, offset := cursor.In(loc).Zone()
		offsets[offset] = true
		_, next := cursor.In(loc).ZoneBounds()
		if next.IsZero() || next.After(limit) {
			break
		}
		if !next.After(cursor) {
			// Go's POSIX extension reports yearStart+365 days after the
			// year's last transition. In a leap year that synthetic bound
			// precedes Jan 1; the same source branch is constant until then.
			year := cursor.UTC().Year()
			yearStart := time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC)
			yearEnd := time.Date(year+1, 1, 1, 0, 0, 0, 0, time.UTC)
			if next.Equal(yearStart.Add(365*24*time.Hour)) && yearEnd.After(cursor) {
				_, following := yearEnd.In(loc).Zone()
				transitions = append(transitions, zoneTransition{yearEnd, offset, following})
				cursor = yearEnd
				continue
			}
			return nil, nil, fmt.Errorf("date: non-advancing location interval")
		}
		_, following := next.In(loc).Zone()
		transitions = append(transitions, zoneTransition{next, offset, following})
		cursor = next
	}
	values := make([]int, 0, len(offsets))
	for offset := range offsets {
		values = append(values, offset)
	}
	return values, transitions, nil
}
func resolveCivil(civil Civil, loc *time.Location, policy Disambiguation) (time.Time, error) {
	wire := civilWire(civil, true)
	nominal, err := datevalue.Epoch(wire, 0)
	if err != nil {
		return time.Time{}, err
	}
	offsets, transitions, err := locationOffsets(time.UnixMilli(nominal), loc)
	if err != nil {
		return time.Time{}, err
	}
	matches := []int64{}
	var candidateError error
	checkedCandidates := 0
	for _, offset := range offsets {
		ms, err := datevalue.Epoch(wire, offset)
		if err != nil {
			candidateError = err
			continue
		}
		checkedCandidates++
		if fields(time.UnixMilli(ms).In(loc)) == civil {
			matches = append(matches, ms)
		}
	}
	if checkedCandidates == 0 && candidateError != nil {
		return time.Time{}, candidateError
	}
	slices.Sort(matches)
	matches = slices.Compact(matches)
	if len(matches) > 0 {
		if len(matches) > 1 && (policy == "" || policy == Reject) {
			return time.Time{}, ErrAmbiguous
		}
		ms := matches[0]
		if policy == Later {
			ms = matches[len(matches)-1]
		}
		return time.UnixMilli(ms).In(loc), nil
	}
	if policy == "" || policy == Reject {
		return time.Time{}, ErrNonexistent
	}
	for _, transition := range transitions {
		if transition.after <= transition.before {
			continue
		}
		before := transition.at.UnixMilli() + int64(transition.before)*1000
		after := transition.at.UnixMilli() + int64(transition.after)*1000
		if nominal < before || nominal >= after {
			continue
		}
		offset := transition.before
		if policy == Earlier {
			offset = transition.after
		}
		ms, err := datevalue.Epoch(wire, offset)
		if err != nil {
			return time.Time{}, err
		}
		return time.UnixMilli(ms).In(loc), nil
	}
	return time.Time{}, ErrNonexistent
}
