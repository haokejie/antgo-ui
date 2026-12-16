package button_test

import (
	"bytes"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func buttonProviderRender(t *testing.T, options antgo.Options, defaults config.Props, body templ.Component) (string, string, protocol.ButtonConfig, error) {
	t.Helper()
	app, err := antgo.New(options)
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Nonce: "button-provider-nonce", Config: defaults}, body)
	if err != nil {
		return "", "", protocol.ButtonConfig{}, err
	}
	var head, out bytes.Buffer
	if err = page.Head().Render(t.Context(), &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Body().Render(t.Context(), &out); err != nil {
		t.Fatal(err)
	}
	root := regexp.MustCompile(`<button[^>]*>`).FindString(out.String())
	match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(root)
	if len(match) != 2 {
		t.Fatal("missing Button descriptor", out.String())
	}
	wire, err := protocol.Decode[protocol.ButtonConfig]("ButtonConfig", []byte(html.UnescapeString(match[1])))
	return head.String(), out.String(), wire, err
}

func TestButtonProviderAppearanceDefaultsAndLocalPriority(t *testing.T) {
	defaults := config.Props{Button: &config.ButtonConfig{Color: "purple", Variant: button.Filled, Shape: button.Round}}
	for _, tc := range []struct {
		name                  string
		props                 button.Props
		color, variant, shape string
	}{
		{"provider", button.Props{}, "purple", "filled", "round"},
		{"local-color-without-variant", button.Props{Color: "danger"}, "purple", "filled", "round"},
		{"local-variant-without-color", button.Props{Variant: button.Outlined}, "purple", "filled", "round"},
		{"local-solid", button.Props{Variant: button.Solid}, "primary", "solid", "round"},
		{"local-pair", button.Props{Color: "danger", Variant: button.Outlined}, "danger", "outlined", "round"},
		{"local-primary", button.Props{Type: button.Primary}, "primary", "solid", "round"},
		{"explicit-default", button.Props{Type: button.Default}, "default", "outlined", "round"},
		{"danger", button.Props{Danger: true}, "danger", "outlined", "round"},
		{"ghost-after-provider", button.Props{Ghost: true, Color: "danger", Variant: button.Solid}, "danger", "outlined", "round"},
		{"local-shape", button.Props{Shape: button.Circle}, "purple", "filled", "circle"},
		{"local-square", button.Props{Shape: button.Square}, "purple", "filled", "square"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, _, err := buttonProviderRender(t, antgo.Options{}, defaults, button.New(tc.props, antgo.Text("保存")))
			if err != nil {
				t.Fatal(err)
			}
			for _, attr := range []string{`data-antgo-btn-color="` + tc.color + `"`, `data-antgo-btn-variant="` + tc.variant + `"`, `data-antgo-btn-shape="` + tc.shape + `"`} {
				if !strings.Contains(body, attr) {
					t.Fatalf("missing %s: %s", attr, body)
				}
			}
			if tc.shape == "square" && strings.Contains(body, "ant-btn-square") {
				t.Fatal("square should retain the native default shape class behavior", body)
			}
		})
	}
	for _, tc := range []struct {
		defaults       *config.ButtonConfig
		color, variant string
	}{
		{&config.ButtonConfig{Variant: button.Solid}, "primary", "solid"},
		{&config.ButtonConfig{Color: "purple"}, "default", "outlined"},
		{&config.ButtonConfig{Variant: button.TextVariant}, "default", "outlined"},
	} {
		_, body, _, err := buttonProviderRender(t, antgo.Options{}, config.Props{Button: tc.defaults}, button.New(button.Props{}, antgo.Text("保存")))
		if err != nil || !strings.Contains(body, `data-antgo-btn-color="`+tc.color+`"`) || !strings.Contains(body, `data-antgo-btn-variant="`+tc.variant+`"`) {
			t.Fatal(err, body)
		}
	}
}

