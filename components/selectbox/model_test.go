package selectbox

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"reflect"
	"regexp"
	"testing"

	"github.com/a-h/templ"
)

func computedModelValue(t *testing.T, raw string) value.Value {
	t.Helper()
	var result value.Value
	if err := json.Unmarshal([]byte(raw), &result); err != nil {
		t.Fatal(err)
	}
	return result
}

func modelSelection[T any](t *testing.T, model T, labelled, multiple bool) ([]selectedLabel, protocol.Codec, json.RawMessage) {
	t.Helper()
	fields, _ := (FieldNames{}).resolved()
	data, err := prepareOptions("model", cloneOptions([]Option{{Value: "a", Label: content.Text("Alpha")}, {Value: 1, Label: content.Text("Number one")}}), fields)
	if err != nil {
		t.Fatal(err)
	}
	options, _ := json.Marshal(data.Records)
	c, raw, err := codec.Encode(model)
	if err != nil {
		t.Fatal(err)
	}
	labels, err := prepareSelection(t.Context(), options, data.Metadata, fields, raw, labelled, "", multiple, "", resolvedSearch{filter: true}, nil, nil, false, c)
	if err != nil {
		t.Fatal(err)
	}
	return labels, c, raw
}

func TestModelSSRUsesTheStoredValueCodecBeforeLabelResolution(t *testing.T) {
	type labelled struct {
		Value string      `json:"value"`
		Label value.Value `json:"label"`
	}
	for _, tc := range []struct {
		name, label, text string
	}{
		{"undefined inherits option label", `{"kind":"undefined"}`, "Alpha"},
		{"explicit null stays nullish", `{"kind":"null"}`, "a"},
		{"false stays invisible", `{"kind":"boolean","scalar":false}`, ""},
		{"numeric zero survives", `{"kind":"number","number":"0"}`, "0"},
		{"scalar label survives", `{"kind":"string","scalar":"Custom"}`, "Custom"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			model := labelled{Value: "a", Label: computedModelValue(t, tc.label)}
			got, c, raw := modelSelection(t, model, true, false)
			if len(got) != 1 || got[0].Text != tc.text || c.Properties["label"].Kind != "value" {
				t.Fatal(got, c)
			}
			var stored map[string]json.RawMessage
			if err := json.Unmarshal(raw, &stored); err != nil || !bytes.Equal(stored["label"], []byte(tc.label)) {
				t.Fatal("stored computed-value envelope changed", string(raw), err)
			}
		})
	}
	type arrayLabelled struct {
		Value string        `json:"value"`
		Label []value.Value `json:"label"`
	}
	model := arrayLabelled{Value: "a", Label: []value.Value{
		computedModelValue(t, `{"kind":"string","scalar":"A"}`),
		computedModelValue(t, `{"kind":"array","array":{"length":2,"items":{"0":{"kind":"string","scalar":"B"},"1":{"kind":"boolean","scalar":false}}}}`),
	}}
	got, c, _ := modelSelection(t, model, true, false)
	if len(got) != 1 || got[0].Text != "AB" || got[0].Truncatable || c.Properties["label"].Items.Kind != "value" {
		t.Fatal("computed values inside ordinary label arrays were not decoded", got, c)
	}
	root := computedModelValue(t, `{"kind":"object","object":{"fields":{"value":{"kind":"string","scalar":"a"},"label":{"kind":"string","scalar":"Root label"}}}}`)
	got, c, raw := modelSelection(t, root, true, false)
	if c.Kind != "value" || len(got) != 1 || got[0].Text != "Root label" || !bytes.Contains(raw, []byte(`"kind":"object"`)) {
		t.Fatal("root value.Value storage was mistaken for a labelled object", got, c, string(raw))
	}
	multiple := []value.Value{computedModelValue(t, `{"kind":"string","scalar":"a"}`), computedModelValue(t, `{"kind":"number","number":"1"}`)}
	got, c, _ = modelSelection(t, multiple, false, true)
	if len(got) != 2 || got[0].Text != "Alpha" || got[1].Text != "Number one" || c.Items.Kind != "value" {
		t.Fatal("multiple computed values were validated before logical decoding", got, c)
	}
	rootArray := computedModelValue(t, `{"kind":"array","array":{"length":2,"items":{"0":{"kind":"string","scalar":"a"},"1":{"kind":"number","number":"1"}}}}`)
	got, c, _ = modelSelection(t, rootArray, false, true)
	if c.Kind != "value" || len(got) != 2 || got[1].Text != "Number one" {
		t.Fatal("root computed array was rejected by stored JSON object shape", got, c)
	}
}

