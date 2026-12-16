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

func TestMasonryProviderDefaultsSnapshotAndReplacement(t *testing.T) {
	for _, local := range []bool{false, true} {
		defaults := &semantic.Config{Class: "masonry-provider", Style: semantic.Style{"width": "240px"},
			ClassNames: semantic.ClassNames{"root": "masonry-root", "item": "masonry-item"},
			Styles:     semantic.Styles{"root": {"padding": "3px"}, "item": {"opacity": "0.7"}}}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.Masonry
			if p == nil || p.Class != "masonry-provider" || p.Style["width"] != "240px" || p.Styles["item"]["opacity"] != "0.7" || p.Styles["root"]["padding"] != "3px" {
				t.Fatal("Masonry defaults changed", p)
			}
			for part, class := range map[string]string{"root": "masonry-root", "item": "masonry-item"} {
				if p.ClassNames[part] != class {
					t.Fatalf("Masonry semantic part %s was lost", part)
				}
			}
			p.Class, p.Style["width"], p.ClassNames["item"], p.Styles["item"]["opacity"] = "changed", "1px", "changed", "0"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.Masonry.Class != "masonry-provider" || next.Masonry.Style["width"] != "240px" || next.Masonry.ClassNames["item"] != "masonry-item" || next.Masonry.Styles["item"]["opacity"] != "0.7" {
				t.Fatal("CurrentConfig exposed mutable Masonry defaults")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.Masonry
			if p == nil || p.Class != "" || p.Resolve.IsSet() || len(p.Style) != 0 || len(p.ClassNames) != 0 || len(p.Styles) != 0 {
				t.Fatal("empty Masonry object did not replace inherited defaults", p)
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
			return config.Provider(config.Props{Masonry: &semantic.Config{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Masonry: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Masonry: defaults})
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
		defaults.Class, defaults.Style["width"], defaults.ClassNames["item"], defaults.Styles["item"]["opacity"] = "after construction", "2px", "after construction", "1"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestMasonryProviderValidatesSemanticPartsAndReferencesBeforeContent(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:masonry-default@1", Component: "Masonry", Resolve: func(semantic.Info) semantic.Slots {
		t.Fatal("Provider validation executed the Masonry resolver")
		return semantic.Slots{}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:masonry-default@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx, _, err := configuration.Initialize(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && current.Masonry.Resolve != ref {
			t.Fatal("Masonry resolver reference changed")
		}
		return err
	})
	if err := config.Provider(config.Props{Masonry: &semantic.Config{Resolve: ref}}, read).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongRegistry, wrongComponent := ref, ref
	wrongRegistry.Registry = strings.Repeat("0", 64)
	wrongComponent.Component = "Tree"
	for name, defaults := range map[string]*semantic.Config{
		"unknown part":    {ClassNames: semantic.ClassNames{"dot": "invalid"}},
		"unknown style":   {Styles: semantic.Styles{"tooltip": {"color": "red"}}},
		"wrong registry":  {Resolve: wrongRegistry},
		"wrong component": {Resolve: wrongComponent},
	} {
		t.Run(name, func(t *testing.T) {
			calls := 0
			business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
			if err := config.Provider(config.Props{Masonry: defaults}, business).Render(ctx, io.Discard); err == nil || calls != 0 {
				t.Fatal("invalid Masonry defaults reached business content", err, calls)
			}
		})
	}
}
