// Package dateclock supplies the clock policy shared by date components.
package dateclock

import (
	"fmt"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"time"
)

func Capture(scope *render.Scope, value date.Value, policy date.ClockPolicy) (date.Value, protocol.DateClock, error) {
	if !value.IsUndefined() {
		return capture(value, policy, scope.Instant())
	}
	type clockKey date.ClockPolicy
	type snapshot struct {
		now   date.Value
		clock protocol.DateClock
	}
	s, err := render.Memoize(scope, clockKey(policy), func() (snapshot, error) {
		now, clock, err := capture(value, policy, scope.Instant())
		return snapshot{now, clock}, err
	})
	return s.now, s.clock, err
}

func capture(value date.Value, policy date.ClockPolicy, instant time.Time) (date.Value, protocol.DateClock, error) {
	instant = instant.UTC().Truncate(time.Millisecond)
	if policy.Domain == "" {
		policy.Domain = date.ClockUTC
		if !value.IsUndefined() {
			policy.Domain = date.ClockSnapshot
		}
	}
	if policy.Domain != date.ClockUTC && policy.Domain != date.ClockFixedOffset && policy.Domain != date.ClockSnapshot && policy.Domain != date.ClockZone && policy.Domain != date.ClockBrowser {
		return date.Value{}, protocol.DateClock{}, fmt.Errorf("date clock: invalid domain")
	}
	const maxSafeInteger = 9007199254740991
	if int64(policy.OffsetSeconds) > maxSafeInteger || int64(policy.OffsetSeconds) < -maxSafeInteger || policy.OffsetSeconds%60 != 0 || policy.Domain != date.ClockFixedOffset && policy.OffsetSeconds != 0 {
		return date.Value{}, protocol.DateClock{}, fmt.Errorf("date clock: offset requires a safe whole-minute fixed offset")
	}
	descriptor := protocol.DateClock{Domain: string(policy.Domain), OffsetSeconds: float64(policy.OffsetSeconds)}
	if policy.Domain == date.ClockZone {
		if policy.Zone == "" || policy.Zone == "Local" {
			return value, protocol.DateClock{}, fmt.Errorf("date clock: ClockZone requires an explicit IANA zone")
		}
		location, err := time.LoadLocation(policy.Zone)
		if err != nil {
			return value, protocol.DateClock{}, fmt.Errorf("date clock: %w", err)
		}
		instant = instant.In(location)
		descriptor.Zone = &policy.Zone
	} else if policy.Zone != "" {
		return value, protocol.DateClock{}, fmt.Errorf("date clock: Zone requires ClockZone")
	}
	if value.IsUndefined() {
		if policy.Domain == date.ClockSnapshot {
			return value, protocol.DateClock{}, fmt.Errorf("date clock: snapshot requires Now")
		}
		kind := date.KindLocalDateTime
		if policy.Domain == date.ClockFixedOffset {
			instant = instant.In(time.FixedZone("", policy.OffsetSeconds))
			kind = date.KindOffsetDateTime
		}
		var err error
		value, err = date.FromTime(instant, date.FromTimeOptions{Kind: kind})
		if err != nil {
			return value, protocol.DateClock{}, err
		}
	}
	if !value.IsValid() {
		return value, protocol.DateClock{}, fmt.Errorf("date clock: Now must be a valid date")
	}
	return value, descriptor, nil
}
