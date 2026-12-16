package selectbox

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestPrivateComboboxRendersFreeValueAndNativeDefaults(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	ctx = selectfamily.With(ctx, selectfamily.Frame{AutoComplete: true, Backfill: true})
	var body bytes.Buffer
	err = New(Props[string]{ID: "combo", Value: option.Some("free text"), SuffixIcon: content.Null(), AllowClear: false, Options: []Option{{Value: "a", Label: content.Text("A")}}}).Render(ctx, &body)
	if err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing combobox configuration")
	}
	var wire protocol.SelectBoxConfig
	if err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire); err != nil {
		t.Fatal(err)
	}
	if wire.Mode != "combobox" || !wire.SearchEnabled || wire.FilterOption || wire.DefaultActiveFirstOption || wire.Backfill == nil || !*wire.Backfill {
		t.Fatal("combobox defaults were replaced by ordinary Select defaults")
	}
	if !strings.Contains(body.String(), `value="free text"`) || !strings.Contains(body.String(), "ant-select-auto-complete") || wire.Presentation["empty"].Kind != "null" {
		t.Fatal("free text or the combobox empty presentation was lost")
	}
	if strings.Contains(body.String(), "ant-select-customize-input") {
		t.Fatal("the default input must not acquire custom-input presentation")
	}
}

func TestPrivateCustomInputKeepsTheFormValueOwnerOnItsRealSelectRoot(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	bound := state.Bind(state.New("form-value", "initial"))
	field := &control.Field{ID: "field", Form: "form", Item: "item", Source: func(ctx context.Context, expected protocol.Codec) (json.RawMessage, json.RawMessage, error) {
		calls++
		if expected.Kind != "string" {
			t.Fatal("custom child claimed the outer field")
		}
		wire, initial, err := bound.Source(ctx)
		if err != nil {
			return nil, nil, err
		}
		raw, err := json.Marshal(initial)
		return wire, raw, err
	}}
	ctx = control.WithField(ctx, field)
	ctx = selectfamily.With(ctx, selectfamily.Frame{AutoComplete: true, CustomInput: input.TextArea(input.TextAreaProps{ID: "explicit-child"})})
	var body bytes.Buffer
	if err = New(Props[string]{ID: "combo", SuffixIcon: content.Null()}).Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || field.ID != "combo-root" || !strings.Contains(body.String(), `data-antgo-field-control="combo-root"`) || !strings.Contains(body.String(), `id="explicit-child"`) {
		t.Fatal("Form lost its actual value owner or the explicit child identity")
	}
}

func TestCustomInputRejectsStateDependentInputSemantics(t *testing.T) {
	states := []protocol.SemanticState{
		{ClassNames: map[string]string{"root": "enabled"}, Styles: []protocol.SemanticStyle{{Part: "input", Properties: map[string]string{"color": "red"}}}},
		{ClassNames: map[string]string{"root": "disabled"}, Styles: []protocol.SemanticStyle{{Part: "input", Properties: map[string]string{"color": "red"}}}},
	}
	if err := validateCustomInputSemantics(states); err != nil {
		t.Fatal("state-dependent outer semantics must remain available", err)
	}
	states[1].Styles[0].Properties = map[string]string{}
	if err := validateCustomInputSemantics(states); err == nil {
		t.Fatal("removing a baked input style must require an explicit Region")
	}
}

func TestPrivateComboboxUsesOneActualCustomInput(t *testing.T) {
	for _, tc := range []struct {
		name, expectedRoot string
		child              templ.Component
		owned              bool
	}{
		{"bare", "child", input.New(input.Props{ID: "child", DefaultValue: option.Some("ignored")}), false},
		{"affix", "combo-root-custom-input-root", input.New(input.Props{ID: "child", AllowClear: true}), false},
		{"textarea", "child", input.TextArea(input.TextAreaProps{ID: "child"}), false},
		{"owned", "child", input.New(input.Props{ID: "child", Bind: state.Bind(state.New("child-value", "owned"))}), true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			ctx := render.WithScope(t.Context(), render.NewScope())
			ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
			if err != nil {
				t.Fatal(err)
			}
			ctx = selectfamily.With(ctx, selectfamily.Frame{AutoComplete: true, CustomInput: tc.child})
			var body bytes.Buffer
			if err = New(Props[string]{ID: "combo", Value: option.Some("parent"), SuffixIcon: content.Null()}).Render(ctx, &body); err != nil {
				t.Fatal(err)
			}
			match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
			var wire protocol.SelectBoxConfig
			if len(match) != 2 {
				t.Fatal("missing config")
			}
			if err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire); err != nil {
				t.Fatal(err)
			}
			if wire.CustomInput == nil || wire.CustomInput.Id != "child" || wire.CustomInput.Root != tc.expectedRoot || wire.CustomInput.ValueOwned != tc.owned {
				t.Fatalf("custom identity lost: %#v", wire.CustomInput)
			}
			if !strings.Contains(body.String(), "ant-select-customize-input") {
				t.Fatal("the actual custom input must retain its native root class")
			}
			if strings.Count(body.String(), `role="combobox"`) != 1 || strings.Count(body.String(), `data-antgo-component="input"`) != 1 || !strings.Contains(body.String(), `data-antgo-combobox-owner="combo-root"`) || strings.Contains(body.String(), `data-antgo-part="select-placeholder"`) {
				t.Fatal("custom input was duplicated or replaced by a Select input/placeholder")
			}
		})
	}
}

func TestPublicSelectRejectsComboboxMode(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = New(Props[string]{Mode: Mode("combobox")}).Render(ctx, &body); err == nil || !strings.Contains(err.Error(), "invalid mode") {
		t.Fatalf("public combobox mode must remain rejected: %v", err)
	}
}

func TestPrivateCustomInputPreparesOnlyTheActualOptionLabelRole(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	ctx = selectfamily.With(ctx, selectfamily.Frame{AutoComplete: true, CustomInput: input.New(input.Props{})})
	calls := 0
	label := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
	var body bytes.Buffer
	if err = New(Props[string]{ID: "combo", Value: option.Some("a"), PrepareContent: true, Virtual: option.Some(false), Options: []Option{{Value: "a", Label: label}}, SuffixIcon: content.Null()}).Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || strings.Contains(body.String(), `data-antgo-select-source-role="selection"`) {
		t.Fatal("custom input rendered a selection label it never displays")
	}
}
