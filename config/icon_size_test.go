package config_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/mentions"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"
)

func TestIconPrefixAndSizeInheritanceAndThemeIndependence(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	check := func(prefix string, size config.Size) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.IconPrefixCls != prefix || current.ComponentSize != size {
				t.Fatalf("unexpected current %+v", current)
			}
			current.IconPrefixCls = "changed"
			again, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if again.IconPrefixCls != prefix {
				t.Fatal("CurrentConfig changed authority")
			}
			return nil
		})
	}
	body := antgo.Group(check("root", config.Medium), config.Provider(config.Props{ID: "child", IconPrefixCls: "child", ComponentSize: config.Middle}, check("child", config.Middle), config.Provider(config.Props{ID: "independent", Theme: &theme.Config{Inherit: option.Some(false)}}, check("child", config.Middle)), config.Provider(config.Props{ID: "empty", IconPrefixCls: ""}, check("child", config.Middle))), switcher.New(switcher.Props{ID: "loading", Loading: true}))
	var html bytes.Buffer
	if err = app.Document(antgo.PageProps{Config: config.Props{IconPrefixCls: "root", ComponentSize: config.Medium}}, body).Render(context.Background(), &html); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(html.String(), `class="root root-loading root-spin ant-switch-loading-icon"`) {
		t.Fatal("icon root setting missing")
	}
}
func TestInvalidIconPrefixFailsBeforeChildren(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, prefix := range []string{"bad prefix", "bad\nicon", "bad\x00icon", string([]byte{255})} {
		called := false
		child := templ.ComponentFunc(func(context.Context, io.Writer) error { called = true; return nil })
		if _, err = app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{IconPrefixCls: prefix}}, child); err == nil {
			t.Fatalf("accepted root prefix %q", prefix)
		}
		if _, err = app.Prepare(context.Background(), antgo.PageProps{}, config.Provider(config.Props{ID: "invalid", IconPrefixCls: prefix}, child)); err == nil {
			t.Fatalf("accepted Provider prefix %q", prefix)
		}
		if called {
			t.Fatal("invalid prefix reached children")
		}
	}
}
func TestExplicitMediumAndLegacyMiddleAreAcceptedByCurrentControls(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, size := range []string{"medium", "middle"} {
		for _, control := range []templ.Component{
			switcher.New(switcher.Props{Size: switcher.Size(size)}),
			button.New(button.Props{Size: button.Size(size)}),
			input.New(input.Props{Size: size}),
			mentions.New(mentions.Props{Size: config.Size(size)}),
			pagination.New(pagination.Props{Size: config.Size(size), Total: 10}),
		} {
			if _, err = app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{ComponentSize: config.Size(size)}}, control); err != nil {
				t.Fatalf("%s: %v", size, err)
			}
		}
	}
	var current config.Size
	if _, err = app.Prepare(context.Background(), antgo.PageProps{}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		v, e := config.CurrentConfig(ctx)
		current = v.ComponentSize
		return e
	})); err != nil {
		t.Fatal(err)
	}
	if current != "" {
		t.Fatalf("unspecified size became %q", current)
	}
}
