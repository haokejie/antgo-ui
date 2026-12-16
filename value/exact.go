package value

import (
	"encoding/json"
	"fmt"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/schema/exact"
)

// BigInt is an immutable base-ten integer. Its zero value represents 0.
type BigInt struct{ text string }

// Decimal preserves the supplied digits, including trailing fractional zeros.
// Its zero value represents 0.
type Decimal struct{ text string }

// ParseBigInt accepts an optional minus sign and integer digits without leading zeros.
func ParseBigInt(text string) (BigInt, error) {
	if !exact.Valid("bigint", text) {
		return BigInt{}, fmt.Errorf("value: invalid bigint")
	}
	return BigInt{canonicalZero(text)}, nil
}

// ParseDecimal accepts an integer with an optional decimal point and fractional
// digits. Exponents, leading plus signs and whitespace are rejected.
func ParseDecimal(text string) (Decimal, error) {
	if !exact.Valid("decimal", text) {
		return Decimal{}, fmt.Errorf("value: invalid decimal")
	}
	return Decimal{canonicalZero(text)}, nil
}

func canonicalZero(text string) string {
	if text == "0" {
		return ""
	}
	return text
}

func numberText(text string) string {
	if text == "" {
		return "0"
	}
	return text
}

func (v BigInt) String() string  { return numberText(v.text) }
func (v Decimal) String() string { return numberText(v.text) }

func (BigInt) AntGoDataSchema() (json.RawMessage, error) {
	return json.RawMessage(`{"kind":"bigint"}`), nil
}

func (Decimal) AntGoDataSchema() (json.RawMessage, error) {
	return json.RawMessage(`{"kind":"decimal"}`), nil
}

func (v BigInt) MarshalJSON() ([]byte, error) {
	return json.Marshal(protocol.ExactNumber{Kind: "bigint", Text: v.String()})
}

func (v Decimal) MarshalJSON() ([]byte, error) {
	return json.Marshal(protocol.ExactNumber{Kind: "decimal", Text: v.String()})
}

func (v *BigInt) UnmarshalJSON(raw []byte) error {
	text, err := exact.Decode("bigint", raw)
	if err == nil {
		v.text = canonicalZero(text)
	}
	return err
}

func (v *Decimal) UnmarshalJSON(raw []byte) error {
	text, err := exact.Decode("decimal", raw)
	if err == nil {
		v.text = canonicalZero(text)
	}
	return err
}
