package config_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"math"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func selectWire(t *testing.T, root config.Props, body templ.Component) map[string]any {
	t.Helper()
	wire, _ := selectWireAndBody(t, root, body)
	return wire
}

func selectWireAndBody(t *testing.T, root config.Props, body templ.Component) (map[string]any, string) {
	t.Helper()
	out, err := variantBody(t, root, body)
	if err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-component="selectbox"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(out)
	if len(match) != 2 {
		t.Fatal("missing Select wire")
	}
	var wire map[string]any
	if err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire); err != nil {
		t.Fatal(err)
	}
	return wire, out
}

func TestSelectProviderClearObjectsRenderNativeIconAndLabel(t *testing.T) {
	for _, tc := range []struct {
		name, icon, label string
		clear             any
	}{
		{"empty object", "LEGACY", "Clear", config.SelectClearOptions{}},
		{"pointer object", "LEGACY", "Clear", &config.SelectClearOptions{}},
		{"icon with null label", "OBJECT", "Clear", config.SelectClearOptions{ClearIcon: content.Text("OBJECT"), Label: option.Null[string]()}},
		{"null icon with empty label", "close-circle", "", config.SelectClearOptions{ClearIcon: content.Null(), Label: option.Some("")}},
		{"custom label", "OBJECT", "全部清除", config.SelectClearOptions{ClearIcon: content.Text("OBJECT"), Label: option.Some("全部清除")}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			root := config.Props{Select: &config.SelectConfig{AllowClear: tc.clear, ClearIcon: content.Text("LEGACY")}}
			wire, body := selectWireAndBody(t, root, selectbox.New(selectbox.Props[string]{
				ID: "clear-object", Value: option.Some("a"), Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha")}},
			}))
			if wire["allowClear"] != true || wire["clearLabel"] != tc.label {
				t.Fatalf("object presence or label lost: %v", wire)
			}
			clear := wire["presentation"].(map[string]any)["clear"].(map[string]any)
			if tc.icon == "close-circle" {
				if clear["kind"] != "element" || clear["content"] != "clear-object-root-slot-clear" || !strings.Contains(body, `data-icon="close-circle"`) {
					t.Fatalf("expected the default close-circle SVG after a null icon override: %v", clear)
				}
			} else if clear["kind"] != "text" || clear["text"] != tc.icon {
				t.Fatalf("unexpected clear icon after merging local and Provider fields: %v", clear)
			}
			if strings.Count(body, `data-antgo-part="select-clear"`) != 1 || !strings.Contains(body, `aria-label="`+html.EscapeString(tc.label)+`"`) {
				t.Fatalf("selected SSR value did not render its clear button and label: %s", body)
			}
		})
	}
}

