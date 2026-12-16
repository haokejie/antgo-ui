package radiocontext

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"testing"
)

func TestSnapshotsClearAndScalarCodecAdmission(t *testing.T) {
	name, number, format := "name", "0", "integer"
	v := &protocol.RadioContext{Owner: "group", Prefix: "ant-radio", Name: &name, OptionType: "button", Item: protocol.Codec{Kind: "number", Format: &format}, Value: protocol.ComputedValue{Kind: "number", Number: &number}}
	if err := Validate(v); err != nil {
		t.Fatal(err)
	}
	ctx := With(context.Background(), v)
	*v.Name = "changed"
	*v.Value.Number = "99"
	*v.Item.Format = "float"
	a := Current(ctx)
	if *a.Name != "name" || *a.Value.Number != "0" || *a.Item.Format != "integer" {
		t.Fatal(a)
	}
	*a.Value.Number = "10"
	if *Current(ctx).Value.Number != "0" {
		t.Fatal("snapshot alias")
	}
	if Current(With(ctx, nil)) != nil {
		t.Fatal("empty target did not clear prior owner")
	}
	for _, value := range []protocol.ComputedValue{{Kind: "null"}, {Kind: "undefined"}, {Kind: "string", Scalar: json.RawMessage(`"a"`)}} {
		copy := *Current(ctx)
		copy.Value = value
		if err := Validate(&copy); (err == nil) != (value.Kind != "string") {
			t.Fatal(value, err)
		}
	}
	if raw, err := Store(protocol.Codec{Kind: "boolean"}, protocol.ComputedValue{Kind: "boolean", Scalar: json.RawMessage(`false`)}); err != nil || string(raw) != "false" {
		t.Fatal(string(raw), err)
	}
	if _, err := Store(protocol.Codec{Kind: "array"}, protocol.ComputedValue{Kind: "undefined"}); err == nil {
		t.Fatal("non scalar admitted")
	}
}
