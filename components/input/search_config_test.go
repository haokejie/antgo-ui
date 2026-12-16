package input_test

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"regexp"
	"strings"
	"testing"
)

func searchState(t *testing.T, wire protocol.InputConfig, key string) protocol.SemanticState {
	t.Helper()
	if wire.Search == nil {
		t.Fatal("missing Search config")
	}
	for _, state := range wire.Search.Semantics {
		if state.Key == key {
			return state
		}
	}
	t.Fatalf("missing state %q", key)
	return protocol.SemanticState{}
}
func searchStyle(t *testing.T, state protocol.SemanticState, part string) map[string]string {
	t.Helper()
	for _, style := range state.Styles {
		if style.Part == part {
			return style.Properties
		}
	}
	t.Fatal("missing part", part)
	return nil
}
func TestSearchDefaultsReplaceIndependentlyAndRespectIconPresence(t *testing.T) {
	outer := config.Props{Variant: config.Underlined, Input: &config.InputConfig{Variant: config.Filled}, InputSearch: &config.InputSearchConfig{Config: semantic.Config{Class: "provider-search"}, Variant: config.Borderless, SearchIcon: content.Text("CTX")}}
	for _, tc := range []struct {
		name    string
		icon    any
		empty   bool
		want    string
		variant string
	}{
		{name: "inherit", want: "CTX", variant: "borderless"},
		{name: "unset-node", icon: content.Node{}, want: "CTX", variant: "borderless"},
		{name: "null", icon: content.Null(), variant: "borderless"},
		{name: "false", icon: content.Bool(false), variant: "borderless"},
		{name: "local", icon: content.Text("LOCAL"), want: "LOCAL", variant: "borderless"},
		{name: "empty-object", empty: true, want: "builtin", variant: "filled"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body := input.Search(input.SearchProps{Props: input.Props{ID: "query"}, SearchIcon: tc.icon})
			if tc.empty {
				body = config.Provider(config.Props{InputSearch: &config.InputSearchConfig{}}, body)
			}
			s, wire, err := searchBody(t, outer, body)
			if err != nil {
				t.Fatal(err)
			}
			if wire.Variant != tc.variant {
				t.Fatal(wire.Variant, tc.variant)
			}
			if tc.empty {
				if strings.Contains(s, "provider-search") || !strings.Contains(s, `aria-label="search"`) || !strings.Contains(s, `data-antgo-search-variant="underlined"`) {
					t.Fatal(s)
				}
			} else {
				if !strings.Contains(s, "provider-search") || strings.Contains(s, `aria-label="search"`) {
					t.Fatal(s)
				}
				if tc.want != "" && !strings.Contains(s, tc.want) {
					t.Fatal(tc.want, s)
				}
				if tc.want == "" && strings.Contains(s, ">CTX<") {
					t.Fatal("explicit empty icon inherited", s)
				}
			}
		})
	}
}

func TestSearchInputSearchVariantPriorityAndRawDynamicSource(t *testing.T) {
	for _, tc := range []struct {
		name     string
		explicit config.Variant
		form     config.Variant
		bordered option.Value[bool]
		want     string
	}{
		{name: "component", want: "underlined"},
		{name: "form", form: config.Filled, want: "filled"},
		{name: "explicit", explicit: config.Outlined, form: config.Filled, want: "outlined"},
		{name: "borderless", form: config.Filled, bordered: option.Some(false), want: "borderless"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body := input.Search(input.SearchProps{Props: input.Props{ID: "query", Variant: tc.explicit, Bordered: tc.bordered}})
			if tc.form != "" {
				body = form.New(form.Props[struct{}]{Variant: tc.form}, body)
			}
			s, wire, err := searchBody(t, config.Props{Variant: config.Borderless, Input: &config.InputConfig{Variant: config.Filled}, InputSearch: &config.InputSearchConfig{Variant: config.Underlined}}, body)
			if err != nil {
				t.Fatal(err)
			}
			if wire.Variant != tc.want || !strings.Contains(s, `data-antgo-search-variant="`+tc.want+`"`) {
				t.Fatal(s, wire)
			}
			if wire.VariantSource.Explicit != string(tc.explicit) {
				t.Fatal("component default was frozen as explicit", wire.VariantSource)
			}
		})
	}
}

