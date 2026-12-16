package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"strings"
	"testing"
)

func TestValidateFieldsSnapshotsNamesAndCompilesResultCallbacks(t *testing.T) {
	ref := form.NewRef[profile]("validate", option.Value[profile]{})
	names := []form.NamePath{form.Path("name")}
	command := ref.ValidateFields(form.ValidateOptions{Names: names, Recursive: true, Dirty: true, ValidateOnly: true, OnSuccess: event.Do[value.Value](state.Set(state.New("done", false), true))})
	names[0] = form.Path("mutated")
	page, err := prepare(t, button.New(button.Props{OnClick: event.Do[button.Click](command)}))
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err = page.Body().Render(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
	text := strings.ReplaceAll(b.String(), "&#34;", "\"")
	for _, want := range []string{`"form.validate"`, `"paths":[["name"]]`, `"recursive":true`, `"dirty":true`, `"validateOnly":true`, `"onSuccess"`} {
		if !strings.Contains(text, want) {
			t.Fatalf("missing %s in %s", want, text)
		}
	}
	for _, paths := range [][]form.NamePath{nil, {}} {
		result, err := prepare(t, button.New(button.Props{OnClick: event.Do[button.Click](ref.ValidateFields(form.ValidateOptions{Names: paths}))}))
		if err != nil {
			t.Fatal(err)
		}
		b.Reset()
		if err = result.Body().Render(context.Background(), &b); err != nil {
			t.Fatal(err)
		}
		if strings.Contains(b.String(), `paths`) != (paths != nil) {
			t.Fatalf("names presence lost: %s", b.String())
		}
	}
}
func TestValidateFieldsRejectsInvalidNamesAndValidationCallbacks(t *testing.T) {
	ref := form.NewRef[profile]("validate", option.Value[profile]{})
	endpoint, err := event.NewEndpoint[value.Value]("/check", func(context.Context, value.Value) (event.Result, error) { return event.Result{}, nil }, event.WithKind(event.Validation))
	if err != nil {
		t.Fatal(err)
	}
	for _, options := range []form.ValidateOptions{{Names: []form.NamePath{{}}}, {Names: []form.NamePath{form.Path(true)}}, {OnSuccess: endpoint.Binding()}} {
		if _, err = prepare(t, button.New(button.Props{OnClick: event.Do[button.Click](ref.ValidateFields(options))})); err == nil {
			t.Fatal("invalid validation accepted")
		}
	}
	var zero form.Ref[profile]
	if _, err = prepare(t, button.New(button.Props{OnClick: event.Do[button.Click](zero.ValidateFields(form.ValidateOptions{}))})); err == nil {
		t.Fatal("zero Ref accepted")
	}
}
func TestValidateFailedLosslessResultCodecAndUndefinedMessage(t *testing.T) {
	c, err := codec.For[form.ValidateFailed]()
	if err != nil {
		t.Fatal(err)
	}
	raw := json.RawMessage(`{"message":{"kind":"undefined"},"values":{"kind":"object","object":{"fields":{"missing":{"kind":"undefined"},"rows":{"kind":"array","array":{"length":2,"items":{"1":{"kind":"null"}}}}}}},"errorFields":[],"outOfDate":true}`)
	if err = codec.Validate(c, raw); err != nil {
		t.Fatal(err)
	}
	var failure form.ValidateFailed
	if err = json.Unmarshal(raw, &failure); err != nil {
		t.Fatal(err)
	}
	if !failure.Message.IsUndefined() || !failure.OutOfDate {
		t.Fatalf("lost result: %+v", failure)
	}
	missing, exists, err := failure.Values.Lookup("missing")
	if err != nil || !exists || !missing.IsUndefined() {
		t.Fatal("undefined property lost")
	}
}
