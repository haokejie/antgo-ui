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
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestTourProviderSnapshotsTwelvePartsAndReplacesWholeObject(t *testing.T) {
	parts := []string{"root", "cover", "close", "mask", "section", "footer", "actions", "indicator", "indicators", "header", "title", "description"}
	actual := slices.Clone(configuration.TourSemanticParts())
	slices.Sort(actual)
	expected := slices.Clone(parts)
	slices.Sort(expected)
	if !slices.Equal(actual, expected) {
		t.Fatal(actual)
	}
	for _, local := range []bool{false, true} {
		defaults := &config.TourConfig{Config: semantic.Config{Class: "provider-tour", Style: semantic.Style{"opacity": "0.7"}, ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}, CloseIcon: content.Bool(false)}
		for _, part := range parts {
			defaults.ClassNames[part], defaults.Styles[part] = "part-"+part, semantic.Style{"letter-spacing": "0.2px"}
		}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.Tour
			if v == nil || v.Class != "provider-tour" || v.Style["opacity"] != "0.7" || v.CloseIcon.Kind() != "bool" || v.CloseIcon.BoolValue() {
				t.Fatal(v)
			}
			for _, part := range parts {
				if v.ClassNames[part] != "part-"+part || v.Styles[part]["letter-spacing"] != "0.2px" {
					t.Fatal(part, v)
				}
			}
			v.Style["opacity"], v.ClassNames["mask"], v.Styles["section"]["letter-spacing"] = "0", "mutated", "1px"
			next, err := config.CurrentConfig(ctx)
			if err == nil && (next.Tour.Style["opacity"] != "0.7" || next.Tour.ClassNames["mask"] != "part-mask" || next.Tour.Styles["section"]["letter-spacing"] != "0.2px") {
				t.Fatal("CurrentConfig exposed stored Tour maps")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err == nil {
				v := current.Tour
				if v == nil || v.Class != "" || len(v.Style) != 0 || len(v.ClassNames) != 0 || len(v.Styles) != 0 || v.Resolve.IsSet() || v.CloseIcon.IsSet() {
					t.Fatal("empty Tour object inherited earlier fields", v)
				}
			}
			return err
		})
		var body templ.Component = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if err := read.Render(ctx, w); err != nil {
				return err
			}
			if err := config.Provider(config.Props{}, read).Render(ctx, w); err != nil {
				return err
			}
			return config.Provider(config.Props{Tour: &config.TourConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Tour: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Tour: defaults})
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
		defaults.Style["opacity"], defaults.ClassNames["mask"], defaults.Styles["section"]["letter-spacing"] = "1", "after construction", "2px"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestTourProviderPreservesCloseIconPresence(t *testing.T) {
	for _, icon := range []content.Node{{}, content.Null(), content.Bool(false), content.Bool(true), content.Text(""), content.Text("Dismiss")} {
		encoded, err := configuration.EncodeTour(&config.TourConfig{CloseIcon: icon})
		if err != nil {
			t.Fatal(err)
		}
		decoded, err := configuration.DecodeTour(encoded)
		if err != nil || !reflect.DeepEqual(decoded.CloseIcon, icon) {
			t.Fatal("Tour closeIcon presence changed", icon, decoded, err)
		}
	}
	if v, err := configuration.EncodeTour(nil); err != nil || v != nil {
		t.Fatal(v, err)
	}
	if v, err := configuration.DecodeTour(nil); err != nil || v != nil {
		t.Fatal(v, err)
	}
}

func TestTourProviderRejectsInvalidCapabilitiesBeforeBusiness(t *testing.T) {
	calls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:tour-defaults@1", Component: "Tour", Resolve: func(semantic.Info) semantic.Slots { calls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:tour-defaults@1")
	if err != nil {
		t.Fatal(err)
	}
	contentRegistry, err := content.NewRegistry(content.Definition{Name: "go:tour-close@1", Content: templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })})
	if err != nil {
		t.Fatal(err)
	}
	icon, err := contentRegistry.Ref("go:tour-close@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := contents.WithRegistry(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry), contentRegistry)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	valid := &config.TourConfig{Config: semantic.Config{Resolve: ref}, CloseIcon: content.Use(icon)}
	if err := config.Provider(config.Props{Tour: valid}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && (current.Tour.Resolve != ref || current.Tour.CloseIcon.Reference() != icon) {
			t.Fatal("valid Tour capabilities changed")
		}
		return err
	})).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongComponent, wrongRegistry, wrongIcon := ref, ref, icon
	wrongComponent.Component, wrongRegistry.Registry, wrongIcon.Registry = "Modal", strings.Repeat("0", 64), strings.Repeat("0", 64)
	for name, invalid := range map[string]*config.TourConfig{
		"wrong component":    {Config: semantic.Config{Resolve: wrongComponent}},
		"wrong registry":     {Config: semantic.Config{Resolve: wrongRegistry}},
		"unknown arrow part": {Config: semantic.Config{ClassNames: semantic.ClassNames{"arrow": "invalid"}}},
		"unknown popup part": {Config: semantic.Config{Styles: semantic.Styles{"popup": {"opacity": "0.7"}}}},
		"invalid style":      {Config: semantic.Config{Style: semantic.Style{"opacity": "0.7; color:red"}}},
		"unknown icon":       {CloseIcon: content.Use(wrongIcon)},
		"unregistered view":  {CloseIcon: content.View(templ.NopComponent)},
	} {
		t.Run(name, func(t *testing.T) {
			business := 0
			err := config.Provider(config.Props{Tour: invalid}, templ.ComponentFunc(func(context.Context, io.Writer) error { business++; return nil })).Render(ctx, io.Discard)
			if err == nil || business != 0 || calls != 0 {
				t.Fatal(err, business, calls)
			}
		})
	}
}
