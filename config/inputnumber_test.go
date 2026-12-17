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

func inputNumberConfigContext(t *testing.T, spec protocol.ConfigSpec, registry *semantic.Registry) context.Context {
	t.Helper()
	ctx := semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry)
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, spec)
	if err != nil {
		t.Fatal(err)
	}
	return ctx
}

func TestInputNumberProviderDefaultsSnapshotAndWholeObjectReplacement(t *testing.T) {
	for _, local := range []bool{false, true} {
		props := config.Props{Variant: config.Underlined, InputNumber: &config.InputNumberConfig{
			Variant: config.Filled,
			Config: semantic.Config{Class: "number-default", Style: semantic.Style{"width": "180px"},
				ClassNames: semantic.ClassNames{"root": "r", "prefix": "p", "suffix": "s", "input": "i", "actions": "a", "clear": "c"},
				Styles:     semantic.Styles{"actions": {"color": "red"}}},
		}}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.InputNumber
			if p == nil || p.Variant != config.Filled || current.Variant != config.Underlined || p.Class != "number-default" || p.Style["width"] != "180px" || p.Styles["actions"]["color"] != "red" {
				t.Fatal("InputNumber defaults changed", p)
			}
			for part, class := range map[string]string{"root": "r", "prefix": "p", "suffix": "s", "input": "i", "actions": "a", "clear": "c"} {
				if p.ClassNames[part] != class {
					t.Fatalf("InputNumber semantic part %s was lost", part)
				}
			}
			p.Variant, p.Class, p.Style["width"], p.ClassNames["input"], p.Styles["actions"]["color"] = config.Borderless, "changed", "1px", "changed", "blue"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.InputNumber.Variant != config.Filled || next.InputNumber.Class != "number-default" || next.InputNumber.Style["width"] != "180px" || next.InputNumber.ClassNames["input"] != "i" || next.InputNumber.Styles["actions"]["color"] != "red" {
				t.Fatal("CurrentConfig exposed mutable InputNumber defaults")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.InputNumber
			if p == nil || p.Variant != "" || p.Class != "" || p.Resolve.IsSet() || len(p.Style) != 0 || len(p.ClassNames) != 0 || len(p.Styles) != 0 || current.Variant != config.Underlined {
				t.Fatal("empty InputNumber object did not replace its inherited declaration", p)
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
			return config.Provider(config.Props{InputNumber: &config.InputNumberConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(props, body)
		} else {
			var err error
			spec, err = configuration.EncodeProps(props)
			if err != nil {
				t.Fatal(err)
			}
			encoded, err := protocol.Marshal("ConfigSpec", spec)
			if err != nil {
				t.Fatal(err)
			}
			spec, err = protocol.Decode[protocol.ConfigSpec]("ConfigSpec", encoded)
			if err != nil {
				t.Fatal(err)
			}
		}
		props.InputNumber.Variant, props.InputNumber.Class = config.Borderless, "changed after construction"
		props.InputNumber.Style["width"], props.InputNumber.ClassNames["input"], props.InputNumber.Styles["actions"]["color"] = "2px", "changed", "green"
		if err := body.Render(inputNumberConfigContext(t, spec, nil), io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestInputNumberProviderRejectsInvalidDefaultsBeforeContent(t *testing.T) {
	registry, err := semantic.NewRegistry(
		semantic.Definition{Name: "go:number-default@1", Component: "InputNumber", Resolve: func(semantic.Info) semantic.Slots {
			t.Fatal("Provider validation executed the resolver")
			return semantic.Slots{}
		}},
		semantic.Definition{Name: "go:input-default@1", Component: "Input", Resolve: func(semantic.Info) semantic.Slots { return semantic.Slots{} }},
	)
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:number-default@1")
	if err != nil {
		t.Fatal(err)
	}
	wrongComponent, err := registry.Ref("go:input-default@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := inputNumberConfigContext(t, protocol.ConfigSpec{}, registry)
	reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && current.InputNumber.Resolve != ref {
			t.Fatal("InputNumber resolver reference changed")
		}
		return err
	})
	if err := config.Provider(config.Props{InputNumber: &config.InputNumberConfig{Config: semantic.Config{Resolve: ref}}}, reader).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongRegistry := ref
	wrongRegistry.Registry = strings.Repeat("0", 64)
	for name, defaults := range map[string]*config.InputNumberConfig{
		"unknown part":    {Config: semantic.Config{ClassNames: semantic.ClassNames{"up": "invalid"}}},
		"unknown style":   {Config: semantic.Config{Styles: semantic.Styles{"button": {"color": "red"}}}},
		"invalid variant": {Variant: "solid"},
		"wrong component": {Config: semantic.Config{Resolve: wrongComponent}},
		"wrong registry":  {Config: semantic.Config{Resolve: wrongRegistry}},
	} {
		t.Run(name, func(t *testing.T) {
			calls := 0
			business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
			if err := config.Provider(config.Props{InputNumber: defaults}, business).Render(ctx, io.Discard); err == nil || calls != 0 {
				t.Fatal("invalid InputNumber defaults reached business content", err, calls)
			}
		})
	}
	invalid := protocol.ConfigSpec{InputNumber: &protocol.InputNumberDefaults{Variant: "solid"}}
	if _, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, invalid); err == nil {
		t.Fatal("root ConfigSpec accepted an invalid InputNumber variant")
	}
}