func TestModelSSRPreservesTypedNullableAndComputedEmptySources(t *testing.T) {
	for _, kind := range []string{"null", "undefined"} {
		got, c, raw := modelSelection(t, computedModelValue(t, `{"kind":"`+kind+`"}`), true, false)
		if len(got) != 0 || c.Kind != "value" || string(raw) != `{"kind":"`+kind+`"}` {
			t.Fatal("computed empty source lost its stored tag", got, c, string(raw))
		}
	}
	got, c, raw := modelSelection(t, (*string)(nil), false, false)
	if len(got) != 0 || c.Kind != "string" || c.Nullable == nil || !*c.Nullable || string(raw) != "null" {
		t.Fatal("nullable scalar storage changed", got, c, string(raw))
	}
	got, c, raw = modelSelection(t, (*value.Value)(nil), true, false)
	if len(got) != 0 || c.Kind != "value" || c.Nullable == nil || !*c.Nullable || string(raw) != "null" {
		t.Fatal("nullable computed pointer must keep the outer literal null", got, c, string(raw))
	}
	got, c, raw = modelSelection(t, ([]value.Value)(nil), true, true)
	if len(got) != 0 || c.Kind != "array" || c.Nullable == nil || !*c.Nullable || string(raw) != "null" {
		t.Fatal("nullable multiple array storage changed", got, c, string(raw))
	}
}

func TestModelSSRPreservesPresentUndefinedSelectionEntries(t *testing.T) {
	type labelled struct {
		Value value.Value `json:"value"`
		Label value.Value `json:"label"`
	}
	got, c, raw := modelSelection(t, labelled{}, true, false)
	if len(got) != 1 || len(got[0].Value) != 0 || got[0].Text != "" || got[0].HasValue || got[0].TitleSet || got[0].Truncatable || c.Properties["value"].Kind != "value" || c.Properties["label"].Kind != "value" {
		t.Fatal("an own undefined value was removed from the native display values", got, c)
	}
	if string(raw) != `{"value":{"kind":"undefined"},"label":{"kind":"undefined"}}` {
		t.Fatal("own undefined labelled fields lost their stored envelopes", string(raw))
	}
	got, c, raw = modelSelection(t, []value.Value{{}, computedModelValue(t, `{"kind":"string","scalar":"a"}`), {}}, false, true)
	if len(got) != 3 || len(got[0].Value) != 0 || got[0].Text != "" || got[0].HasValue || string(got[1].Value) != `"a"` || got[1].Text != "Alpha" || !got[1].HasValue || len(got[2].Value) != 0 || got[2].Text != "" || got[2].HasValue || c.Items.Kind != "value" {
		t.Fatal("undefined array entries were rejected or dropped", got, c, string(raw))
	}
	if string(raw) != `[{"kind":"undefined"},{"kind":"string","scalar":"a"},{"kind":"undefined"}]` {
		t.Fatal("undefined multiple entries lost their stored envelopes", string(raw))
	}
}

func modelWire(t *testing.T, node templ.Component) (protocol.SelectBoxConfig, string) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Nonce: "select-model"}, node)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Select descriptor", body.String())
	}
	wire, err := protocol.Decode[protocol.SelectBoxConfig]("SelectBoxConfig", []byte(html.UnescapeString(match[1])))
	if err != nil {
		t.Fatal(err)
	}
	return wire, body.String()
}

