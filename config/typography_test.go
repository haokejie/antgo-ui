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

func TestTypographyProviderDefaultsSnapshotAndReplacement(t *testing.T) {
	for _, local := range []bool{false, true} {
		defaults := &semantic.Config{Class: "typography-provider", Style: semantic.Style{"width": "240px"},
			ClassNames: semantic.ClassNames{"root": "typography-root", "actions": "typography-actions", "action": "typography-action", "textarea": "typography-textarea"},
			Styles:     semantic.Styles{"root": {"padding": "3px"}, "actions": {"display": "inline"}, "action": {"color": "blue"}, "textarea": {"letter-spacing": "1px"}}}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.Typography
			if p == nil || p.Class != "typography-provider" || p.Style["width"] != "240px" || p.Styles["textarea"]["letter-spacing"] != "1px" || p.Styles["actions"]["display"] != "inline" || p.Styles["action"]["color"] != "blue" || p.Styles["root"]["padding"] != "3px" {
				t.Fatal("Typography defaults changed", p)
			}
			for part, class := range map[string]string{"root": "typography-root", "actions": "typography-actions", "action": "typography-action", "textarea": "typography-textarea"} {
				if p.ClassNames[part] != class {
					t.Fatalf("Typography semantic part %s was lost", part)
				}
			}
			p.Class, p.Style["width"], p.ClassNames["textarea"], p.Styles["textarea"]["letter-spacing"] = "changed", "1px", "changed", "0"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.Typography.Class != "typography-provider" || next.Typography.Style["width"] != "240px" || next.Typography.ClassNames["textarea"] != "typography-textarea" || next.Typography.Styles["textarea"]["letter-spacing"] != "1px" {
				t.Fatal("CurrentConfig exposed mutable Typography defaults")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.Typography
			if p == nil || p.Class != "" || p.Resolve.IsSet() || len(p.Style) != 0 || len(p.ClassNames) != 0 || len(p.Styles) != 0 {
				t.Fatal("empty Typography object did not replace inherited defaults", p)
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
			return config.Provider(config.Props{Typography: &semantic.Config{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Typography: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Typography: defaults})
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
		defaults.Class, defaults.Style["width"], defaults.ClassNames["textarea"], defaults.Styles["textarea"]["letter-spacing"] = "after construction", "2px", "after construction", "1"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestTypographyProviderValidatesSemanticPartsAndReferencesBeforeContent(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:typography-default@1", Component: "Typography", Resolve: func(semantic.Info) semantic.Slots {
		t.Fatal("Provider validation executed the Typography resolver")
		return semantic.Slots{}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:typography-default@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx, _, err := configuration.Initialize(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && current.Typography.Resolve != ref {
			t.Fatal("Typography resolver reference changed")
		}
		return err
	})
	if err := config.Provider(config.Props{Typography: &semantic.Config{Resolve: ref}}, read).Render(ctx, io.Discard); err != nil {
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
			if err := config.Provider(config.Props{Typography: defaults}, business).Render(ctx, io.Discard); err == nil || calls != 0 {
				t.Fatal("invalid Typography defaults reached business content", err, calls)
			}
		})
	}
}
