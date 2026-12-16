package config_test

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/wave"
	"io"
	"testing"
)

func TestWaveWholeObjectInheritanceAndDetachedSnapshots(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	original := wave.Config{Disabled: true, TriggerType: wave.PointerDown, ShowEffect: &wave.Effect{Layers: []wave.Layer{{Style: semantic.Style{"color": "red"}, Styles: map[string]expr.Expression{"width": wave.Pixels(wave.Node("width"))}}}}}
	check := func(disabled bool, trigger wave.Trigger, effect bool) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.Wave
			if v == nil || v.Disabled != disabled || v.TriggerType != trigger || (v.ShowEffect != nil) != effect {
				t.Fatalf("unexpected config %+v", v)
			}
			if effect {
				v.ShowEffect.Layers[0].Style["color"] = "blue"
				v.ShowEffect.Layers[0].Styles["width"] = expr.Literal("7px")
				again, err := config.CurrentConfig(ctx)
				if err != nil {
					return err
				}
				if again.Wave.ShowEffect.Layers[0].Style["color"] != "red" {
					t.Fatal("CurrentConfig mutated authority")
				}
			}
			return nil
		})
	}
	provider := config.Provider(config.Props{ID: "wave-parent", Wave: &original}, check(true, wave.PointerDown, true), config.Provider(config.Props{ID: "inherit"}, check(true, wave.PointerDown, true)), config.Provider(config.Props{ID: "empty", Wave: &wave.Config{}}, check(false, wave.Click, false)), config.Provider(config.Props{ID: "partial", Wave: &wave.Config{TriggerType: wave.MouseUp}}, check(false, wave.MouseUp, false)))
	original.Disabled = false
	original.ShowEffect.Layers[0].Style["color"] = "green"
	if err = app.Document(antgo.PageProps{}, provider).Render(context.Background(), io.Discard); err != nil {
		t.Fatal(err)
	}
}
func TestBadWaveRejectedBeforeChildren(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	called := false
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { called = true; return nil })
	invalid := &wave.Config{TriggerType: "invalid"}
	for _, tree := range []templ.Component{app.Document(antgo.PageProps{Config: config.Props{Wave: invalid}}, child), app.Document(antgo.PageProps{}, config.Provider(config.Props{ID: "bad-wave", Wave: invalid}, child))} {
		if err = tree.Render(context.Background(), io.Discard); err == nil {
			t.Fatal("accepted invalid Wave")
		}
		if called {
			t.Fatal("ran children before validation")
		}
	}
}