func TestSelectProviderClearTypedNilInheritanceAndExplicitFalse(t *testing.T) {
	var localNil *selectbox.ClearOptions
	var providerNil *config.SelectConfig
	var clearNil *config.SelectClearOptions
	for _, tc := range []struct {
		name     string
		local    any
		provider *config.Props
		want     bool
	}{
		{name: "local absent inherits object", want: true},
		{name: "local typed nil inherits object", local: localNil, want: true},
		{name: "local false stops clearing", local: false},
		{name: "nil Select object inherits", provider: &config.Props{Select: providerNil}, want: true},
		{name: "replacement object with typed nil clear resets defaults", provider: &config.Props{Select: &config.SelectConfig{AllowClear: clearNil}}},
		{name: "replacement false stops clearing", provider: &config.Props{Select: &config.SelectConfig{AllowClear: false}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			root := config.Props{Select: &config.SelectConfig{AllowClear: config.SelectClearOptions{ClearIcon: content.Text("OBJECT"), Label: option.Some("Provider label")}}}
			var element templ.Component = selectbox.New(selectbox.Props[string]{ID: "clear-presence", Value: option.Some("a"), Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha")}}, AllowClear: tc.local})
			if tc.provider != nil {
				element = config.Provider(*tc.provider, element)
			}
			wire, body := selectWireAndBody(t, root, element)
			if wire["allowClear"] != tc.want {
				t.Fatalf("clear presence=%v want %v", wire["allowClear"], tc.want)
			}
			buttons := strings.Count(body, `data-antgo-part="select-clear"`)
			if tc.want {
				clear := wire["presentation"].(map[string]any)["clear"].(map[string]any)
				if buttons != 1 || clear["text"] != "OBJECT" || wire["clearLabel"] != "Provider label" {
					t.Fatalf("typed nil did not inherit Provider object: %v, %s", wire, body)
				}
			} else if buttons != 0 {
				t.Fatalf("disabled clear still rendered a button: %s", body)
			}
		})
	}
}

func TestSelectProviderDefaultsAndLocalPresence(t *testing.T) {
	root := config.Props{Virtual: option.Some(false), PopupMatchSelectWidth: 0, Select: &config.SelectConfig{
		Variant: config.Filled, ShowSearch: option.Some(true), AllowClear: true,
		ClearIcon: content.Text("provider-clear"), SuffixIcon: content.Text("provider-down"), LoadingIcon: content.Text("provider-loading"),
	}}
	for _, tc := range []struct {
		name                     string
		local, empty             bool
		search, clear, virtual   bool
		variant, down, clearText string
	}{
		{name: "inherit", search: true, clear: true, variant: "filled", down: "provider-down", clearText: "provider-clear"},
		{name: "empty object", empty: true, variant: "outlined", down: "", clearText: ""},
		{name: "explicit values", local: true, search: false, clear: true, virtual: true, variant: "borderless", down: "provider-down", clearText: "provider-clear"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := selectbox.Props[*string]{ID: "provider"}
			if tc.local {
				p.ShowSearch = option.Some(false)
				p.AllowClear = selectbox.ClearOptions{}
				p.Virtual = option.Some(true)
				p.Variant = config.Borderless
				p.LoadingIcon = content.Null()
			}
			var body templ.Component = selectbox.New(p)
			if tc.empty {
				body = config.Provider(config.Props{Select: &config.SelectConfig{}}, body)
			}
			wire := selectWire(t, root, body)
			for key, want := range map[string]any{"searchEnabled": tc.search, "allowClear": tc.clear, "virtual": tc.virtual, "variant": tc.variant, "popupMatchSelectWidth": float64(0)} {
				if wire[key] != want {
					t.Fatalf("%s=%v want %v", key, wire[key], want)
				}
			}
			slots := wire["presentation"].(map[string]any)
			if got := slots["down"].(map[string]any)["text"]; tc.down != "" && got != tc.down {
				t.Fatalf("down=%v", got)
			}
			if tc.clearText != "" {
				if got := slots["clear"].(map[string]any)["text"]; got != tc.clearText {
					t.Fatalf("clear=%v", got)
				}
			}
			if tc.local && slots["loading"].(map[string]any)["kind"] != "null" {
				t.Fatal("null loading icon fell back")
			}
		})
	}
}

func TestSelectSemanticCallbackKeepsRawPropsAndResolvedFields(t *testing.T) {
	calls := 0
	root := config.Props{ComponentDisabled: option.Some(true), ComponentSize: config.Large, Select: &config.SelectConfig{ShowSearch: option.Some(true), AllowClear: true, SuffixIcon: content.Text("default")}}
	p := selectbox.Props[*string]{ID: "semantic", ResolveSemantic: func(info semantic.Info) semantic.Slots {
		calls++
		p := info.Props.(selectbox.Props[*string])
		if p.ShowSearch != nil || p.AllowClear != nil || p.SuffixIcon.IsSet() {
			t.Fatal("Provider defaults replaced raw callback props")
		}
		if !p.Disabled.Or(false) || p.Size != config.Large || p.Status != "" {
			t.Fatal("resolved callback fields missing")
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "state-" + string(p.Variant)}}
	}}
	wire := selectWire(t, root, selectbox.New(p))
	if calls != 4 || len(wire["semantics"].([]any)) != 4 {
		t.Fatalf("finite callbacks=%d", calls)
	}
}

