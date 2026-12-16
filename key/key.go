// Package key provides stable, typed identities for component reconciliation.
package key

import (
	"strconv"
)

// Value keeps string and numeric identities distinct, including integers above JS's safe range.
type Value struct{ kind, value string }

func String(value string) Value { return Value{kind: "string", value: value} }
func Int(value int64) Value     { return Value{kind: "number", value: strconv.FormatInt(value, 10)} }
func Uint(value uint64) Value   { return Value{kind: "number", value: strconv.FormatUint(value, 10)} }
func (v Value) IsSet() bool     { return v.kind != "" }
func (v Value) Canonical() string {
	if !v.IsSet() {
		return ""
	}
	return "[" + strconv.Quote(v.kind) + "," + strconv.Quote(v.value) + "]"
}
