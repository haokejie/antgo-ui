package state_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

func TestExactFieldsBindingsAndPatch(t *testing.T) {
	type row struct {
		ID    value.BigInt   `json:"id"`
		Price *value.Decimal `json:"price"`
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	id, err := value.ParseBigInt("9007199254740993")
	if err != nil {
		t.Fatal(err)
	}
	price, err := value.ParseDecimal("0.00000000000000000100")
	if err != nil {
		t.Fatal(err)
	}
	ref := state.New("orders", []row{{id, &price}})
	price = value.Decimal{}
	path := state.Path(0, "price")
	_, got, err := state.Field[*value.Decimal](ref, path).Source(ctx)
	if err != nil || got == nil || got.String() != "0.00000000000000000100" {
		t.Fatal(got, err)
	}
	if _, _, err := state.Field[string](ref, path).Source(ctx); err == nil {
		t.Fatal("decimal bound as a string")
	}
	for _, invalid := range []state.Assignment{
		state.Patch(ref, path, "1.25"),
		state.Patch(ref, path, id),
		state.Patch(ref, state.Path(0, "price", "text"), "2.50"),
		state.Patch(ref, state.Path(0, "id"), (*value.BigInt)(nil)),
	} {
		if _, err := invalid.JSON(ctx); err == nil {
			t.Fatal("invalid assignment accepted")
		}
	}
	raw, err := state.Patch(ref, path, got).JSON(ctx)
	if err != nil || !strings.Contains(string(raw), `"value":{"kind":"decimal","text":"0.00000000000000000100"}`) {
		t.Fatal(string(raw), err)
	}
	if _, err := state.Patch(ref, path, (*value.Decimal)(nil)).JSON(ctx); err != nil {
		t.Fatal(err)
	}
	c, err := codec.For[row]()
	if err != nil {
		t.Fatal(err)
	}
	atom := c.Properties["price"]
	if err := codec.Validate(atom, json.RawMessage("null")); err != nil {
		t.Fatal(err)
	}
	atom.Format = new("float")
	if err := codec.Validate(atom, json.RawMessage("null")); err == nil {
		t.Fatal("nullable exact atom accepted numeric metadata")
	}
}
