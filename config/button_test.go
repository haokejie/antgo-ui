package config_test

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestButtonDefaultsReplaceAsObjectAndSnapshotAtProviderConstruction(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, local := range []bool{false, true} {
		t.Run(map[bool]string{false: "root", true: "provider"}[local], func(t *testing.T) {
			original := &config.ButtonConfig{Class: "original-button", Color: "purple", Variant: button.Filled, Shape: button.Round, AutoInsertSpace: option.Some(false), LoadingIcon: content.Text("original-icon"), ClassNames: semantic.ClassNames{"root": "original-root"}, Style: semantic.Style{"padding": "13px"}, Styles: semantic.Styles{"content": {"font-weight": "600"}}}
			checks := 0
			check := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
				checks++
				current, err := config.CurrentConfig(ctx)
				if err != nil {
					return err
				}
				b := current.Button
				if b == nil || b.Class != "original-button" || b.Color != "purple" || b.Variant != button.Filled || b.Shape != button.Round || !b.AutoInsertSpace.IsSet() || b.AutoInsertSpace.Or(true) || b.LoadingIcon.TextValue() != "original-icon" || b.ClassNames["root"] != "original-root" || b.Style["padding"] != "13px" || b.Styles["content"]["font-weight"] != "600" {
					t.Fatalf("lost defaults or Provider construction snapshot: %+v", b)
				}
				b.ClassNames["root"], b.Style["padding"], b.Styles["content"]["font-weight"] = "mutated", "900px", "900"
				next, err := config.CurrentConfig(ctx)
				if err != nil {
					return err
				}
				if next.Button.ClassNames["root"] != "original-root" || next.Button.Style["padding"] != "13px" || next.Button.Styles["content"]["font-weight"] != "600" {
					t.Fatal("resolved defaults leaked mutable map state")
				}
				return nil
			})
			empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
				checks++
				current, err := config.CurrentConfig(ctx)
				if err != nil {
					return err
				}
				b := current.Button
				if b == nil || b.Class != "" || b.Color != "" || b.Variant != "" || b.Shape != "" || b.AutoInsertSpace.IsSet() || b.LoadingIcon.IsSet() || b.Resolve.IsSet() || len(b.Style) != 0 || len(b.ClassNames) != 0 || len(b.Styles) != 0 {
					t.Fatalf("empty object merged inherited fields: %+v", b)
				}
				if current.ComponentSize != config.Large {
					t.Fatal("component object reset unrelated global defaults")
				}
				return nil
			})
			body := antgo.Group(check, config.Provider(config.Props{Button: &config.ButtonConfig{}}, empty))
			page := antgo.PageProps{Config: config.Props{ComponentSize: config.Large, Button: original}}
			if local {
				body = config.Provider(page.Config, body)
				page.Config = config.Props{}
				original.Color = "red"
				original.Shape = button.Circle
				original.ClassNames["root"] = "changed-after-construction"
				original.Style["padding"] = "999px"
				original.Styles["content"]["font-weight"] = "900"
			}
			if _, err = app.Prepare(t.Context(), page, body); err != nil {
				t.Fatal(err)
			}
			if checks != 2 {
				t.Fatal("missing business render", checks)
			}
		})
	}
}

func TestInvalidButtonDefaultsFailBeforeRootAndLocalBusinessRender(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for name, defaults := range map[string]*config.ButtonConfig{
		"color":        {Color: "not-a-color"},
		"variant":      {Variant: "not-a-variant"},
		"shape":        {Shape: "not-a-shape"},
		"spacing-null": {AutoInsertSpace: option.Null[bool]()},
		"part":         {ClassNames: semantic.ClassNames{"wrong": "unknown-part"}},
		"css":          {Styles: semantic.Styles{"root": {"color": "red;}body{display:none"}}},
		"builtin-icon": {LoadingIcon: content.Builtin("empty.default")},
		"opaque-icon":  {LoadingIcon: content.View(templ.NopComponent)},
	} {
		t.Run(name, func(t *testing.T) {
			calls := 0
			child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
			if _, err = app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Button: defaults}}, child); err == nil {
				t.Fatal("invalid root defaults accepted")
			}
			if _, err = app.Prepare(t.Context(), antgo.PageProps{}, config.Provider(config.Props{Button: defaults}, child)); err == nil {
				t.Fatal("invalid local defaults accepted")
			}
			if calls != 0 {
				t.Fatal("invalid defaults reached business render", calls)
			}
		})
	}
}

