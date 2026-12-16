package state_test

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"testing"
)

func TestPartialFieldSourceKeepsAbsenceNullAndPathKinds(t *testing.T) {
	type row struct {
		Name *string `json:"name"`
	}
	type data struct {
		Literal string `json:"a.b"`
		Rows    []row  `json:"rows"`
		Flag    bool   `json:"flag"`
	}
	scope := render.NewScope()
	ctx := render.WithScope(context.Background(), scope)
	ref := state.NewPartial[data]("partial", option.Value[data]{})
	for _, path := range []state.NamePath{state.Path("a.b"), state.Path("rows", 0, "name")} {
		raw, value, err := state.Field[string](ref, path).Source(ctx)
		if err != nil || value != "" {
			t.Fatalf("source=%s value=%q err=%v", raw, value, err)
		}
	}
	if len(scope.Models()) != 1 || string(scope.Models()[0].Initial) != "{}" {
		t.Fatal("binding populated absent values")
	}
	if _, _, err := state.Field[string](ref, state.Path("rows", "0", "name")).Source(ctx); err == nil {
		t.Fatal("string index accepted for array")
	}
	if _, _, err := state.Field[string](ref, state.Path("flag")).Source(ctx); err == nil {
		t.Fatal("wrong control type accepted")
	}
	ref2 := state.NewPartial("nullable", option.Some(data{Rows: []row{{Name: nil}}}))
	if _, v, err := state.Field[string](ref2, state.Path("rows", 0, "name")).Source(ctx); err != nil || v != "" {
		t.Fatal(v, err)
	}
	var root map[string]json.RawMessage
	if err := json.Unmarshal(scope.Models()[1].Initial, &root); err != nil {
		t.Fatal(err)
	}
	if string(root["rows"]) != `[{"name":null}]` {
		t.Fatalf("null lost: %s", root["rows"])
	}
}
func TestNamePathValidationAndSnapshot(t *testing.T) {
	for _, parts := range [][]any{nil, {true}, {nil}, {-1}, {uint64(9007199254740992)}, {1.5}} {
		if _, err := state.Path(parts...).MarshalJSON(); err == nil {
			t.Fatalf("accepted %v", parts)
		}
	}
	p := state.Path("literal.dot", 0, "0")
	raw, err := json.Marshal(p)
	if err != nil || string(raw) != `["literal.dot",0,"0"]` {
		t.Fatal(string(raw), err)
	}
	var q state.NamePath
	if err = json.Unmarshal(raw, &q); err != nil {
		t.Fatal(err)
	}
	parts, err := q.Parts()
	if err != nil {
		t.Fatal(err)
	}
	parts[0] = "mutated"
	next, _ := json.Marshal(q)
	if string(next) != string(raw) {
		t.Fatal("mutable path")
	}
}
func TestPatchRejectsUnknownOrIncompatibleFieldsBeforeRender(t *testing.T) {
	type data struct {
		Name string `json:"name"`
	}
	ctx := render.WithScope(context.Background(), render.NewScope())
	ref := state.NewPartial[data]("patch", option.Value[data]{})
	for _, action := range []state.Assignment{state.Patch(ref, state.Path("missing"), "x"), state.Patch(ref, state.Path("name"), true), state.Patch(ref, state.Path(), "x")} {
		if _, err := action.JSON(ctx); err == nil {
			t.Fatal("invalid patch serialized")
		}
	}
	raw, err := state.Patch(ref, state.Path("name"), "").JSON(ctx)
	if err != nil {
		t.Fatal(err)
	}
	command, err := protocol.Decode[protocol.Command]("Command", raw)
	if err != nil || command.Type != "model.patch" {
		t.Fatal(string(raw), err)
	}
}

func TestPartialRootMustBeAnObjectEvenForNullableGoTypes(t *testing.T) {
	ctx := render.WithScope(context.Background(), render.NewScope())
	if _, _, err := state.Bind(state.NewPartial("null-map", option.Some(map[string]string(nil)))).Source(ctx); err == nil {
		t.Fatal("null map accepted as Form store")
	}
	if _, _, err := state.Bind(state.NewPartial("number", option.Value[int]{})).Source(ctx); err == nil {
		t.Fatal("scalar accepted as Form store")
	}
}

func TestBindingChecksNestedShapeAndNumberFormatBeforeAnyValueExists(t *testing.T) {
	type object struct {
		Number float64 `json:"number"`
		Nested struct {
			Name string `json:"name"`
		} `json:"nested"`
	}
	ctx := render.WithScope(context.Background(), render.NewScope())
	ref := state.NewPartial[object]("shape", option.Value[object]{})
	if _, _, err := state.Field[int](ref, state.Path("number")).Source(ctx); err == nil {
		t.Fatal("float bound as integer")
	}
	type wrong struct {
		Other string `json:"other"`
	}
	if _, _, err := state.Field[wrong](ref, state.Path("nested")).Source(ctx); err == nil {
		t.Fatal("incompatible object shape accepted")
	}
}
