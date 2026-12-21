// Package date preserves calendar dates, civil times and explicitly zoned instants.
package date

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/datevalue"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type Kind string

const (
	KindUndefined      Kind = "undefined"
	KindNull           Kind = "null"
	KindInvalid        Kind = "invalid"
	KindDateOnly       Kind = "date-only"
	KindLocalDateTime  Kind = "local-datetime"
	KindOffsetDateTime Kind = "offset-datetime"
	KindZonedInstant   Kind = "zoned-instant"
)

// Civil is a copy of calendar fields, without an implicit time zone or instant.
// DateOnly uses Year, Month and Day; its remaining fields are zero.
type Civil struct{ Year, Month, Day, Hour, Minute, Second, Millisecond int }

// Value is immutable. Its zero value is Undefined; it does not mean a zero time.
type Value struct{ wire *protocol.DateValue }

func Undefined() Value { return Value{} }
func Null() Value      { return Value{wire: &protocol.DateValue{Kind: string(KindNull)}} }
func Invalid() Value   { return Value{wire: &protocol.DateValue{Kind: string(KindInvalid)}} }
func (v Value) Kind() Kind {
	if v.wire == nil {
		return KindUndefined
	}
	return Kind(v.wire.Kind)
}
func (v Value) IsUndefined() bool { return v.Kind() == KindUndefined }
func (v Value) IsNull() bool      { return v.Kind() == KindNull }
func (v Value) IsInvalid() bool   { return v.Kind() == KindInvalid }
func (v Value) IsValid() bool {
	switch v.Kind() {
	case KindDateOnly, KindLocalDateTime, KindOffsetDateTime, KindZonedInstant:
		return true
	}
	return false
}
func (Value) AntGoDataSchema() (json.RawMessage, error) {
	return json.RawMessage(`{"kind":"date"}`), nil
}
func (v Value) node() protocol.DateValue {
	if v.wire == nil {
		return protocol.DateValue{Kind: string(KindUndefined)}
	}
	return *v.wire
}
func (v Value) MarshalJSON() ([]byte, error) {
	// Values are immutable and validated at construction or JSON ingress.
	// Serializing the same value for multiple picker projections needs no VM.
	return json.Marshal(v.node())
}
func (v *Value) UnmarshalJSON(raw []byte) error {
	if v == nil {
		return fmt.Errorf("date: cannot unmarshal into nil Value")
	}
	n, err := datevalue.Decode(raw)
	if err != nil {
		return err
	}
	v.wire = &n
	return nil
}
func checked(n protocol.DateValue) (Value, error) {
	if err := datevalue.Validate(n); err != nil {
		return Value{}, err
	}
	return Value{wire: &n}, nil
}
func pointer(n int) *float64 { v := float64(n); return &v }
func civilWire(c Civil, clock bool) protocol.DateCivil {
	n := protocol.DateCivil{Year: float64(c.Year), Month: float64(c.Month), Day: float64(c.Day)}
	if clock {
		n.Hour = pointer(c.Hour)
		n.Minute = pointer(c.Minute)
		n.Second = pointer(c.Second)
		n.Millisecond = pointer(c.Millisecond)
	}
	return n
}
func Date(year, month, day int) (Value, error) {
	c := civilWire(Civil{Year: year, Month: month, Day: day}, false)
	return checked(protocol.DateValue{Kind: string(KindDateOnly), Civil: &c})
}
func Local(civil Civil) (Value, error) {
	c := civilWire(civil, true)
	return checked(protocol.DateValue{Kind: string(KindLocalDateTime), Civil: &c})
}
func Offset(civil Civil, offsetSeconds int) (Value, error) {
	c := civilWire(civil, true)
	epoch, err := datevalue.Epoch(c, offsetSeconds)
	if err != nil {
		return Value{}, err
	}
	ms := float64(epoch)
	return checked(protocol.DateValue{Kind: string(KindOffsetDateTime), Civil: &c, EpochMs: &ms, OffsetSeconds: pointer(offsetSeconds)})
}
func (v Value) Civil() (Civil, bool) {
	n := v.node()
	if n.Civil == nil {
		return Civil{}, false
	}
	c := n.Civil
	out := Civil{Year: int(c.Year), Month: int(c.Month), Day: int(c.Day)}
	if c.Hour != nil {
		out.Hour = int(*c.Hour)
		out.Minute = int(*c.Minute)
		out.Second = int(*c.Second)
		out.Millisecond = int(*c.Millisecond)
	}
	return out, true
}
func (v Value) UnixMilli() (int64, bool) {
	n := v.node()
	if n.EpochMs == nil {
		return 0, false
	}
	return int64(*n.EpochMs), true
}
func (v Value) OffsetSeconds() (int, bool) {
	n := v.node()
	if n.OffsetSeconds == nil {
		return 0, false
	}
	return int(*n.OffsetSeconds), true
}
func (v Value) Zone() (string, bool) {
	n := v.node()
	if n.Zone == nil {
		return "", false
	}
	return *n.Zone, true
}
