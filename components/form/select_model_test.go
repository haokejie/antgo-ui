package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"reflect"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

type selectFieldLabelled struct {
	Value value.Value `json:"value"`
	Label value.Value `json:"label"`
}

func selectFieldComputed(t *testing.T, raw string) value.Value {
	t.Helper()
	var v value.Value
	if err := json.Unmarshal([]byte(raw), &v); err != nil {
		t.Fatal(err)
	}
	return v
}

func typedSelectField[T any](t *testing.T, initial option.Value[struct {
	City T `json:"city"`
}], labelled, multiple bool) (protocol.SelectBoxConfig, json.RawMessage, string) {
	t.Helper()
	ref := form.NewRef("typed-select", initial)
	props := selectbox.Props[T]{ID: "typed-city", LabelInValue: labelled, Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha")}, {Value: "b", Label: content.Text("Beta")}, {Value: nil, Label: content.Text("Null choice")}}}
	if multiple {
		props.Mode = selectbox.Multiple
	}
	var stored json.RawMessage
	component := antgo.Group(form.New(form.Props[struct {
		City T `json:"city"`
	}]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("city")}, selectbox.New(props))), templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		model, err := scope.Model("form-typed-select")
		stored = append(json.RawMessage{}, model.Initial...)
		return err
	}))
	page, err := prepare(t, component)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-component="selectbox"[^>]*data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Select descriptor", body.String())
	}
	wire, err := protocol.Decode[protocol.SelectBoxConfig]("SelectBoxConfig", []byte(html.UnescapeString(match[1])))
	if err != nil {
		t.Fatal(err)
	}
	if !wire.Controlled || wire.Binding == nil || wire.Binding.Model != "form-typed-select" || len(wire.Binding.Path) != 1 || string(wire.Binding.Path[0]) != `"city"` {
		t.Fatal("named Form source was not retained", wire.Binding, wire.Controlled)
	}
	return wire, stored, body.String()
}

func TestSelectFormTypedLabelledObjectAndComputedRootKeepTheirStoredCodec(t *testing.T) {
	label := selectFieldLabelled{Value: selectFieldComputed(t, `{"kind":"string","scalar":"a"}`)}
	wire, stored, body := typedSelectField(t, option.Some(struct {
		City *selectFieldLabelled `json:"city"`
	}{&label}), true, false)
	_, want, err := codec.Encode(&label)
	if err != nil {
		t.Fatal(err)
	}
	if wire.ValueCodec.Kind != "object" || wire.ValueCodec.Nullable == nil || !*wire.ValueCodec.Nullable || wire.ValueCodec.Properties["value"].Kind != "value" || !bytes.Equal(wire.Value, want) || !bytes.Contains(stored, []byte(`"label":{"kind":"undefined"}`)) || !strings.Contains(body, "Alpha") {
		t.Fatal(wire, string(stored), body)
	}
	wire, _, _ = typedSelectField(t, option.Some(struct {
		City selectFieldLabelled `json:"city"`
	}{label}), true, false)
	if wire.ValueCodec.Nullable != nil && *wire.ValueCodec.Nullable || wire.ValueCodec.Kind != "object" || !bytes.Equal(wire.Value, want) {
		t.Fatal("nonnullable labelled object was coerced", wire.ValueCodec, string(wire.Value))
	}
	for _, raw := range []string{`{"kind":"undefined"}`, `{"kind":"null"}`, `{"kind":"object","object":{"fields":{"value":{"kind":"string","scalar":"b"},"label":{"kind":"string","scalar":"Computed label"}}}}`} {
		v := selectFieldComputed(t, raw)
		canonical, err := v.MarshalJSON()
		if err != nil {
			t.Fatal(err)
		}
		wire, stored, _ = typedSelectField(t, option.Some(struct {
			City value.Value `json:"city"`
		}{v}), true, false)
		if wire.ValueCodec.Kind != "value" || !bytes.Equal(wire.Value, canonical) || string(stored) != `{"city":`+string(canonical)+`}` {
			t.Fatal("computed Form storage was decoded as ordinary object/null", wire.ValueCodec, string(wire.Value), string(stored))
		}
	}
}