func TestWireValueCodecRetainsStoredComputedEnvelopesForEveryValueSource(t *testing.T) {
	model := computedModelValue(t, `{"kind":"object","object":{"fields":{"value":{"kind":"string","scalar":"a"},"label":{"kind":"string","scalar":"Wire label"}}}}`)
	for _, source := range []string{"default", "controlled", "binding"} {
		t.Run(source, func(t *testing.T) {
			p := Props[value.Value]{ID: "codec-value", LabelInValue: true, Options: []Option{{Value: "a", Label: content.Text("Alpha")}}}
			switch source {
			case "default":
				p.DefaultValue = option.Some(model)
			case "controlled":
				p.Value = option.Some(model)
			case "binding":
				p.Bind = state.Bind(state.New("codec-value-model", model))
			}
			wire, body := modelWire(t, New(p))
			_, want, err := codec.Encode(model)
			if err != nil || wire.ValueCodec.Kind != "value" || !bytes.Equal(wire.Value, want) || !bytes.Contains([]byte(body), []byte("Wire label<input")) {
				t.Fatal("stored envelope or SSR logical label changed", wire, body, err)
			}
		})
	}
}

func TestExplicitNullUsesTheDeclaredStoredCodec(t *testing.T) {
	for _, source := range []string{"default", "controlled"} {
		t.Run(source, func(t *testing.T) {
			p := Props[value.Value]{ID: "computed-null", LabelInValue: true}
			if source == "default" {
				p.DefaultValue = option.Null[value.Value]()
			} else {
				p.Value = option.Null[value.Value]()
			}
			wire, _ := modelWire(t, New(p))
			if wire.ValueCodec.Kind != "value" || string(wire.Value) != `{"kind":"null"}` {
				t.Fatal("explicit computed null was emitted outside its codec envelope", wire)
			}
		})
	}
	wire, _ := modelWire(t, New(Props[*value.Value]{ID: "pointer-null", Value: option.Null[*value.Value](), LabelInValue: true}))
	if wire.ValueCodec.Nullable == nil || !*wire.ValueCodec.Nullable || string(wire.Value) != "null" {
		t.Fatal("nullable pointer null was moved into the inner computed payload", wire)
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = app.Prepare(t.Context(), antgo.PageProps{}, New(Props[string]{Value: option.Null[string]()})); err == nil {
		t.Fatal("explicit null accepted by a nonnullable Go scalar codec")
	}
}

type modelEventScopeAction struct{ called *int }

func (a modelEventScopeAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if id, err := config.ScopeID(ctx); err != nil || id != config.RootScope {
		return nil, fmt.Errorf("Select event resolved outside its real render scope: %s / %v", id, err)
	}
	*a.called++
	return NewRef("model-events").Blur().JSON(ctx)
}

func TestSelectNamedEventsAndRootDOMListenersAreScopedSnapshots(t *testing.T) {
	calls := 0
	action := modelEventScopeAction{called: &calls}
	listeners := event.DOMEvents{{Type: event.KeyDown, Binding: event.Do[event.DOMEvent](action), Capture: true, PreventDefault: true}}
	p := Props[*string]{ID: "model-events", Events: listeners,
		OnFocus: event.Do[Focus](action), OnBlur: event.Do[Blur](action), OnInputKeyDown: event.Do[InputKeyDown](action), OnActive: event.Do[Active](action), OnPopupScroll: event.Do[PopupScroll](action)}
	node := New(p)
	listeners[0].Type = event.KeyUp
	listeners[0].Capture = false
	listeners[0].PreventDefault = false
	if calls != 0 {
		t.Fatal("event action ran before a render scope existed")
	}
	wire, _ := modelWire(t, node)
	if calls != 6 || wire.OnFocus == nil || wire.OnBlur == nil || wire.OnInputKeyDown == nil || wire.OnActive == nil || wire.OnPopupScroll == nil || len(wire.Events) != 1 || wire.Events[0].Type != "keydown" || !wire.Events[0].Capture || !wire.Events[0].PreventDefault {
		t.Fatal("named or root event binding was lost or changed", wire, calls)
	}
	copy := cloneSelectSemanticProps(p)
	copy.Events[0].Type = event.KeyUp
	if p.Events[0].Type != event.KeyUp { // The caller slice was already mutated above.
		t.Fatal("test setup changed")
	}
	copy.Events[0].Type = event.Focus
	if reflect.DeepEqual(copy.Events, p.Events) {
		t.Fatal("semantic callback could mutate the caller listener slice")
	}
}