func TestButtonProviderChineseSpacingAndLoadingIconDefaults(t *testing.T) {
	for _, tc := range []struct {
		name            string
		provider, local option.Value[bool]
		spaced          bool
	}{
		{"default", option.Value[bool]{}, option.Value[bool]{}, true},
		{"provider-false", option.Some(false), option.Value[bool]{}, false},
		{"local-true", option.Some(false), option.Some(true), true},
		{"local-false", option.Some(true), option.Some(false), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, _, err := buttonProviderRender(t, antgo.Options{}, config.Props{Button: &config.ButtonConfig{AutoInsertSpace: tc.provider}}, button.New(button.Props{AutoInsertSpace: tc.local}, antgo.Text("保存")))
			if err != nil || strings.Contains(body, `data-antgo-btn-spaced="true"`) != tc.spaced {
				t.Fatal(err, body)
			}
		})
	}
	for _, tc := range []struct {
		name     string
		provider content.Node
		local    templ.Component
		want     string
	}{
		{"provider-text", content.Text("PROVIDER-LOADING"), nil, "PROVIDER-LOADING"},
		{"local-before-provider", content.Text("PROVIDER-LOADING"), antgo.Text("LOCAL-LOADING"), "LOCAL-LOADING"},
		{"false-falls-back", content.Bool(false), nil, `aria-label="loading"`},
		{"null-falls-back", content.Null(), nil, `aria-label="loading"`},
		{"zero-falls-back", content.Number(0), nil, `aria-label="loading"`},
		{"empty-falls-back", content.Text(""), nil, `aria-label="loading"`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, _, err := buttonProviderRender(t, antgo.Options{}, config.Props{Button: &config.ButtonConfig{LoadingIcon: tc.provider}}, button.New(button.Props{Loading: button.LoadingConfig{Active: true, Icon: tc.local}}, antgo.Text("保存")))
			if err != nil || !strings.Contains(body, tc.want) {
				t.Fatal(err, body)
			}
			if tc.local != nil && strings.Contains(body, "PROVIDER-LOADING") {
				t.Fatal("Provider loading icon overrode the local icon", body)
			}
		})
	}
}

func TestButtonProviderResolverUsesFiniteIndependentPublicProps(t *testing.T) {
	providerCalls, localCalls := 0, 0
	keys := map[string]bool{}
	check := func(info semantic.Info) button.Props {
		p := info.Props.(button.Props)
		if p.ID != "" || p.Type != button.Default || p.Color != "purple" || p.Variant != button.Filled || p.Danger || p.Shape != button.Round || p.Size != button.Small || p.IconPlacement != button.Start || p.Loading.Delay != 75 || p.Attrs["title"] != "original" || p.Style["outline-offset"] != "3px" || p.Styles["content"]["font-weight"] != "400" {
			t.Fatalf("callback did not receive independent normalized public props: %+v", p)
		}
		return p
	}
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:button-finite@1", Component: "Button", Resolve: func(info semantic.Info) semantic.Slots {
		p := check(info)
		providerCalls++
		p.Attrs["title"] = "provider-mutated"
		p.Style["outline-offset"] = "999px"
		p.Styles["content"]["font-weight"] = "900"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider-resolved"}, Styles: semantic.Styles{"root": {"outline-offset": "1px"}}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:button-finite@1")
	if err != nil {
		t.Fatal(err)
	}
	original := button.Props{Attrs: templ.Attributes{"title": "original"}, Style: semantic.Style{"outline-offset": "3px"}, Styles: semantic.Styles{"content": {"font-weight": "400"}}, Loading: button.LoadingConfig{Active: true, Delay: 75}, ClassNames: button.Semantic{Root: "local-static"}}
	original.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		p := check(info)
		localCalls++
		key := "enabled"
		if p.Disabled.Or(false) {
			key = "disabled"
		}
		if p.Loading.Active {
			key += "-loading"
		}
		keys[key] = true
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "local-resolved"}, Styles: semantic.Styles{"root": {"outline-offset": "4px"}}}
	}
	_, body, wire, err := buttonProviderRender(t, antgo.Options{Semantics: registry}, config.Props{ComponentSize: config.Small, Button: &config.ButtonConfig{Resolve: ref, Color: "purple", Variant: button.Filled, Shape: button.Round, ClassNames: semantic.ClassNames{"root": "provider-static"}, Style: semantic.Style{"outline-offset": "2px"}}}, button.New(original, antgo.Text("保存")))
	if err != nil {
		t.Fatal(err)
	}
	if providerCalls != 4 || localCalls != 4 || len(keys) != 4 || len(wire.Semantics) != 4 {
		t.Fatalf("finite callbacks provider=%d local=%d keys=%v states=%d", providerCalls, localCalls, keys, len(wire.Semantics))
	}
	if !strings.Contains(body, "provider-static provider-resolved local-static local-resolved") || !strings.Contains(body, `title="original"`) || original.Style["outline-offset"] != "3px" || original.Styles["content"]["font-weight"] != "400" {
		t.Fatal("resolver leaked mutations into caller or DOM", body)
	}
	for _, state := range wire.Semantics {
		found := false
		for _, style := range state.Styles {
			if style.Part == "root" {
				found = style.Properties["outline-offset"] == "3px"
			}
		}
		if !found {
			t.Fatal("ordinary local Style did not override all semantic layers", state)
		}
	}
}

