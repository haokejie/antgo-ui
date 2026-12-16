package key_test

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"testing"
)

func TestTypedKeysKeepStableIdentityAcrossReordering(t *testing.T) {
	if key.Int(1).Canonical() == key.String("1").Canonical() {
		t.Fatal("numeric and string keys collapsed")
	}
	if key.Uint(1).Canonical() != key.Int(1).Canonical() {
		t.Fatal("same numeric key changed identity")
	}
	if key.String("").Canonical() == (key.Value{}).Canonical() {
		t.Fatal("empty string collapsed into absent key")
	}
	ids := func(order []key.Value) map[string]string {
		scope := render.NewScope()
		ctx := render.WithRegion(context.Background(), "rows")
		result := map[string]string{}
		for _, value := range order {
			id, err := scope.InstanceID(ctx, "", "input", value)
			if err != nil {
				t.Fatal(err)
			}
			result[value.Canonical()] = id
		}
		return result
	}
	a, b := key.Int(9007199254740993), key.String("9007199254740993")
	first, second := ids([]key.Value{a, b}), ids([]key.Value{b, a})
	for canonical, id := range first {
		if second[canonical] != id {
			t.Fatal("key identity depends on array index")
		}
	}
}
