package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/expr"
	"strings"
	"testing"
)

func TestExpressionFieldContractsAndSnapshots(t *testing.T) {
	if _, err := prepare(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{NormalizeExpr: expr.Value()}, input.New(input.Props{})))); err == nil {
		t.Fatal("unnamed normalize accepted")
	}
	for _, props := range []form.ItemProps{
		{NormalizeExpr: expr.Call("add", expr.Value())},
		{Normalize: []string{"trim"}, NormalizeExpr: expr.Value()},
		{Rules: []form.Rule{{Transform: expr.Previous()}}},
		{Rules: []form.Rule{{Type: "array", DefaultField: &form.Rule{Transform: expr.Values()}}}},
	} {
		props.Name = form.Path("name")
		if _, err := prepare(t, form.New(form.Props[profile]{}, form.Item(props, input.New(input.Props{})))); err == nil {
			t.Fatal("accepted invalid expression")
		}
	}
	fields := map[string]expr.Expression{"name": expr.Value()}
	transform := expr.Object(fields)
	component := form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name"), NormalizeExpr: expr.Trim(expr.Value()), Rules: []form.Rule{{Transform: transform}}}, input.New(input.Props{})))
	fields["name"] = expr.Previous()
	page, err := prepare(t, component)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out.String(), "transform") || strings.Contains(out.String(), "previous") {
		t.Fatal(out.String())
	}
	type data struct {
		Flag bool `json:"flag"`
	}
	if _, err = prepare(t, form.New(form.Props[data]{}, form.Item(form.ItemProps{Name: form.Path("flag"), NormalizeExpr: expr.Boolean(expr.Value())}, checkbox.New(checkbox.Props{})))); err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, form.New(form.Props[data]{}, form.Item(form.ItemProps{Name: form.Path("flag"), Normalize: []string{"trim"}}, checkbox.New(checkbox.Props{})))); err == nil {
		t.Fatal("legacy string normalize accepted boolean")
	}
}

func TestValidatorSeparatesTransformedValueFromOriginalStore(t *testing.T) {
	var request form.Validation[profile]
	raw := []byte(`{"name":["name"],"values":{"name":" 12 "},"value":{"kind":"number","number":"12"}}`)
	if err := json.Unmarshal(raw, &request); err != nil {
		t.Fatal(err)
	}
	n, err := request.Value.Float64()
	if err != nil || n != 12 || request.Values.Name != " 12 " {
		t.Fatal(n, request.Values, err)
	}
	original, present, err := request.Field(request.Name)
	if err != nil || !present || string(original) != `" 12 "` {
		t.Fatal(string(original), present, err)
	}
	if err = json.Unmarshal([]byte(`{"name":["name"],"values":{}}`), &request); err == nil {
		t.Fatal("accepted missing computed value")
	}
}