func TestSelectFormNullAndMissingSourcesDoNotChangeTheStore(t *testing.T) {
	for _, present := range []bool{false, true} {
		initial := option.Value[struct {
			City *selectFieldLabelled `json:"city"`
		}]{}
		want := `{}`
		if present {
			initial = option.Some(struct {
				City *selectFieldLabelled `json:"city"`
			}{nil})
			want = `{"city":null}`
		}
		wire, stored, body := typedSelectField(t, initial, true, false)
		wantRaw := ""
		if present {
			wantRaw = "null"
		}
		if string(wire.Value) != wantRaw || string(stored) != want || wire.ValueCodec.Nullable == nil || !*wire.ValueCodec.Nullable || strings.Contains(body, ">Null choice<input") != present {
			t.Fatal("nullable object display erased the actual source existence", string(wire.Value), string(stored), want)
		}
	}
	for _, present := range []bool{false, true} {
		initial := option.Value[struct {
			City *value.Value `json:"city"`
		}]{}
		want := `{}`
		if present {
			initial = option.Some(struct {
				City *value.Value `json:"city"`
			}{nil})
			want = `{"city":null}`
		}
		wire, stored, body := typedSelectField(t, initial, true, false)
		wantRaw := ""
		if present {
			wantRaw = "null"
		}
		if wire.ValueCodec.Kind != "value" || wire.ValueCodec.Nullable == nil || !*wire.ValueCodec.Nullable || string(wire.Value) != wantRaw || string(stored) != want || strings.Contains(body, ">Null choice<input") != present {
			t.Fatal("nullable computed pointer lost its literal outer null/source presence", wire.ValueCodec, string(wire.Value), string(stored))
		}
	}
	for _, initial := range []option.Value[struct {
		City []string `json:"city"`
	}]{option.Value[struct {
		City []string `json:"city"`
	}]{}, option.Some(struct {
		City []string `json:"city"`
	}{nil}), option.Some(struct {
		City []string `json:"city"`
	}{[]string{}})} {
		wire, stored, _ := typedSelectField(t, initial, false, true)
		if wire.ValueCodec.Kind != "array" || wire.ValueCodec.Items.Kind != "string" {
			t.Fatal(wire.ValueCodec)
		}
		if model, ok := initial.Get(); ok {
			want, _ := json.Marshal(model)
			if !bytes.Equal(stored, want) {
				t.Fatal("typed array source was changed", string(stored), string(want))
			}
		} else if string(stored) != `{}` {
			t.Fatal(string(stored))
		}
	}
	for _, initial := range []option.Value[struct {
		City value.Value `json:"city"`
	}]{option.Value[struct {
		City value.Value `json:"city"`
	}]{}, option.Some(struct {
		City value.Value `json:"city"`
	}{value.Value{}})} {
		wire, stored, _ := typedSelectField(t, initial, true, false)
		wantRaw := ""
		if initial.IsSet() {
			wantRaw = `{"kind":"undefined"}`
		}
		if string(wire.Value) != wantRaw {
			t.Fatal("missing computed view did not use Go's undefined zero", string(wire.Value))
		}
		if !initial.IsSet() && string(stored) != `{}` {
			t.Fatal("missing computed value was written to storage", string(stored))
		}
	}
	values := []value.Value{selectFieldComputed(t, `{"kind":"string","scalar":"a"}`), selectFieldComputed(t, `{"kind":"undefined"}`)}
	wire, stored, _ := typedSelectField(t, option.Some(struct {
		City []value.Value `json:"city"`
	}{values}), false, true)
	want, _ := json.Marshal(values)
	if wire.ValueCodec.Items.Kind != "value" || !bytes.Equal(wire.Value, want) || !bytes.Contains(stored, want) {
		t.Fatal("array item computed codecs were lost", wire.ValueCodec, string(wire.Value), string(stored))
	}
	labelledValues := []selectFieldLabelled{{Value: selectFieldComputed(t, `{"kind":"string","scalar":"a"}`)}, {Value: selectFieldComputed(t, `{"kind":"string","scalar":"b"}`), Label: selectFieldComputed(t, `{"kind":"null"}`)}}
	wire, stored, _ = typedSelectField(t, option.Some(struct {
		City []selectFieldLabelled `json:"city"`
	}{labelledValues}), true, true)
	want, _ = json.Marshal(labelledValues)
	if wire.ValueCodec.Items.Kind != "object" || wire.ValueCodec.Items.Properties["value"].Kind != "value" || !bytes.Equal(wire.Value, want) || !bytes.Contains(stored, want) {
		t.Fatal("typed labelled array item shape/envelopes were lost", wire.ValueCodec, string(wire.Value), string(stored))
	}
}

