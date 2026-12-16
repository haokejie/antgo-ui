package codec_test

import (
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"testing"
)

func TestFixedArraysKeepTheirExactShapeBeforeGoDecoding(t *testing.T) {
	pair, err := codec.For[[2]int]()
	if err != nil || pair.Length == nil || *pair.Length != 2 || pair.Nullable != nil {
		t.Fatal("fixed array shape lost", pair, err)
	}
	for _, raw := range []string{`[]`, `[1]`, `[1,2,3]`, `null`} {
		if err := codec.Validate(pair, []byte(raw)); err == nil {
			t.Fatal("accepted a value Go would pad or truncate", raw)
		}
	}
	if err := codec.Validate(pair, []byte(`[1,2]`)); err != nil {
		t.Fatal(err)
	}
	if _, _, _, err := codec.At(pair, nil, []any{float64(2)}); err == nil {
		t.Fatal("accepted a path outside the fixed pair")
	}
	slice, err := codec.For[[]int]()
	if err != nil || slice.Length != nil {
		t.Fatal(slice, err)
	}
	if codec.BindingCompatible(pair, slice) || codec.BindingCompatible(slice, pair) {
		t.Fatal("fixed and variable arrays are not interchangeable value owners")
	}
	zero, err := codec.For[[0]int]()
	if err != nil || codec.Validate(zero, []byte(`[]`)) != nil || codec.Validate(zero, []byte(`[1]`)) == nil {
		t.Fatal("explicit zero length was lost", err)
	}
}

func TestNullableDatePairsPreserveBothEndpointTags(t *testing.T) {
	type Pair [2]date.Value
	pair, err := codec.For[*Pair]()
	if err != nil || pair.Length == nil || *pair.Length != 2 || pair.Nullable == nil || !*pair.Nullable {
		t.Fatal(pair, err)
	}
	for _, raw := range []string{`null`, `[{"kind":"undefined"},{"kind":"null"}]`} {
		if err := codec.Validate(pair, []byte(raw)); err != nil {
			t.Fatal(raw, err)
		}
	}
	for _, raw := range []string{`[]`, `[{"kind":"null"}]`, `[{"kind":"null"},{"kind":"null"},{"kind":"null"}]`} {
		if err := codec.Validate(pair, []byte(raw)); err == nil {
			t.Fatal("nullable pair accepted the wrong endpoint count", raw)
		}
	}
	length, negative, yes, sparse := 2, -1, true, "sparse"
	for _, malformed := range []protocol.Codec{
		{Kind: "date", Nullable: &yes, Length: &length},
		{Kind: "array", Nullable: &yes, Length: &negative, Items: pair.Items},
		{Kind: "array", Nullable: &yes, Length: &length, Format: &sparse, Items: pair.Items},
	} {
		if err := codec.Validate(malformed, []byte(`null`)); err == nil {
			t.Fatal("null bypassed the fixed array schema", malformed)
		}
	}
}
