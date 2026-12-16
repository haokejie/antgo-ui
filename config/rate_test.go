package config_test

import (
	"context"
	"io"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/semantic"
)

func TestRateProviderClassStyleInheritanceAndSnapshot(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, local := range []bool{false, true} {
		original := config.Props{Rate: &semantic.Config{Class: "rate-provider", Style: semantic.Style{"letter-spacing": "2px"}}}
		reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Rate == nil || current.Rate.Class != "rate-provider" || current.Rate.Style["letter-spacing"] != "2px" {
				t.Fatal("Rate defaults were lost or changed")
			}
			current.Rate.Class, current.Rate.Style["letter-spacing"] = "changed", "99px"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.Rate.Class != "rate-provider" || next.Rate.Style["letter-spacing"] != "2px" {
				t.Fatal("mutable Rate defaults escaped their request snapshot")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Rate == nil || current.Rate.Class != "" || len(current.Rate.Style) != 0 {
				t.Fatal("empty Rate object did not replace inherited defaults")
			}
			return nil
		})
		body := antgo.Group(reader, config.Provider(config.Props{Rate: &semantic.Config{}}, empty))
		page := antgo.PageProps{Config: original}
		if local {
			page.Config = config.Props{}
			body = config.Provider(original, body)
			original.Rate.Style["letter-spacing"] = "changed after construction"
		}
		if _, err = app.Prepare(t.Context(), page, body); err != nil {
			t.Fatal(err)
		}
	}
}

func TestRateProviderRejectsSemanticCapabilitiesBeforeBusinessRendering(t *testing.T) {
	resolverCalls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:rate-provider@1", Component: "Rate", Resolve: func(semantic.Info) semantic.Slots { resolverCalls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:rate-provider@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Semantics: registry})
	if err != nil {
		t.Fatal(err)
	}
	for _, defaults := range []*semantic.Config{
		{ClassNames: semantic.ClassNames{"root": "forbidden"}},
		{Styles: semantic.Styles{"root": {"color": "red"}}},
		{Resolve: ref},
	} {
		calls := 0
		business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
		if _, err = app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Rate: defaults}, Head: business}, business); err == nil || calls != 0 || resolverCalls != 0 {
			t.Fatal("unsupported Rate Provider capability reached business code", err, calls, resolverCalls)
		}
	}
}
