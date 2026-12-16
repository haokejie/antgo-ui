package typography

import (
	"context"
	"errors"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"reflect"
	"testing"
)

func TestSharedProgramPreservesChildPresenceAndDecorationOrder(t *testing.T) {
	var encoded struct {
		Children protocol.ComputedValue   `json:"children"`
		Nodes    []protocol.ComputedValue `json:"nodes"`
	}
	err := evaluate(t.Context(), "encodeContent", map[string]any{
		"array": true, "absent": false,
		"nodes": []any{
			map[string]any{"undefined": false, "value": 0},
			map[string]any{"undefined": true, "value": nil},
			map[string]any{"undefined": false, "value": nil},
			map[string]any{"undefined": false, "value": false},
			map[string]any{"undefined": false, "value": math.Copysign(0, -1)},
		},
	}, &encoded)
	if err != nil {
		t.Fatal(err)
	}
	if encoded.Children.Kind != "array" || len(encoded.Nodes) != 5 {
		t.Fatal("child array boundaries were lost", encoded)
	}
	for i, kind := range []string{"number", "undefined", "null", "boolean", "number"} {
		if encoded.Nodes[i].Kind != kind {
			t.Fatalf("child %d: %+v", i, encoded.Nodes[i])
		}
	}
	if encoded.Nodes[0].Number == nil || *encoded.Nodes[0].Number != "0" || encoded.Nodes[4].Number == nil || *encoded.Nodes[4].Number != "-0" || string(encoded.Nodes[3].Scalar) != "false" {
		t.Fatal("zero, negative zero or false was normalized", encoded.Nodes)
	}
	var tags []string
	err = evaluate(t.Context(), "decorationTags", map[string]bool{"strong": true, "underline": true, "delete": true, "code": true, "mark": true, "keyboard": true, "italic": true}, &tags)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(tags, []string{"i", "kbd", "mark", "code", "del", "u", "strong"}) {
		t.Fatal("fixed native wrapper order changed", tags)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if err := evaluate(ctx, "decorationTags", nil, &tags); !errors.Is(err, context.Canceled) {
		t.Fatal("canceled request started the shared program", err)
	}
}
