package config_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"regexp"
	"testing"
)

func TestRootProgressDefaultsAreImmutableAndProviderReplacesWholeObject(t *testing.T) {
	app, e := antgo.New(antgo.Options{})
	if e != nil {
		t.Fatal(e)
	}
	for _, local := range []bool{false, true} {
		original := &semantic.Config{Class: "root-progress-class", Styles: semantic.Styles{"indicator": {"color": "#123456"}}}
		check := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			current, e := config.CurrentConfig(ctx)
			if e != nil {
				return e
			}
			if current.Progress == nil || current.Progress.Class != "root-progress-class" || current.Progress.Styles["indicator"]["color"] != "#123456" {
				t.Fatal(current.Progress)
			}
			current.Progress.Styles["indicator"]["color"] = "red"
			next, e := config.CurrentConfig(ctx)
			if e != nil {
				return e
			}
			if next.Progress.Styles["indicator"]["color"] != "#123456" {
				t.Fatal("mutable Progress defaults")
			}
			return progress.New(progress.Props{ID: "root-progress"}).Render(ctx, w)
		})
		body := antgo.Group(check, config.Provider(config.Props{Progress: &semantic.Config{}}, progress.New(progress.Props{ID: "clear-progress"})))
		page := antgo.PageProps{Config: config.Props{Progress: original}}
		if local {
			page.Config = config.Props{}
			body = config.Provider(config.Props{Progress: original}, body)
			original.Class = "changed after Provider construction"
			original.Styles["indicator"]["color"] = "blue"
		}
		prepared, e := app.Prepare(t.Context(), page, body)
		if e != nil {
			t.Fatal(e)
		}
		var out bytes.Buffer
		if e = prepared.Body().Render(t.Context(), &out); e != nil {
			t.Fatal(e)
		}
		if n := len(regexp.MustCompile(`(?:^| )class="[^"\n]*root-progress-class`).FindAllString(out.String(), -1)); n != 1 {
			t.Fatalf("actual class owners %d", n)
		}
	}
}