func TestSelectProviderInvalidUnionsAreRejected(t *testing.T) {
	for _, root := range []config.Props{
		{Virtual: option.Null[bool]()},
		{PopupMatchSelectWidth: math.Inf(1)},
		{PopupMatchSelectWidth: map[string]int{"width": 1}},
		{Select: &config.SelectConfig{ShowSearch: option.Null[bool]()}},
		{Select: &config.SelectConfig{AllowClear: "true"}},
		{Select: &config.SelectConfig{Variant: "invalid"}},
		{Select: &config.SelectConfig{Config: semantic.Config{Styles: semantic.Styles{"unknown": {"color": "red"}}}}},
	} {
		if _, err := variantBody(t, root, selectbox.New(selectbox.Props[*string]{ID: "invalid"})); err == nil {
			t.Fatal("invalid Select defaults accepted")
		}
	}
}

func TestSelectCallbackDistinguishesDefaultSizeFromExplicitMiddle(t *testing.T) {
	for _, tc := range []struct {
		root config.Props
		want config.Size
	}{{config.Props{}, ""}, {config.Props{ComponentSize: config.Middle}, config.Middle}} {
		p := selectbox.Props[*string]{ID: "size", ResolveSemantic: func(info semantic.Info) semantic.Slots {
			if size := info.Props.(selectbox.Props[*string]).Size; size != tc.want {
				t.Fatalf("callback size=%q want %q", size, tc.want)
			}
			return semantic.Slots{}
		}}
		selectWire(t, tc.root, selectbox.New(p))
	}
}

func TestPopupOverflowInheritanceAndBuiltinPlacementPriority(t *testing.T) {
	root := config.Props{PopupOverflow: "scroll"}
	props := selectbox.Props[string]{ID: "area"}
	inherited := selectWire(t, root, config.Provider(config.Props{ID: "child"}, selectbox.New(props)))
	if inherited["popupOverflow"] != "scroll" {
		t.Fatal("missing scroll area")
	}
	viewport := selectWire(t, root, config.Provider(config.Props{ID: "child", PopupOverflow: "viewport"}, selectbox.New(props)))
	if viewport["popupOverflow"] != nil {
		t.Error("explicit viewport did not clear inherited scroll area")
	}
	props.Placement = "bottomLeft"
	props.BuiltinPlacements = map[string]selectbox.PopupAlign{"bottomLeft": {Points: []string{"tl", "bl"}, HTMLRegion: "visibleFirst"}}
	explicit := selectWire(t, root, selectbox.New(props))
	if explicit["popupOverflow"] != nil || explicit["builtinPlacements"].(map[string]any)["bottomLeft"].(map[string]any)["htmlRegion"] != "visibleFirst" {
		t.Error("provider overrode builtin placement")
	}
	if _, err := variantBody(t, config.Props{PopupOverflow: "other"}, selectbox.New(props)); err == nil {
		t.Error("invalid popup overflow accepted")
	}
}

func TestSelectClearMergesProviderOptionsAndBrowserCompletion(t *testing.T) {
	defaults := config.Props{Select: &config.SelectConfig{AutoComplete: option.Some("country"), AllowClear: config.SelectClearOptions{
		ClearIcon: content.Text("provider-icon"), TabIndex: option.Some(-1), Label: option.Some("Provider label"), Disabled: option.Some(true),
	}}}
	props := selectbox.Props[string]{ID: "clear-merged", Value: option.Some("a"), Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha")}}, AllowClear: true}
	wire, body := selectWireAndBody(t, defaults, selectbox.New(props))
	if wire["allowClear"] != false || strings.Contains(body, `data-antgo-part="select-clear"`) || !strings.Contains(body, `autocomplete="country"`) {
		t.Fatal("allowClear=true must inherit the disabled field and autoComplete")
	}
	props.AllowClear = selectbox.ClearOptions{Disabled: option.Some(false), Label: option.Some("Local label")}
	props.AutoComplete = option.Some("off")
	props.Suffix = content.Number(0)
	props.SuffixIcon = content.Text("old")
	wire, body = selectWireAndBody(t, defaults, selectbox.New(props))
	for _, want := range []string{`tabindex="-1"`, `aria-label="Local label"`, `autocomplete="off"`, ">provider-icon</button>"} {
		if !strings.Contains(body, want) {
			t.Errorf("missing %s", want)
		}
	}
	if wire["presentation"].(map[string]any)["suffix"].(map[string]any)["number"] != float64(0) {
		t.Error("Suffix must override the old SuffixIcon even for zero")
	}
}
