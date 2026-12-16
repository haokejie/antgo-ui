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
	"testing"

	"github.com/a-h/templ"
)

func TestListProviderSnapshotInheritanceAndWholeReplacement(t *testing.T) {
	for _, local := range []bool{false, true} {
		defaults := &config.ListConfig{Class: "list-provider", Style: semantic.Style{"width": "240px"}, Item: &semantic.Config{
			ClassNames: semantic.ClassNames{"actions": "list-actions", "extra": "list-extra"},
			Styles:     semantic.Styles{"actions": {"opacity": "0.7"}, "extra": {"color": "blue"}},
		}}
		reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.List
			if p == nil || p.Class != "list-provider" || p.Style["width"] != "240px" || p.Item == nil || p.Item.ClassNames["actions"] != "list-actions" || p.Item.ClassNames["extra"] != "list-extra" || p.Item.Styles["actions"]["opacity"] != "0.7" || p.Item.Styles["extra"]["color"] != "blue" {
				t.Fatal("List root/item defaults changed or were lost", p)
			}
			p.Class, p.Style["width"] = "mutated", "1px"
			p.Item.ClassNames["actions"], p.Item.Styles["extra"]["color"] = "mutated", "red"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.List.Class != "list-provider" || next.List.Style["width"] != "240px" || next.List.Item.ClassNames["actions"] != "list-actions" || next.List.Item.Styles["extra"]["color"] != "blue" {
				t.Fatal("CurrentConfig exposed mutable List root or nested Item defaults")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.List
			if p == nil || p.Class != "" || len(p.Style) != 0 || p.Item != nil {
				t.Fatal("empty List object did not replace all inherited defaults", p)
			}
			return nil
		})
		emptyItem := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.List
			if p == nil || p.Class != "" || len(p.Style) != 0 || p.Item == nil || len(p.Item.ClassNames) != 0 || len(p.Item.Styles) != 0 || p.Item.Resolve.IsSet() {
				t.Fatal("explicit empty Item retained inherited root or Item declarations", p)
			}
			return nil
		})
		body := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if err := reader.Render(ctx, w); err != nil {
				return err
			}
			if err := config.Provider(config.Props{}, reader).Render(ctx, w); err != nil {
				return err
			}
			if err := config.Provider(config.Props{List: &config.ListConfig{}}, empty).Render(ctx, w); err != nil {
				return err
			}
			return config.Provider(config.Props{List: &config.ListConfig{Item: &semantic.Config{}}}, emptyItem).Render(ctx, w)
		})
		var content templ.Component = body
		spec := protocol.ConfigSpec{}
		if local {
			content = config.Provider(config.Props{List: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{List: defaults})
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
		defaults.Class, defaults.Style["width"] = "after construction", "2px"
		defaults.Item.ClassNames["actions"], defaults.Item.Styles["extra"]["color"] = "after construction", "green"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := content.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestListProviderRejectsUnsupportedItemSemanticsBeforeContent(t *testing.T) {
	resolverCalls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:list-item-forbidden@1", Component: "Button", Resolve: func(semantic.Info) semantic.Slots {
		resolverCalls++
		return semantic.Slots{}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:list-item-forbidden@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx, _, err := configuration.Initialize(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	for name, item := range map[string]*semantic.Config{
		"class":         {Class: "unsupported"},
		"style":         {Style: semantic.Style{"color": "red"}},
		"resolver":      {Resolve: ref},
		"unknown part":  {ClassNames: semantic.ClassNames{"root": "unsupported"}},
		"unknown style": {Styles: semantic.Styles{"title": {"color": "red"}}},
	} {
		t.Run(name, func(t *testing.T) {
			calls := 0
			business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
			if err := config.Provider(config.Props{List: &config.ListConfig{Item: item}}, business).Render(ctx, io.Discard); err == nil || calls != 0 || resolverCalls != 0 {
				t.Fatal("unsupported List.Item semantics reached business content", err, calls, resolverCalls)
			}
		})
	}
}
