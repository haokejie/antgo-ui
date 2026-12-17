package autocomplete_test

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/autocomplete"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func renderAutoComplete(t *testing.T, child templ.Component, settings config.Props) (map[string]any, string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Nonce: "autocomplete-go", Config: settings}, child)
	if err != nil {
		return nil, "", err
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return nil, "", err
	}
	match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Select controller", body.String())
	}
	var wire map[string]any
	if err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire); err != nil {
		t.Fatal(err)
	}
	return wire, body.String(), nil
}

func TestComboboxDefaultsAndExplicitClearIsolateSelectProvider(t *testing.T) {
	for _, tc := range []struct {
		name  string
		clear any
		want  bool
	}{
		{"omitted", nil, false}, {"nil-object", (*autocomplete.ClearOptions)(nil), false},
		{"false", false, false}, {"true", true, true}, {"object", autocomplete.ClearOptions{}, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			wire, body, err := renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{Ref: autocomplete.NewRef("free-text"), DefaultValue: option.Some("outside-options"), AllowClear: tc.clear, Options: []autocomplete.Option{{Value: "one", Label: content.Text("One")}}}), config.Props{Select: &config.SelectConfig{AllowClear: true, SuffixIcon: content.Text("Provider arrow")}})
			if err != nil {
				t.Fatal(err)
			}
			for name, want := range map[string]any{"mode": "combobox", "searchEnabled": true, "filterOption": false, "defaultActiveFirstOption": false, "allowClear": tc.want, "showArrow": false} {
				if wire[name] != want {
					t.Fatalf("%s=%v, want %v", name, wire[name], want)
				}
			}
			if !strings.Contains(body, "ant-select-auto-complete") || !strings.Contains(body, `value="outside-options"`) || strings.Contains(body, `data-antgo-part="select-suffix"`) {
				t.Fatal("missing free value or incorrect wrapper defaults", body)
			}
		})
	}
}

func TestRestrictedSearchAndSemanticResolverReceiveAutoCompleteProps(t *testing.T) {
	seen := false
	p := autocomplete.Props[string]{Ref: autocomplete.NewRef("semantics"), Backfill: true, ShowSearch: &autocomplete.SearchConfig{FilterOption: true}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		current := info.Props.(autocomplete.Props[string])
		seen = current.Backfill && current.Ref.ID() == "semantics"
		return semantic.Slots{ClassNames: semantic.ClassNames{"input": "autocomplete-resolved-input"}}
	}}
	wire, body, err := renderAutoComplete(t, autocomplete.New(p), config.Props{})
	if err != nil || !seen || wire["filterOption"] != true || !strings.Contains(body, "autocomplete-resolved-input") {
		t.Fatal(seen, wire, err)
	}
	for _, bad := range []autocomplete.Props[string]{
		{ShowSearch: config.SelectSearchConfig{}},
		{ClassNames: semantic.ClassNames{"suffix": "unsupported"}},
		{ResolveSemantic: func(semantic.Info) semantic.Slots {
			return semantic.Slots{Styles: semantic.Styles{"itemRemove": {"color": "red"}}}
		}},
	} {
		if _, _, err := renderAutoComplete(t, autocomplete.New(bad), config.Props{}); err == nil {
			t.Fatal("accepted an unsupported AutoComplete declaration")
		}
	}
}

func TestCustomInputUsesOneNativeControlAndPreservesItsID(t *testing.T) {
	for _, child := range []templ.Component{
		input.New(input.Props{ID: "own-input", Placeholder: "Child placeholder", Prefix: content.Text("P")}),
		input.TextArea(input.TextAreaProps{ID: "own-input", Placeholder: "Child placeholder"}),
	} {
		_, body, err := renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{Ref: autocomplete.NewRef("custom"), Placeholder: "Parent placeholder"}, child), config.Props{})
		if err != nil {
			t.Fatal(err)
		}
		if strings.Count(body, `id="own-input"`) != 1 || !strings.Contains(body, "ant-select-customize") || !strings.Contains(body, `placeholder="Child placeholder"`) || strings.Count(body, "<input")+strings.Count(body, "<textarea") != 1 {
			t.Fatal("custom input ownership or native identity differs", body)
		}
	}
	for _, children := range [][]templ.Component{{nil}, {input.New(input.Props{}), input.New(input.Props{})}, {templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := io.WriteString(w, "opaque"); return err })}} {
		if _, _, err := renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{}, children...), config.Props{}); err == nil {
			t.Fatal("accepted an unidentifiable custom input")
		}
	}
}

