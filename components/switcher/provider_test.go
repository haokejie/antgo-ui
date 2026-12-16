package switcher_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func semanticApp(t *testing.T, fn semantic.Resolver) (*antgo.App, semantic.Ref) {
	t.Helper()
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:switch-test@1", Component: "Switch", Resolve: fn})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:switch-test@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Semantics: registry})
	if err != nil {
		t.Fatal(err)
	}
	return app, ref
}
func TestProviderResolverMergeOrderAndIndependentProps(t *testing.T) {
	original := semantic.Style{"outline-offset": "3px"}
	app, ref := semanticApp(t, func(info semantic.Info) semantic.Slots {
		p := info.Props.(switcher.Props)
		p.Style["outline-offset"] = "changed-in-copy"
		p.Attrs["title"] = "changed"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider-fn"}, Styles: semantic.Styles{"root": {"outline-offset": "1px"}, "content": {"font-weight": "500"}}}
	})
	page, err := app.Prepare(context.Background(), antgo.PageProps{Nonce: "nonce", Config: config.Props{Switch: &semantic.Config{Resolve: ref, ClassNames: semantic.ClassNames{"root": "provider-static"}, Style: semantic.Style{"outline-offset": "2px"}}}}, switcher.New(switcher.Props{ID: "merged", Style: original, Attrs: templ.Attributes{"title": "original"}, ClassNames: semantic.ClassNames{"root": "local-static"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(switcher.Props)
		if p.Style["outline-offset"] != "3px" || p.Attrs["title"] != "original" {
			t.Error("provider changed local callback input")
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "local-fn"}, Styles: semantic.Styles{"root": {"outline-offset": "4px"}}}
	}}))
	if err != nil {
		t.Fatal(err)
	}
	var head, body bytes.Buffer
	_ = page.Head().Render(context.Background(), &head)
	_ = page.Body().Render(context.Background(), &body)
	if !strings.Contains(body.String(), "provider-static provider-fn local-static local-fn") || !strings.Contains(body.String(), `title="original"`) {
		t.Fatal(body.String())
	}
	if !strings.Contains(head.String(), "outline-offset:3px;") {
		t.Fatal(head.String())
	}
	if original["outline-offset"] != "3px" {
		t.Fatal("callback mutated caller declarations")
	}
}
func TestInvalidRegisteredResolverFailsBeforeChildren(t *testing.T) {
	app, ref := semanticApp(t, func(semantic.Info) semantic.Slots { return semantic.Slots{} })
	for _, change := range []func(*semantic.Ref){func(r *semantic.Ref) { r.Registry = strings.Repeat("0", 64) }, func(r *semantic.Ref) { r.Name = "go:unknown@1" }, func(r *semantic.Ref) { r.Component = "Button" }} {
		invalid := ref
		change(&invalid)
		calls := 0
		child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
		if _, err := app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{Switch: &semantic.Config{Resolve: invalid}}}, child); err == nil {
			t.Fatal("accepted invalid root resolver")
		}
		if _, err := app.Prepare(context.Background(), antgo.PageProps{}, config.Provider(config.Props{ID: "bad", Switch: &semantic.Config{Resolve: invalid}}, child)); err == nil {
			t.Fatal("accepted invalid local resolver")
		}
		if calls != 0 {
			t.Fatal("invalid reference reached business children")
		}
	}
}
func TestRegisteredResolverOutputIsValidated(t *testing.T) {
	app, ref := semanticApp(t, func(semantic.Info) semantic.Slots {
		return semantic.Slots{Styles: semantic.Styles{"root": {"color": "red;display:none"}}}
	})
	if _, err := app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{Switch: &semantic.Config{Resolve: ref}}}, switcher.New(switcher.Props{Style: semantic.Style{"color": "blue"}})); err == nil {
		t.Fatal("invalid provider output was hidden by local override")
	}
}
func TestAppRegistriesDoNotShareResolverOutputs(t *testing.T) {
	for _, name := range []string{"first", "second"} {
		app, ref := semanticApp(t, func(semantic.Info) semantic.Slots {
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": name}}
		})
		p, err := app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{Switch: &semantic.Config{Resolve: ref}}}, switcher.New(switcher.Props{ID: "same"}))
		if err != nil {
			t.Fatal(err)
		}
		var body bytes.Buffer
		_ = p.Body().Render(context.Background(), &body)
		classes := regexp.MustCompile(`class="([^"]*)"`).FindStringSubmatch(body.String())
		if len(classes) != 2 || !slices.Contains(strings.Fields(classes[1]), name) {
			t.Fatal(body.String())
		}
	}
}

func TestDOMListenerOptionsAndBindingOwnership(t *testing.T) {
	binding := event.Do[event.DOMEvent](event.NewCommand("component.focus", "target", any(nil)))
	for _, listeners := range []event.DOMEvents{
		{{Type: "bad event", Binding: binding}},
		{{Type: event.KeyDown}},
		{{Type: event.KeyDown, Binding: binding}, {Type: event.KeyDown, Binding: binding}},
		{{Type: event.TouchStart, Binding: binding, Passive: true, PreventDefault: true}},
	} {
		if _, _, err := page(t, antgo.PageProps{}, switcher.New(switcher.Props{Events: listeners})); err == nil {
			t.Fatal("accepted invalid listener")
		}
	}
	body, _, err := page(t, antgo.PageProps{}, switcher.New(switcher.Props{Events: event.DOMEvents{{Type: event.KeyDown, Binding: binding}, {Type: event.KeyDown, Binding: binding, Capture: true}}}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, "keydown") {
		t.Fatal("missing DOM listener descriptor")
	}
}
