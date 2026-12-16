package config_test

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"testing"

	"github.com/a-h/templ"
)

func TestDrawerDefaultsPreserveUnionValuesAndAttributeOwnership(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	props := config.Props{Drawer: &config.DrawerConfig{
		Mask:      config.DrawerMaskConfig{Enabled: option.Some(false), Closable: option.Some(false)},
		Closable:  config.DrawerClosableConfig{Placement: "end", Disabled: option.Some(false), Attrs: templ.Attributes{"aria-label": "关闭详情", "data-order": 0}},
		Focusable: &config.DrawerFocusableConfig{Trap: option.Some(false)},
	}}
	reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		p := current.Drawer
		mask, ok := p.Mask.(config.DrawerMaskConfig)
		if !ok || mask.Enabled.Or(true) || mask.Closable.Or(true) || p.Focusable.Trap.Or(true) {
			t.Fatal("lost explicit false defaults")
		}
		close, ok := p.Closable.(config.DrawerClosableConfig)
		if !ok || close.Placement != "end" || close.Disabled.Or(true) || close.Attrs["aria-label"] != "关闭详情" || close.Attrs["data-order"] != float64(0) {
			t.Fatalf("lost close attributes: %#v", p.Closable)
		}
		close.Attrs["aria-label"] = "mutated"
		next, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if next.Drawer.Closable.(config.DrawerClosableConfig).Attrs["aria-label"] != "关闭详情" {
			t.Fatal("attributes share returned mutable state")
		}
		return nil
	})
	empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if current.Drawer == nil || current.Drawer.Mask != nil || current.Drawer.Closable != nil || current.Drawer.Focusable != nil {
			t.Fatal("empty object did not replace inherited defaults")
		}
		return nil
	})
	boolean := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if current.Drawer.Mask != false || current.Drawer.Closable != false {
			t.Fatal("boolean union changed shape")
		}
		return nil
	})
	body := config.Provider(props, antgo.Group(reader,
		config.Provider(config.Props{Drawer: &config.DrawerConfig{}}, empty),
		config.Provider(config.Props{Drawer: &config.DrawerConfig{Mask: false, Closable: false}}, boolean)))
	props.Drawer.Closable.(config.DrawerClosableConfig).Attrs["aria-label"] = "changed after construction"
	if _, err = app.Prepare(t.Context(), antgo.PageProps{}, body); err != nil {
		t.Fatal(err)
	}
}
