package config_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"math"
	"strings"
	"testing"
)

func TestProviderSpinIndicatorRoundTrip(t *testing.T) {
	r, err := content.NewRegistry(content.Definition{Name: "go:provider-spin@1", Root: func(attrs templ.Attributes, _ templ.Component) templ.Component {
		attrs["data-selected"] = "provider"
		return element.HTML("span")(attrs, antgo.Text("provider"))
	}}, content.Definition{Name: "go:app-spin@1", Root: func(attrs templ.Attributes, _ templ.Component) templ.Component {
		attrs["data-selected"] = "app"
		return element.HTML("span")(attrs, antgo.Text("app"))
	}})
	if err != nil {
		t.Fatal(err)
	}
	provider, err := r.Ref("go:provider-spin@1")
	if err != nil {
		t.Fatal(err)
	}
	appRef, err := r.Ref("go:app-spin@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Contents: r, SpinIndicator: content.Use(appRef)})
	if err != nil {
		t.Fatal(err)
	}
	for _, tt := range []struct {
		name     string
		defaults *config.SpinConfig
		want     string
		dots     bool
	}{
		{name: "node-ref", defaults: &config.SpinConfig{Indicator: content.Use(provider)}, want: "provider"},
		{name: "node-null", defaults: &config.SpinConfig{Indicator: content.Null()}, want: "app"},
		{name: "empty-object", defaults: &config.SpinConfig{}, want: "app"},
		{name: "false", defaults: &config.SpinConfig{Indicator: content.Bool(false)}, dots: true},
		{name: "zero", defaults: &config.SpinConfig{Indicator: content.Number(0)}, dots: true},
		{name: "empty-text", defaults: &config.SpinConfig{Indicator: content.Text("")}, dots: true},
		{name: "fragment", defaults: &config.SpinConfig{EmptyIndicator: true}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			check := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				current, err := config.CurrentConfig(ctx)
				if err != nil {
					return err
				}
				v := current.Spin
				if v == nil || v.Indicator != tt.defaults.Indicator || v.EmptyIndicator != tt.defaults.EmptyIndicator {
					t.Fatal("Provider indicator readback changed")
				}
				return config.Provider(config.Props{Spin: v}, spin.New(spin.Props{ID: "roundtrip"})).Render(ctx, w)
			})
			page, err := app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Spin: tt.defaults}}, check)
			if err != nil {
				t.Fatal(err)
			}
			var out bytes.Buffer
			if err = page.Body().Render(t.Context(), &out); err != nil {
				t.Fatal(err)
			}
			if tt.want != "" && !strings.Contains(out.String(), `data-selected="`+tt.want+`"`) {
				t.Fatal("roundtrip selected wrong default")
			}
			if tt.want == "" && strings.Contains(out.String(), `data-selected=`) {
				t.Fatal("scalar/empty failed to block App")
			}
			if strings.Contains(out.String(), `data-antgo-spin-holder=`) != tt.dots {
				t.Fatal("wrong built-in vs empty/custom")
			}
		})
	}
}
func TestInvalidProviderSpinNodeOwnersStopBeforeChildren(t *testing.T) {
	roots, err := content.NewRegistry(content.Definition{Name: "go:root-spin@1", Root: element.HTML("span")})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := roots.Ref("go:root-spin@1")
	if err != nil {
		t.Fatal(err)
	}
	plain, err := content.NewRegistry(content.Definition{Name: "go:plain-spin@1", Content: templ.NopComponent})
	if err != nil {
		t.Fatal(err)
	}
	plainRef, err := plain.Ref("go:plain-spin@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Contents: roots})
	if err != nil {
		t.Fatal(err)
	}
	cases := []*config.SpinConfig{
		{Indicator: content.Use(ref), EmptyIndicator: true}, {Indicator: content.Null(), EmptyIndicator: true},
		{Indicator: content.View(templ.NopComponent)}, {Indicator: content.Builtin("empty.simple")}, {Indicator: content.Number(math.Inf(1))},
		{Indicator: content.Use(plainRef)},
	}
	for i, defaults := range cases {
		for _, root := range []bool{false, true} {
			calls := 0
			child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
			props := antgo.PageProps{}
			var body templ.Component = child
			if root {
				props.Config.Spin = defaults
				props.Head = child
			} else {
				body = config.Provider(config.Props{Spin: defaults}, child)
			}
			var out bytes.Buffer
			err := app.Document(props, body).Render(t.Context(), &out)
			if err == nil || calls != 0 || out.Len() != 0 {
				t.Fatalf("case%d root%v accepted or children ran: %v/%d/%d", i, root, err, calls, out.Len())
			}
		}
	}
	// A registered ordinary Content Ref cannot serve as a native root.
	plainApp, err := antgo.New(antgo.Options{Contents: plain})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = plainApp.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Spin: &config.SpinConfig{Indicator: content.Use(plainRef)}}}, spin.New(spin.Props{Spinning: option.Some(false)})); err == nil {
		t.Fatal("plain content acquired Root capability")
	}
}
