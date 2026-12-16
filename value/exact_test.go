package value_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/value"
)

func TestExactNumbersPreserveDigitsAndIdentity(t *testing.T) {
	for _, text := range []string{"0", "-0", "-9007199254740993", "18446744073709551616", strings.Repeat("9", 400)} {
		integer, err := value.ParseBigInt(text)
		if err != nil || integer.String() != text {
			t.Fatal(text, integer, err)
		}
		c, raw, err := codec.Encode(integer)
		if err != nil || c.Kind != "bigint" || string(raw) != `{"kind":"bigint","text":"`+text+`"}` {
			t.Fatal(c, string(raw), err)
		}
		var restored value.BigInt
		if err := json.Unmarshal(raw, &restored); err != nil || restored != integer {
			t.Fatal(restored, err)
		}
		if text == "0" && integer != (value.BigInt{}) {
			t.Fatal("zero identity changed")
		}
	}
	for _, text := range []string{"0", "-0.000", "0.000000000000000001", "-9007199254740993.00000000000000100", strings.Repeat("9", 400) + ".05"} {
		decimal, err := value.ParseDecimal(text)
		if err != nil || decimal.String() != text {
			t.Fatal(text, decimal, err)
		}
		c, raw, err := codec.Encode(&decimal)
		if err != nil || c.Kind != "decimal" || c.Nullable == nil || !*c.Nullable || string(raw) != `{"kind":"decimal","text":"`+text+`"}` {
			t.Fatal(c, string(raw), err)
		}
		var restored value.Decimal
		if err := json.Unmarshal(raw, &restored); err != nil || restored != decimal {
			t.Fatal(restored, err)
		}
		if text == "0" && decimal != (value.Decimal{}) {
			t.Fatal("zero identity changed")
		}
	}
}

func TestExactNumbersRejectAmbiguousOrMismatchedInput(t *testing.T) {
	for _, text := range []string{"", "+1", "00", "-01", " 1", "1\n", "1.", ".5", "1e10", "NaN", "-Infinity", "０", "1_000"} {
		if _, err := value.ParseBigInt(text); err == nil {
			t.Errorf("bigint accepted %q", text)
		}
		if _, err := value.ParseDecimal(text); err == nil {
			t.Errorf("decimal accepted %q", text)
		}
	}
	if _, err := value.ParseBigInt("1.0"); err == nil {
		t.Fatal("integer accepted decimal")
	}
	saved, err := value.ParseDecimal("3.1400")
	if err != nil {
		t.Fatal(err)
	}
	v := saved
	for _, raw := range []string{`null`, `1`, `"1"`, `{}`, `{"kind":"bigint","text":"12"}`, `{"kind":"decimal","text":1}`, `{"kind":"decimal","text":"2e10"}`, `{"kind":"decimal","text":"1","text":"2"}`, `{"kind":"decimal","text":"1","other":0}`} {
		if err := json.Unmarshal([]byte(raw), &v); err == nil || v != saved {
			t.Errorf("invalid input %s changed state or succeeded: %v %v", raw, v, err)
		}
	}
}