func TestButtonProviderSemanticLayersKeepEmptyDeclarationsAndFirstSlots(t *testing.T) {
	_, _, wire, err := buttonProviderRender(t, antgo.Options{}, config.Props{Button: &config.ButtonConfig{Styles: semantic.Styles{"root": {"border-color": "red", "padding": "12px"}}, Style: semantic.Style{"padding-left": "8px"}}}, button.New(button.Props{Styles: semantic.Styles{"root": {"border-color": "", "padding-left": ""}}, Style: semantic.Style{"padding-top": "4px"}}, antgo.Text("保存")))
	if err != nil {
		t.Fatal(err)
	}
	for _, state := range wire.Semantics {
		for _, style := range state.Styles {
			if style.Part != "root" {
				continue
			}
			if v, ok := style.Properties["padding-left"]; !ok || v != "" {
				t.Fatal("empty longhand was discarded before CSSOM", style)
			}
			if v, ok := style.Properties["border-color"]; !ok || v != "" {
				t.Fatal("empty property lost inherited clear", style)
			}
			if !slices.Equal(style.Order, []string{"border-color", "padding", "padding-left", "padding-top"}) {
				t.Fatal("layering moved an existing declaration slot", style.Order)
			}
			return
		}
	}
	t.Fatal("missing root semantic declarations")
}

func TestButtonProviderInvalidResolverOutputCannotBeHiddenByLocalLayer(t *testing.T) {
	for _, output := range []semantic.Slots{{Styles: semantic.Styles{"root": {"color": "red;display:none"}}}, {ClassNames: semantic.ClassNames{"wrong": "unrecognized"}}} {
		registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:button-invalid@1", Component: "Button", Resolve: func(semantic.Info) semantic.Slots { return output }})
		if err != nil {
			t.Fatal(err)
		}
		ref, err := registry.Ref("go:button-invalid@1")
		if err != nil {
			t.Fatal(err)
		}
		_, _, _, err = buttonProviderRender(t, antgo.Options{Semantics: registry}, config.Props{Button: &config.ButtonConfig{Resolve: ref}}, button.New(button.Props{Styles: semantic.Styles{"root": {"color": "blue"}}}, antgo.Text("保存")))
		if err == nil {
			t.Fatal("invalid Provider output was hidden by a later local override")
		}
	}
}

func TestButtonSemanticCallbacksPreserveNilAndEmptyPublicMaps(t *testing.T) {
	for _, explicit := range []bool{false, true} {
		props := button.Props{}
		if explicit {
			props.Styles = semantic.Styles{"icon": nil}
			props.Style = semantic.Style{}
			props.Attrs = templ.Attributes{}
		}
		calls := 0
		props.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			p := info.Props.(button.Props)
			calls++
			if explicit {
				icon, present := p.Styles["icon"]
				if p.Style == nil || p.Attrs == nil || !present || icon != nil {
					t.Fatalf("explicit empty/nil inner map changed: %+v", p)
				}
			} else if p.Style != nil || p.Styles != nil || p.Attrs != nil {
				t.Fatalf("nil raw maps changed: %+v", p)
			}
			return semantic.Slots{}
		}
		_, _, _, err := buttonProviderRender(t, antgo.Options{}, config.Props{}, button.New(props, antgo.Text("Maps")))
		if err != nil || calls != 2 {
			t.Fatal(calls, err)
		}
	}
}
