package form_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func TestArrayDefaultFieldSnapshotsAndValidation(t *testing.T) {
	type values struct {
		Names []string `json:"names"`
	}
	child := form.Rule{Min: option.Some(3.0), Message: "original"}
	rules := []form.Rule{{Type: "array", DefaultField: &child}}
	component := form.New(form.Props[values]{}, form.Item(form.ItemProps{Name: form.Path("names"), Rules: rules}, checkbox.Group(checkbox.GroupProps[string]{Options: []checkbox.GroupOption[string]{{Value: "a"}}})))
	child.Message = "changed"
	page, err := prepare(t, component)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body.String(), "defaultField") || !strings.Contains(body.String(), "original") || strings.Contains(body.String(), "changed") {
		t.Fatal(body.String())
	}
	cycle := form.Rule{Type: "array"}
	cycle.DefaultField = &cycle
	for _, rule := range []form.Rule{
		{DefaultField: &form.Rule{Required: option.Some(true)}},
		{Type: "string", DefaultField: &form.Rule{}},
		cycle,
		{Type: "array", DefaultField: &form.Rule{Required: option.Null[bool]()}},
		{Type: "array", DefaultField: &form.Rule{ValidateTriggers: []string{"blur"}}},
	} {
		if _, err := prepare(t, form.New(form.Props[values]{}, form.Item(form.ItemProps{Name: form.Path("names"), Rules: []form.Rule{rule}}, checkbox.Group(checkbox.GroupProps[string]{})))); err == nil {
			t.Fatalf("accepted invalid rule %+v", rule.Type)
		}
	}
}

func TestNestedDefaultFieldChecksValidatorCodec(t *testing.T) {
	type values struct {
		Names []string `json:"names"`
	}
	wrong, err := form.NewValidator[profile]("/wrong-array-validator", func(context.Context, form.Validation[profile]) ([]string, error) { return nil, nil })
	if err != nil {
		t.Fatal(err)
	}
	_, err = prepare(t, form.New(form.Props[values]{}, form.Item(form.ItemProps{Name: form.Path("names"), Rules: []form.Rule{{Type: "array", DefaultField: &form.Rule{Validator: wrong.Binding()}}}}, checkbox.Group(checkbox.GroupProps[string]{}))))
	if err == nil {
		t.Fatal("accepted incompatible nested validator")
	}
}

func TestNamedFieldsSnapshotDepthAndIndexContracts(t *testing.T) {
	type values struct {
		Names []string `json:"names"`
	}
	makeItem := func(rule form.Rule) templ.Component {
		return form.New(form.Props[values]{}, form.Item(form.ItemProps{Name: form.Path("names"), Rules: []form.Rule{rule}}, checkbox.Group(checkbox.GroupProps[string]{})))
	}
	named := map[string]form.Rule{"0": {Message: "before-change", Pattern: "^A"}}
	item := makeItem(form.Rule{Type: "array", Fields: named})
	named["0"] = form.Rule{Message: "after-change"}
	page, err := prepare(t, item)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(t.Context(), &out); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out.String(), "before-change") || strings.Contains(out.String(), "after-change") {
		t.Fatal("nested rule was not snapshotted")
	}
	cycle := form.Rule{Type: "object", Fields: map[string]form.Rule{}}
	cycle.Fields["nested"] = cycle
	wrong, err := form.NewValidator[profile]("/wrong-fields-validator", func(context.Context, form.Validation[profile]) ([]string, error) { return nil, nil })
	if err != nil {
		t.Fatal(err)
	}
	invalid := []form.Rule{
		{Type: "string", Fields: named}, cycle,
		{Type: "array", Fields: map[string]form.Rule{"0": {Required: option.Null[bool]()}}},
		{Type: "array", Fields: map[string]form.Rule{"0": {ValidateTriggers: []string{"blur"}}}},
		{Type: "array", Fields: map[string]form.Rule{"0": {Validator: wrong.Binding()}}},
	}
	for _, i := range []string{"-1", "1.2", "01", "4294967295", "foo", ""} {
		invalid = append(invalid, form.Rule{Type: "array", Fields: map[string]form.Rule{i: {}}})
	}
	for i, r := range invalid {
		if _, err := prepare(t, makeItem(r)); err == nil {
			t.Errorf("unexpectedly accepted invalid nested rule %d", i)
		}
	}
}
