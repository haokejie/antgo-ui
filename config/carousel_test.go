package config_test

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"testing"

	"github.com/a-h/templ"
)

func TestCarouselProviderStyleInheritanceAndIsolation(t *testing.T) {
	for _, local := range []bool{false, true} {
		defaults := &config.CarouselConfig{Class: "provider-carousel", Style: semantic.Style{"max-width": "320px"}}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Carousel == nil || current.Carousel.Class != "provider-carousel" || current.Carousel.Style["max-width"] != "320px" {
				t.Fatal("Carousel defaults lost", current.Carousel)
			}
			current.Carousel.Style["max-width"] = "1px"
			next, err := config.CurrentConfig(ctx)
			if err == nil && next.Carousel.Style["max-width"] != "320px" {
				t.Fatal("CurrentConfig exposed the stored Carousel style")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err == nil && (current.Carousel == nil || current.Carousel.Class != "" || len(current.Carousel.Style) != 0) {
				t.Fatal("empty Carousel object inherited earlier fields", current.Carousel)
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
			return config.Provider(config.Props{Carousel: &config.CarouselConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Carousel: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Carousel: defaults})
			if err != nil {
				t.Fatal(err)
			}
			spec = encoded
		}
		defaults.Class, defaults.Style["max-width"] = "mutated", "1px"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestCarouselProviderRejectsInvalidStyleBeforeRendering(t *testing.T) {
	called := false
	body := config.Provider(config.Props{Carousel: &config.CarouselConfig{Style: semantic.Style{"bad property": "red"}}}, templ.ComponentFunc(func(context.Context, io.Writer) error {
		called = true
		return nil
	}))
	ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	if err := body.Render(ctx, io.Discard); err == nil || called {
		t.Fatal("invalid Carousel CSS reached business content", err, called)
	}
}
