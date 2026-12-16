package config_test

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestSliderProviderDefaultsSnapshotAndReplacement(t *testing.T) {
	for _, local := range []bool{false, true} {
		defaults := &semantic.Config{Class: "slider-provider", Style: semantic.Style{"width": "240px"},
			ClassNames: semantic.ClassNames{"root": "r", "tracks": "ts", "track": "t", "rail": "r", "handle": "h"},
			Styles:     semantic.Styles{"tracks": {"opacity": "0.7"}, "handle": {"color": "red"}}}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.Slider
			if p == nil || p.Class != "slider-provider" || p.Style["width"] != "240px" || p.Styles["tracks"]["opacity"] != "0.7" || p.Styles["handle"]["color"] != "red" {
				t.Fatal("Slider defaults changed", p)
			}
			for part, class := range map[string]string{"root": "r", "tracks": "ts", "track": "t", "rail": "r", "handle": "h"} {
				if p.ClassNames[part] != class {
					t.Fatalf("Slider semantic part %s was lost", part)
				}
			}
			p.Class, p.Style["width"], p.ClassNames["handle"], p.Styles["tracks"]["opacity"] = "changed", "1px", "changed", "0"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.Slider.Class != "slider-provider" || next.Slider.Style["width"] != "240px" || next.Slider.ClassNames["handle"] != "h" || next.Slider.Styles["tracks"]["opacity"] != "0.7" {
				t.Fatal("CurrentConfig exposed mutable Slider defaults")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.Slider
			if p == nil || p.Class != "" || p.Resolve.IsSet() || len(p.Style) != 0 || len(p.ClassNames) != 0 || len(p.Styles) != 0 {
				t.Fatal("empty Slider object did not replace inherited defaults", p)
			}
			return nil
		})
		var body templ.Component = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if err := read.Render(ctx, w); err != nil {
				return err
			}
			if err := config.Provider(config.Props{}, read).Render(ctx, w); err != nil {
				return err
			}
			return config.Provider(config.Props{Slider: &semantic.Config{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Slider: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Slider: defaults})
			if err != nil {
				t.Fatal(err)
			}
			raw, err := protocol.Marshal("ConfigSpec", encoded)
			if err != nil {
				t.Fatal(err)
			}
			spec, err = protocol.Decode[protocol.ConfigSpec]("ConfigSpec", raw)
			if err != nil {
				t.Fatal(err)
			}
		}
		defaults.Class, defaults.Style["width"], defaults.ClassNames["handle"], defaults.Styles["tracks"]["opacity"] = "after construction", "2px", "after construction", "1"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestSliderProviderValidatesSemanticPartsAndReferencesBeforeContent(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:slider-default@1", Component: "Slider", Resolve: func(semantic.Info) semantic.Slots {
		t.Fatal("Provider validation executed the Slider resolver")
		return semantic.Slots{}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:slider-default@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx, _, err := configuration.Initialize(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && current.Slider.Resolve != ref {
			t.Fatal("Slider resolver reference changed")
		}
		return err
	})
	if err := config.Provider(config.Props{Slider: &semantic.Config{Resolve: ref}}, read).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongRegistry, wrongComponent := ref, ref
	wrongRegistry.Registry = strings.Repeat("0", 64)
	wrongComponent.Component = "InputNumber"
	for name, defaults := range map[string]*semantic.Config{
		"unknown part":    {ClassNames: semantic.ClassNames{"dot": "invalid"}},
		"unknown style":   {Styles: semantic.Styles{"tooltip": {"color": "red"}}},
		"wrong registry":  {Resolve: wrongRegistry},
		"wrong component": {Resolve: wrongComponent},
	} {
		t.Run(name, func(t *testing.T) {
			calls := 0
			business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
			if err := config.Provider(config.Props{Slider: defaults}, business).Render(ctx, io.Discard); err == nil || calls != 0 {
				t.Fatal("invalid Slider defaults reached business content", err, calls)
			}
		})
	}
}
