package expr_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"strings"
	"testing"
)

func TestExpressionsValidateScopesArityAndSnapshots(t *testing.T) {
	for _, expression := range []expr.Expression{expr.Call("eval", expr.Value()), expr.Call("add", expr.Value()), expr.Item(), expr.Previous(), expr.Values(), expr.Literal(math.NaN()), expr.Trim(expr.Expression{})} {
		if _, err := expression.JSON(false); err == nil {
			t.Fatal("accepted invalid expression")
		}
	}
	for _, expression := range []expr.Expression{expr.Previous(), expr.Values(), expr.Map(expr.Value(), expr.Upper(expr.Item())), expr.Reduce(expr.Value(), expr.Literal(0), expr.Call("add", expr.Accumulator(), expr.Index()))} {
		if _, err := expression.JSON(true); err != nil {
			t.Fatal(err)
		}
	}
	fields := map[string]expr.Expression{"name": expr.Value()}
	object := expr.Object(fields)
	fields["name"] = expr.Previous()
	raw, err := object.JSON(false)
	if err != nil {
		t.Fatal(err)
	}
	raw[0] = '!'
	again, err := object.JSON(false)
	var wire protocol.Expression
	if err != nil || json.Unmarshal(again, &wire) != nil || wire.Object.Fields["name"].Op != "value" {
		t.Fatal(string(again), err)
	}
	literal := map[string]string{"name": "original"}
	frozen := expr.Literal(literal)
	literal["name"] = "changed"
	encoded, err := frozen.JSON(false)
	if err != nil || strings.Contains(string(encoded), "changed") {
		t.Fatal(encoded, err)
	}
	deep := expr.Value()
	for range 18 {
		deep = expr.Trim(deep)
	}
	if _, err = deep.JSON(false); err == nil {
		t.Fatal("unbounded expression")
	}
}
