package config_test

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"testing"
)

func TestAffixDefaultsAndTargetContainerReplaceIndependently(t *testing.T) {
	for _, target := range []container.Ref{container.Ref{}, container.Window(), container.None(), container.Element("child")} {
		app, err := antgo.New(antgo.Options{})
		if err != nil {
			t.Fatal(err)
		}
		defaults := &config.AffixConfig{Class: "original", Style: semantic.Style{"padding": "7px"}}
		provider := config.Provider(config.Props{Affix: defaults, TargetContainer: container.Element("parent")}, config.Provider(config.Props{TargetContainer: target}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			actual, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			want := container.Element("parent")
			if target.IsSet() {
				want = target
			}
			if actual.TargetContainer != want || actual.Affix == nil || actual.Affix.Class != "original" || actual.Affix.Style["padding"] != "7px" {
				t.Fatalf("independent inheritance lost: %+v", actual)
			}
			return nil
		}), config.Provider(config.Props{Affix: &config.AffixConfig{}}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			actual, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if actual.Affix == nil || actual.Affix.Class != "" || len(actual.Affix.Style) != 0 || actual.TargetContainer != func() container.Ref {
				if target.IsSet() {
					return target
				}
				return container.Element("parent")
			}() {
				t.Fatal("Affix empty reset or independent TargetContainer inheritance lost", actual.Affix, actual.TargetContainer)
			}
			return nil
		}))))
		defaults.Class = "mutated"
		defaults.Style["padding"] = "100px"
		if _, err = app.Prepare(t.Context(), antgo.PageProps{}, provider); err != nil {
			t.Fatal(err)
		}
	}
}
