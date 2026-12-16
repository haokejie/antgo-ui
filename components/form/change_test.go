package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"strings"
	"testing"
)

func TestValuesChangePreservesUndefinedAndSparseProjection(t *testing.T) {
	raw := []byte(`{"changedValues":{"kind":"object","object":{"fields":{"rows":{"kind":"array","array":{"length":3,"items":{"2":{"kind":"string","scalar":"tail"}}}}}}},"allValues":{"kind":"object","object":{"fields":{"flag":{"kind":"boolean","scalar":false},"missing":{"kind":"undefined"},"null":{"kind":"null"}}}}}`)
	var change form.ValuesChange
	if err := json.Unmarshal(raw, &change); err != nil {
		t.Fatal(err)
	}
	c, err := codec.For[form.ValuesChange]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, raw); err != nil {
		t.Fatal(err)
	}
	rows, present, err := change.ChangedValues.Lookup("rows")
	if err != nil || !present {
		t.Fatal("missing rows", err)
	}
	if _, present, err = rows.Lookup(0); err != nil || present {
		t.Fatal("lost array hole", err)
	}
	missing, present, err := change.AllValues.Lookup("missing")
	if err != nil || !present || !missing.IsUndefined() {
		t.Fatal("lost undefined", err)
	}
	if _, err = change.AllValues.JSON(); err == nil {
		t.Fatal("silently discarded undefined")
	}
	if _, _, err = codec.Encode(change); err != nil {
		t.Fatal(err)
	}
}

func TestFieldsChangeSchemaAndSSRBindings(t *testing.T) {
	raw := []byte(`{"changedFields":[{"name":["literal.key",2],"value":{"kind":"undefined"},"touched":true,"validating":false,"validated":true,"errors":["<error>"],"warnings":["<warning>"]}],"allFields":[]}`)
	c, err := codec.For[form.FieldsChange]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, raw); err != nil {
		t.Fatal(err)
	}
	var change form.FieldsChange
	if err = json.Unmarshal(raw, &change); err != nil {
		t.Fatal(err)
	}
	if !change.ChangedFields[0].Value.IsUndefined() || change.ChangedFields[0].Warnings[0] != "<warning>" {
		t.Fatal("lost metadata")
	}
	for _, bad := range []string{strings.Replace(string(raw), `"value":{"kind":"undefined"}`, `"value":null`, 1), strings.Replace(string(raw), `["literal.key",2]`, `[true]`, 1), strings.Replace(string(raw), `"validating":false,`, ``, 1)} {
		if err = codec.Validate(c, []byte(bad)); err == nil {
			t.Fatal("accepted malformed field state", bad)
		}
	}
	values, err := event.NewEndpoint[form.ValuesChange]("/values", func(context.Context, form.ValuesChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		t.Fatal(err)
	}
	fields, err := event.NewEndpoint[form.FieldsChange]("/fields", func(context.Context, form.FieldsChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		t.Fatal(err)
	}
	page, err := prepare(t, form.New(form.Props[profile]{ID: "changes", OnValuesChange: values.Binding(), OnFieldsChange: fields.Binding()}, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{}))))
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err = page.Body().Render(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
	for _, text := range []string{"onValuesChange", "onFieldsChange", "/values", "/fields"} {
		if !strings.Contains(b.String(), text) {
			t.Fatal("missing binding", text)
		}
	}
}