func TestSearchNestedButtonStylesReplaceSubslotsAndRootLayering(t *testing.T) {
	root := config.Props{InputSearch: &config.InputSearchConfig{Config: semantic.Config{
		ClassNames: semantic.ClassNames{"root": "provider-root", "button": "provider-button", "button.icon": "provider-icon"},
		Styles:     semantic.Styles{"root": {"color": "red", "background-color": "blue"}, "button.root": {"color": "red", "background-color": "blue"}, "button.icon": {"opacity": "0.4"}},
		Style:      semantic.Style{"color": "purple"},
	}}}
	p := input.SearchProps{Props: input.Props{ID: "query", ClassNames: semantic.ClassNames{"root": "local-root", "button.root": "local-button"}, Styles: semantic.Styles{"root": {"color": "green"}, "button.root": {"color": "green"}}, Style: semantic.Style{"color": "orange"}}, ButtonStyle: semantic.Style{"border-width": "2px"}}
	s, wire, err := searchBody(t, root, input.Search(p))
	if err != nil {
		t.Fatal(err)
	}
	state := searchState(t, wire, "false:")
	if state.ClassNames["button.root"] != "provider-button local-button" || state.ClassNames["root"] != "provider-root local-root" {
		t.Fatal(state.ClassNames)
	}
	if got := searchStyle(t, state, "root"); got["color"] != "orange" || got["background-color"] != "blue" {
		t.Fatal(got)
	}
	if got := searchStyle(t, state, "button.root"); got["color"] != "green" || got["border-width"] != "2px" || got["background-color"] != "" {
		t.Fatal("nested root was deep merged", got)
	}
	if searchStyle(t, state, "button.icon")["opacity"] != "0.4" {
		t.Fatal(state)
	}
	if !strings.Contains(s, `data-antgo-search-part="button.root"`) || !strings.Contains(s, `data-antgo-search-part="button.icon"`) {
		t.Fatal(s)
	}
}

func TestSearchPureResolversHaveIndependentPublicPropsAndFiniteStates(t *testing.T) {
	calls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:search-config@1", Component: "InputSearch", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.SearchProps)
		if p.Size != "middle" || p.ID != "" {
			t.Fatal("not normalized public Search props", p)
		}
		if p.EnterButton != false {
			t.Fatal("missing default false", p.EnterButton)
		}
		p.Styles["root"]["color"] = "mutated"
		calls++
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "from-provider"}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, _ := registry.Ref("go:search-config@1")
	p := input.SearchProps{Props: input.Props{Styles: semantic.Styles{"root": {"color": "red"}}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.SearchProps)
		if p.Styles["root"]["color"] != "red" {
			t.Fatal("Provider mutated local Props")
		}
		name := "enabled"
		if p.Disabled.Or(false) {
			name = "disabled"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": name}, Styles: semantic.Styles{"button.content": {"font-weight": "600"}}}
	}}}
	s, wire, err := searchBody(t, config.Props{}, input.Search(p))
	if err != nil || !strings.Contains(s, "enabled") || len(wire.Search.Semantics) != 5 {
		t.Fatal(err, s)
	}
	_, _, err = searchBodyWithOptions(t, antgo.Options{Semantics: registry}, config.Props{InputSearch: &config.InputSearchConfig{Config: semantic.Config{Resolve: ref}}}, input.Search(p))
	if err != nil || calls != 5 {
		t.Fatal(calls, err)
	}
}

func TestSearchNestedReplacementPreservesButtonProviderAndClearsExplicitEmpty(t *testing.T) {
	root := config.Props{Button: &config.ButtonConfig{ClassNames: semantic.ClassNames{"root": "button-provider-root", "icon": "button-provider-icon"}, Styles: semantic.Styles{"root": {"color": "rgb(11, 22, 33)", "background-color": "red"}, "icon": {"opacity": "0.5"}}}, InputSearch: &config.InputSearchConfig{Config: semantic.Config{Styles: semantic.Styles{"button.root": {"color": "purple", "border-color": "blue"}}}}}
	body, wire, err := searchBody(t, root, input.Search(input.SearchProps{Props: input.Props{Styles: semantic.Styles{"button.root": {"background-color": ""}}}}))
	if err != nil {
		t.Fatal(err)
	}
	// Search retains only its shallow local props. Its actual Button owns the
	// complete defaults/callback merge and emits one stylesheet.
	if searchStyle(t, searchState(t, wire, "false:"), "button.root")["background-color"] != "" {
		t.Fatal(wire)
	}
	tag := regexp.MustCompile(`<button[^>]*>`).FindString(body)
	encoded := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(tag)
	if len(encoded) != 2 {
		t.Fatal(body)
	}
	buttonWire, err := protocol.Decode[protocol.ButtonConfig]("ButtonConfig", []byte(html.UnescapeString(encoded[1])))
	if err != nil {
		t.Fatal(err)
	}
	var selected protocol.SemanticState
	for _, state := range buttonWire.Semantics {
		if state.Key == "false:false:" {
			selected = state
		}
	}
	style := searchStyle(t, selected, "root")
	if style["color"] != "rgb(11, 22, 33)" || style["background-color"] != "" || style["border-color"] != "" {
		t.Fatal("Search shallow replacement lost independent Button layer or empty clear", style)
	}
	if searchStyle(t, selected, "icon")["opacity"] != "0.5" {
		t.Fatal(selected)
	}
}