func TestRefCommandsTargetRootAndNamedFormOwnsCustomInput(t *testing.T) {
	ref := autocomplete.NewRef("actual")
	for _, action := range []event.Action{ref.Focus(autocomplete.FocusOptions{PreventScroll: true}), ref.Blur(), ref.ScrollTo(autocomplete.ScrollConfig{})} {
		raw, err := action.JSON(t.Context())
		if err != nil || !bytes.Contains(raw, []byte(`"target":"actual-root"`)) {
			t.Fatal(string(raw), err)
		}
	}
	type values struct {
		Query string `json:"query"`
	}
	field := autocomplete.New(autocomplete.Props[string]{Ref: ref}, input.New(input.Props{ID: "child-field"}))
	_, body, err := renderAutoComplete(t, form.New(form.Props[values]{Ref: form.NewRef("owner", option.Some(values{Query: "free"}))}, form.Item(form.ItemProps{Name: form.Path("query")}, field)), config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `value="free"`) || strings.Count(body, "data-antgo-field-control=") != 1 || strings.Count(body, `id="child-field"`) != 1 {
		t.Fatal("Form or custom input acquired a second field owner", body)
	}
}

func TestAutoCompletePopupWrapsOneOriginalListOrReplacesIt(t *testing.T) {
	for _, kind := range []string{"wrap", "replace", "duplicate"} {
		calls := 0
		props := autocomplete.Props[string]{ID: "suggest", PopupContainer: "local", PopupRender: func(_ context.Context, info autocomplete.PopupRenderInfo) (templ.Component, error) {
			calls++
			if info.Owner != "suggest-root" {
				t.Error("incorrect popup owner", info.Owner)
			}
			switch kind {
			case "wrap":
				return templ.Join(info.Origin, antgo.Text("footer")), nil
			case "replace":
				return antgo.Text("custom"), nil
			default:
				return templ.Join(info.Origin, info.Origin), nil
			}
		}}
		wire, body, err := renderAutoComplete(t, autocomplete.New(props), config.Props{PopupContainer: "global"})
		if calls != 1 {
			t.Fatal("unexpected popup render count", calls)
		}
		if kind == "duplicate" {
			if err == nil || !strings.Contains(err.Error(), "only render once") {
				t.Error("duplicate popup", err)
			}
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		if wire["popupTemplate"] != kind || wire["popupContainer"] != "local" || strings.Contains(body, `data-antgo-select-render-origin="suggest-root"`) != (kind == "wrap") {
			t.Error("missing popup declaration", kind)
		}
	}
}

func TestAutoCompleteClearProviderIndependentlyMergesLocalFields(t *testing.T) {
	settings := config.Props{Select: &config.SelectConfig{AllowClear: false}, AutoComplete: &config.AutoCompleteConfig{AllowClear: config.SelectClearOptions{ClearIcon: content.Text("CLR"), Label: option.Some("Reset entry"), TabIndex: option.Some(-1)}}}
	for _, tc := range []struct {
		local   any
		enabled bool
		label   string
	}{
		{nil, true, "Reset entry"}, {(*autocomplete.ClearOptions)(nil), true, "Reset entry"}, {false, false, ""},
		{autocomplete.ClearOptions{Disabled: option.Some(true)}, false, ""},
		{autocomplete.ClearOptions{Label: option.Some("Local reset")}, true, "Local reset"},
	} {
		wire, body, err := renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{ID: "ac-provider", DefaultValue: option.Some("Alpha"), AllowClear: tc.local}), settings)
		if err != nil {
			t.Fatal(err)
		}
		if wire["allowClear"] != tc.enabled || strings.Contains(body, `data-antgo-part="select-clear"`) != tc.enabled {
			t.Fatalf("wrong allowClear state for %v", tc.local)
		}
		if tc.enabled && (wire["clearTabIndex"] != float64(-1) || wire["clearLabel"] != tc.label || !strings.Contains(body, ">CLR</button>")) {
			t.Fatalf("clear fields did not merge for %v", tc.local)
		}
	}
}

func TestLocalOptionExpressionsAreExclusiveAndChecked(t *testing.T) {
	exprOptions := expr.Array(expr.Value())
	wire, _, err := renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{OptionsExpr: exprOptions}), config.Props{})
	if err != nil || wire["optionsExpr"] == nil || wire["optionsSource"] != nil {
		t.Fatalf("local options missing: %v", err)
	}
	for _, invalid := range []autocomplete.Props[string]{
		{OptionsExpr: exprOptions, Options: []autocomplete.Option{{Value: "static"}}},
		{OptionsExpr: expr.Previous()},
	} {
		if _, _, err = renderAutoComplete(t, autocomplete.New(invalid), config.Props{}); err == nil {
			t.Fatal("invalid options expression accepted")
		}
	}
}
