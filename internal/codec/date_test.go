package codec_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"testing"
)

func TestDateCodecIsAtomicInsidePartialModels(t *testing.T) {
	date := protocol.Codec{Kind: "date"}
	root := protocol.Codec{Kind: "object", Required: []string{"when"}, Properties: map[string]protocol.Codec{"when": date}}
	partial := codec.Partial(root)
	for _, raw := range []string{`{}`, `{"when":{"kind":"undefined"}}`, `{"when":{"kind":"date-only","civil":{"year":2024,"month":2,"day":29}}}`} {
		if err := codec.Validate(partial, []byte(raw)); err != nil {
			t.Fatal(raw, err)
		}
	}
	if err := codec.Validate(partial, []byte(`{"when":{"kind":"date-only"}}`)); err == nil {
		t.Fatal("Partial weakened the date union")
	}
	if _, _, _, err := codec.At(root, map[string]any{}, []any{"when", "civil"}); err == nil {
		t.Fatal("NamePath entered an atomic date")
	}
	if codec.BindingCompatible(date, protocol.Codec{Kind: "string"}) || codec.BindingCompatible(date, protocol.Codec{Kind: "object"}) {
		t.Fatal("date binding accepted another kind")
	}
}

func TestNestedDateDecoderRetainsDuplicateFieldEvidence(t *testing.T) {
	date := protocol.Codec{Kind: "date"}
	root := protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"when": date}}
	for _, raw := range []string{
		`{"when":{"kind":"undefined","kind":"null"}}`,
		`{"when":{"kind":"date-only","civil":{"year":2024,"year":2020,"month":2,"day":29}}}`,
	} {
		if err := codec.Validate(root, []byte(raw)); err == nil {
			t.Fatal("duplicate date field was erased by a generic map", raw)
		}
	}
}

func TestDatePointerAndTaggedPresenceRemainDistinct(t *testing.T) {
	yes := true
	date := protocol.Codec{Kind: "date"}
	pointer := date
	pointer.Nullable = &yes
	for _, raw := range []string{`null`, `{"kind":"null"}`, `{"kind":"undefined"}`} {
		if err := codec.Validate(pointer, []byte(raw)); err != nil {
			t.Fatal(raw, err)
		}
	}
	if err := codec.Validate(date, []byte(`null`)); err == nil {
		t.Fatal("non-pointer date accepted raw null")
	}
	malformed := protocol.Codec{Kind: "date", Nullable: &yes, Properties: map[string]protocol.Codec{"civil": {Kind: "object"}}}
	if err := codec.Validate(malformed, []byte(`null`)); err == nil {
		t.Fatal("nullable date bypassed atomic schema validation")
	}
	root := protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"when": date}}
	initialized, err := codec.Initialize(root, json.RawMessage(`{}`), []any{"when"}, json.RawMessage(`{"kind":"undefined"}`))
	if err != nil || string(initialized) != `{"when":{"kind":"undefined"}}` {
		t.Fatal(string(initialized), err)
	}
}