func TestFormTypedSourceRetainsPrimitiveDisplayAndRejectsWrongShapes(t *testing.T) {
	type fields struct {
		Name    *string  `json:"name"`
		Flag    *bool    `json:"flag"`
		Choices []string `json:"choices"`
	}
	ref := form.NewRef("primitive-source", option.Some(fields{}))
	var stored json.RawMessage
	page, err := prepare(t, antgo.Group(form.New(form.Props[fields]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{ID: "primitive-name"})), form.Item(form.ItemProps{Name: form.Path("flag")}, checkbox.New(checkbox.Props{ID: "primitive-flag"})), form.Item(form.ItemProps{Name: form.Path("choices")}, checkbox.Group(checkbox.GroupProps[string]{ID: "primitive-choices"}))), templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		m, e := scope.Model("form-primitive-source")
		stored = m.Initial
		return e
	})))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if string(stored) != `{"name":null,"flag":null,"choices":null}` || !strings.Contains(body.String(), `value=""`) {
		t.Fatal("primitive zero display rewrote null storage", string(stored), body.String())
	}
	for _, node := range []templ.Component{
		form.New(form.Props[struct {
			City *selectFieldLabelled `json:"city"`
		}]{}, form.Item(form.ItemProps{Name: form.Path("city")}, selectbox.New(selectbox.Props[*struct {
			Value string `json:"value"`
			Label string `json:"label"`
		}]{LabelInValue: true}))),
		form.New(form.Props[struct {
			City []selectFieldLabelled `json:"city"`
		}]{}, form.Item(form.ItemProps{Name: form.Path("city")}, selectbox.New(selectbox.Props[[]string]{Mode: selectbox.Multiple}))),
		form.New(form.Props[struct {
			City value.Value `json:"city"`
		}]{}, form.Item(form.ItemProps{Name: form.Path("city")}, selectbox.New(selectbox.Props[*string]{}))),
		form.New(form.Props[struct {
			City *selectFieldLabelled `json:"city"`
		}]{}, form.Item(form.ItemProps{Name: form.Path("city")}, input.New(input.Props{}))),
		form.New(form.Props[struct {
			City *selectFieldLabelled `json:"city"`
		}]{}, form.Item(form.ItemProps{Name: form.Path("city")}, selectbox.New(selectbox.Props[*selectFieldLabelled]{LabelInValue: true}), selectbox.New(selectbox.Props[*selectFieldLabelled]{LabelInValue: true}))),
	} {
		if _, err = prepare(t, node); err == nil {
			t.Fatal("wrong codec or duplicate control was accepted", reflect.TypeOf(node))
		}
	}
}

func TestSelectFormMissingNonnullableObjectStaysUndefinedInSSR(t *testing.T) {
	wire, stored, body := typedSelectField(t, option.Value[struct {
		City selectFieldLabelled `json:"city"`
	}]{}, true, false)
	if len(wire.Value) != 0 || string(stored) != `{}` || strings.Contains(body, ">Null choice<input") || wire.ValueCodec.Kind != "object" {
		t.Fatal("Go zero view invented a present selected object", string(wire.Value), string(stored), body)
	}
}

func TestSelectFormUsesSourceCodecForValueAndGoCodecForTypedChange(t *testing.T) {
	type fields struct {
		City *value.Value `json:"city"`
	}
	ref := form.NewRef("typed-change", option.Some(fields{}))
	endpoint, err := event.NewEndpoint[selectbox.Change[value.Value]]("/typed-change", func(context.Context, selectbox.Change[value.Value]) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		t.Fatal(err)
	}
	page, err := prepare(t, form.New(form.Props[fields]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("city")}, selectbox.New(selectbox.Props[value.Value]{ID: "typed-change-select", LabelInValue: true, OnChange: endpoint.Binding(), Options: []selectbox.Option{{Value: nil, Label: content.Text("Null choice")}}}))))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-component="selectbox"[^>]*data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal(body.String())
	}
	wire, err := protocol.Decode[protocol.SelectBoxConfig]("SelectBoxConfig", []byte(html.UnescapeString(match[1])))
	if err != nil {
		t.Fatal(err)
	}
	if wire.ValueCodec.Kind != "value" || wire.ValueCodec.Nullable == nil || !*wire.ValueCodec.Nullable || wire.ChangeCodec.Kind != "value" || wire.ChangeCodec.Nullable != nil && *wire.ChangeCodec.Nullable || string(wire.Value) != "null" || wire.OnChange == nil || !strings.Contains(body.String(), ">Null choice<input") {
		t.Fatal("source null and callback computed null were conflated", wire.ValueCodec, wire.ChangeCodec, string(wire.Value), body.String())
	}
	if err = codec.Validate(wire.ValueCodec, json.RawMessage(`null`)); err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(wire.ChangeCodec, json.RawMessage(`null`)); err == nil {
		t.Fatal("Go value.Value callback accepted outer literal null")
	}
	callbackCodec, err := codec.For[selectbox.Change[value.Value]]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(callbackCodec, json.RawMessage(`{"value":{"kind":"null"},"option":{"kind":"undefined"}}`)); err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(callbackCodec, json.RawMessage(`{"value":null,"option":{"kind":"undefined"}}`)); err == nil {
		t.Fatal("incorrect nullable callback payload was accepted")
	}
}
