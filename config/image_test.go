package config_test

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestImageProviderSnapshotsAllPartsAndReplacesWholeObjects(t *testing.T) {
	for _, local := range []bool{false, true} {
		defaults := &config.ImageConfig{Config: semantic.Config{Class: "provider-image", Style: semantic.Style{"width": "240px"}, ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}, Fallback: option.Some("fallback.svg"), Preview: &config.ImagePreviewConfig{CloseIcon: content.Text("Close"), Mask: config.ImageMaskConfig{Blur: option.Some(true), Closable: option.Some(false)}, ClassNames: semantic.ClassNames{"root": "declared-preview"}, Styles: semantic.Styles{"popup.mask": {"opacity": "0.3"}}}}
		parts := configuration.ImageSemanticParts()
		if len(parts) != 13 {
			t.Fatal("Image semantic vocabulary changed", parts)
		}
		for _, part := range parts {
			defaults.ClassNames[part] = "part-" + part
			defaults.Styles[part] = semantic.Style{"opacity": "0.7"}
		}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.Image
			if p == nil || p.Class != "provider-image" || p.Style["width"] != "240px" || p.Fallback.Or("") != "fallback.svg" || p.Preview == nil || p.Preview.CloseIcon.TextValue() != "Close" || p.Preview.ClassNames["root"] != "declared-preview" || p.Preview.Styles["popup.mask"]["opacity"] != "0.3" {
				t.Fatal("Image Provider values changed", p)
			}
			for _, part := range parts {
				if p.ClassNames[part] != "part-"+part || p.Styles[part]["opacity"] != "0.7" {
					t.Fatal("Image semantic declaration was lost", part)
				}
			}
			mask, ok := p.Preview.Mask.(config.ImageMaskConfig)
			if !ok || !mask.Blur.Or(false) || mask.Closable.Or(true) {
				t.Fatal("Image preview mask lost optional values", p.Preview.Mask)
			}
			p.Class, p.Style["width"], p.ClassNames["cover"], p.Styles["placeholder.progress.rail"]["opacity"] = "changed", "1px", "changed", "0"
			p.Preview.ClassNames["root"], p.Preview.Styles["popup.mask"]["opacity"] = "changed", "1"
			next, err := config.CurrentConfig(ctx)
			if err == nil && (next.Image.Class != "provider-image" || next.Image.Style["width"] != "240px" || next.Image.ClassNames["cover"] != "part-cover" || next.Image.Styles["placeholder.progress.rail"]["opacity"] != "0.7" || next.Image.Preview.ClassNames["root"] != "declared-preview" || next.Image.Preview.Styles["popup.mask"]["opacity"] != "0.3") {
				t.Fatal("CurrentConfig exposed mutable Image maps")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			p := current.Image
			if p == nil || p.Class != "" || len(p.Style) != 0 || len(p.ClassNames) != 0 || len(p.Styles) != 0 || p.Resolve.IsSet() || p.Fallback.IsSet() || p.Preview != nil {
				t.Fatal("empty Image object did not replace inherited values", p)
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
			return config.Provider(config.Props{Image: &config.ImageConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Image: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Image: defaults})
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
		defaults.Style["width"], defaults.ClassNames["cover"], defaults.Styles["placeholder.progress.rail"]["opacity"] = "2px", "after construction", "0"
		defaults.Preview.ClassNames["root"], defaults.Preview.Styles["popup.mask"]["opacity"] = "after construction", "1"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
	nullish, err := configuration.EncodeImage(&config.ImageConfig{Fallback: option.Null[string]()})
	if err != nil || nullish.Fallback != nil {
		t.Fatal("nullish fallback became an explicit empty URL", nullish, err)
	}
}

func TestImageProviderRejectsInvalidReferencesAndPartsBeforeBusiness(t *testing.T) {
	resolverCalls, contentCalls := 0, 0
	semantics, err := semantic.NewRegistry(semantic.Definition{Name: "go:image-defaults@1", Component: "Image", Resolve: func(semantic.Info) semantic.Slots { resolverCalls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	resolver, err := semantics.Ref("go:image-defaults@1")
	if err != nil {
		t.Fatal(err)
	}
	registry, err := content.NewRegistry(content.Definition{Name: "go:image-close@1", Content: templ.ComponentFunc(func(context.Context, io.Writer) error { contentCalls++; return nil })})
	if err != nil {
		t.Fatal(err)
	}
	closeRef, err := registry.Ref("go:image-close@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := contents.WithRegistry(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), semantics), registry)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	valid := &config.ImageConfig{Config: semantic.Config{Resolve: resolver}, Preview: &config.ImagePreviewConfig{CloseIcon: content.Use(closeRef)}}
	if err := config.Provider(config.Props{Image: valid}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && (current.Image.Resolve != resolver || current.Image.Preview.CloseIcon.Reference() != closeRef) {
			t.Fatal("valid Image references changed")
		}
		return err
	})).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongComponent, wrongResolver, wrongContent := resolver, resolver, closeRef
	wrongComponent.Component = "Typography"
	wrongResolver.Registry, wrongContent.Registry = strings.Repeat("0", 64), strings.Repeat("0", 64)
	for name, invalid := range map[string]*config.ImageConfig{
		"wrong component": {Config: semantic.Config{Resolve: wrongComponent}},
		"wrong registry":  {Config: semantic.Config{Resolve: wrongResolver}},
		"unknown part":    {Config: semantic.Config{ClassNames: semantic.ClassNames{"placeholder.progress.track": "invalid"}}},
		"unknown preview": {Preview: &config.ImagePreviewConfig{Styles: semantic.Styles{"popup.image": {"opacity": "0.7"}}}},
		"unknown content": {Preview: &config.ImagePreviewConfig{CloseIcon: content.Use(wrongContent)}},
		"unregistered Go": {Preview: &config.ImagePreviewConfig{CloseIcon: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { contentCalls++; return nil }))}},
	} {
		t.Run(name, func(t *testing.T) {
			businessCalls := 0
			err := config.Provider(config.Props{Image: invalid}, templ.ComponentFunc(func(context.Context, io.Writer) error { businessCalls++; return nil })).Render(ctx, io.Discard)
			if err == nil || businessCalls != 0 || resolverCalls != 0 || contentCalls != 0 {
				t.Fatal("invalid Provider reached business or resolved registered content", err, businessCalls, resolverCalls, contentCalls)
			}
		})
	}
}