func TestButtonProviderRegisteredCapabilitiesRestoreThroughEventHandler(t *testing.T) {
	resolverCalls := 0
	semantics, err := semantic.NewRegistry(semantic.Definition{Name: "go:button-restore@1", Component: "Button", Resolve: func(semantic.Info) semantic.Slots {
		resolverCalls++
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "restored-button-resolver"}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := semantics.Ref("go:button-restore@1")
	if err != nil {
		t.Fatal(err)
	}
	contents, err := content.NewRegistry(content.Definition{Name: "go:button-loading@1", Content: antgo.Text("registered-loading-icon")})
	if err != nil {
		t.Fatal(err)
	}
	icon, err := contents.Ref("go:button-loading@1")
	if err != nil {
		t.Fatal(err)
	}
	defaults := config.Props{Button: &config.ButtonConfig{Resolve: ref, LoadingIcon: content.Use(icon), Color: "purple", Variant: button.Filled, Shape: button.Round, AutoInsertSpace: option.Some(false)}}
	app, err := antgo.New(antgo.Options{Semantics: semantics, Contents: contents})
	if err != nil {
		t.Fatal(err)
	}
	component := button.New(button.Props{ID: "restored-button", Loading: button.LoadingConfig{Active: true}}, antgo.Text("保存"))
	prepared, err := app.Prepare(t.Context(), antgo.PageProps{Config: defaults}, antgo.Region("target", component))
	if err != nil {
		t.Fatal(err)
	}
	var scripts bytes.Buffer
	if err = prepared.Scripts().Render(t.Context(), &scripts); err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`(?s)<script[^>]*id="antgo-config"[^>]*>(.*?)</script>`).FindSubmatch(scripts.Bytes())
	if len(match) != 2 {
		t.Fatal("missing serialized page configuration")
	}
	page, err := protocol.Decode[protocol.PageConfig]("PageConfig", match[1])
	if err != nil {
		t.Fatal(err)
	}
	handlerCalls := 0
	endpoint, err := event.NewEndpoint[input.Change]("/button-restore", func(ctx context.Context, _ input.Change) (event.Result, error) {
		handlerCalls++
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return event.Result{}, err
		}
		b := current.Button
		if b == nil || b.Resolve != ref || b.LoadingIcon.Reference() != icon || b.Color != "purple" || b.Variant != button.Filled || b.Shape != button.Round || b.AutoInsertSpace.Or(true) {
			t.Fatalf("restored Button contract changed: %+v", b)
		}
		return event.Result{Fragments: []event.Fragment{event.Replace("target", component)}}, nil
	}, event.WithRegions("target"))
	if err != nil {
		t.Fatal(err)
	}
	rawBinding, err := endpoint.Binding().JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", rawBinding)
	if err != nil {
		t.Fatal(err)
	}
	root := page.Themes[0].Definition
	display := protocol.ThemeContext{Registry: page.ThemeRuntime.Stamp, Origin: root.Id, Regions: map[string]string{"target": root.Id}, Layouts: map[string]protocol.LayoutContext{"target": {}}, Revisions: map[string]int{root.Id: 1}, Scopes: []protocol.ThemeDefinition{root}}
	for _, mode := range []string{"valid", "resolver-registry", "content-registry"} {
		payload, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: page.Build, Scope: page.Scope, Request: "button-restore-request", Instance: "button-origin", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"next"}`), Context: &display})
		if err != nil {
			t.Fatal(err)
		}
		if mode != "valid" {
			var wire map[string]any
			if err = json.Unmarshal(payload, &wire); err != nil {
				t.Fatal(err)
			}
			name := "go:button-restore@1"
			if mode == "content-registry" {
				name = "go:button-loading@1"
			}
			changed := false
			var mutate func(any)
			mutate = func(value any) {
				switch v := value.(type) {
				case map[string]any:
					if v["name"] == name {
						v["registry"] = strings.Repeat("0", 64)
						changed = true
					}
					for _, child := range v {
						mutate(child)
					}
				case []any:
					for _, child := range v {
						mutate(child)
					}
				}
			}
			mutate(wire["context"])
			if !changed {
				t.Fatal("capability missing from serialized context", mode)
			}
			payload, err = json.Marshal(wire)
			if err != nil {
				t.Fatal(err)
			}
		}
		request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(payload))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		beforeResolver := resolverCalls
		app.EventHandler(endpoint).ServeHTTP(response, request)
		wantStatus := 200
		if mode != "valid" {
			wantStatus = 400
		}
		if response.Code != wantStatus || handlerCalls != 1 {
			t.Fatalf("mode=%s status=%d calls=%d body=%s", mode, response.Code, handlerCalls, response.Body.String())
		}
		if mode == "valid" {
			if !strings.Contains(response.Body.String(), "registered-loading-icon") || !strings.Contains(response.Body.String(), "restored-button-resolver") || resolverCalls <= beforeResolver {
				t.Fatal("fragment did not resolve restored capabilities", response.Body.String())
			}
		} else if resolverCalls != beforeResolver {
			t.Fatal("invalid capability ran semantic resolver", mode)
		}
	}
}

func TestButtonProviderResolverReferencesAreAppLocalAndValidatedBeforeChildren(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:button-reference@1", Component: "Button", Resolve: func(semantic.Info) semantic.Slots { return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:button-reference@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Semantics: registry})
	if err != nil {
		t.Fatal(err)
	}
	for _, change := range []func(*semantic.Ref){func(r *semantic.Ref) { r.Registry = strings.Repeat("0", 64) }, func(r *semantic.Ref) { r.Name = "go:missing@1" }, func(r *semantic.Ref) { r.Component = "Switch" }} {
		bad := ref
		change(&bad)
		calls := 0
		child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
		for _, body := range []templ.Component{config.Provider(config.Props{Button: &config.ButtonConfig{Resolve: bad}}, child)} {
			if _, err = app.Prepare(t.Context(), antgo.PageProps{}, body); err == nil {
				t.Fatal("invalid local resolver accepted")
			}
		}
		if _, err = app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Button: &config.ButtonConfig{Resolve: bad}}}, child); err == nil {
			t.Fatal("invalid root resolver accepted")
		}
		if calls != 0 {
			t.Fatal("resolver validation ran after business children")
		}
	}
	without, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = without.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Button: &config.ButtonConfig{Resolve: ref}}}, button.New(button.Props{})); err == nil {
		t.Fatal("another App borrowed a resolver capability")
	}
}
