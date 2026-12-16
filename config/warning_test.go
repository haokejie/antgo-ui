package config_test

import (
	"bytes"
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"strings"
	"sync"
	"testing"

	"github.com/a-h/templ"
)

func TestDevelopmentWarningProductionAndRequestIsolation(t *testing.T) {
	for _, development := range []bool{false, true} {
		t.Run(fmt.Sprint(development), func(t *testing.T) {
			var mu sync.Mutex
			var got []antgo.Warning
			app, err := antgo.New(antgo.Options{Development: development, WarningHandler: func(w antgo.Warning) { mu.Lock(); defer mu.Unlock(); got = append(got, w) }})
			if err != nil {
				t.Fatal(err)
			}
			body := antgo.Group(switcher.New(switcher.Props{Size: switcher.Default}), switcher.New(switcher.Props{Size: switcher.Default}), switcher.New(switcher.Props{Size: switcher.Middle}))
			var group sync.WaitGroup
			for range 3 {
				group.Go(func() {
					var out bytes.Buffer
					if err := app.Document(antgo.PageProps{}, body).Render(context.Background(), &out); err != nil {
						t.Error(err)
					}
					has := strings.Contains(html.UnescapeString(out.String()), `"warnings":[`)
					if has != development {
						t.Errorf("warning payload development=%v", development)
					}
				})
			}
			group.Wait()
			count := 0
			if development {
				count = 3
			}
			if len(got) != count {
				t.Fatalf("got %d expected %d: %+v", len(got), count, got)
			}
			for _, w := range got {
				if w.Level != "error" || w.Component != "Switch" || w.Message != `[antgo: Switch] `+"`size=\"default\"` is deprecated. Please use `size=\"medium\"` instead." {
					t.Fatalf("bad warning %+v", w)
				}
			}
		})
	}
}
func TestWarningWholeObjectInheritanceAndSuccessfulRenderBoundary(t *testing.T) {
	var got []antgo.Warning
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(w antgo.Warning) { got = append(got, w) }})
	if err != nil {
		t.Fatal(err)
	}
	check := func(strict option.Value[bool]) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			first, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if first.Warning == nil || first.Warning.Strict != strict {
				return fmt.Errorf("unexpected warning: %+v", first.Warning)
			}
			first.Warning.Strict = option.Some(true)
			second, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if second.Warning.Strict != strict {
				return fmt.Errorf("CurrentConfig exposes mutable authority")
			}
			return nil
		})
	}
	child := func() templ.Component { return switcher.New(switcher.Props{Size: switcher.Default}) }
	body := config.Provider(config.Props{ID: "outer", Warning: &config.WarningConfig{Strict: option.Some(false)}}, check(option.Some(false)), child(),
		config.Provider(config.Props{ID: "inherit", Theme: &theme.Config{Inherit: option.Some(false)}}, check(option.Some(false)), child()),
		config.Provider(config.Props{ID: "reset", Warning: &config.WarningConfig{}}, check(option.Value[bool]{}), child()),
		config.Provider(config.Props{ID: "true", Warning: &config.WarningConfig{Strict: option.Some(true)}}, check(option.Some(true)), child()))
	if _, err = app.Prepare(context.Background(), antgo.PageProps{}, body); err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].Level != "warn" || len(got[0].Deprecated["Switch"]) != 1 || got[1].Level != "error" {
		t.Fatalf("wrong aggregate/strict sequence: %+v", got)
	}
	got = nil
	failure := templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("intentional render failure") })
	if _, err = app.Prepare(context.Background(), antgo.PageProps{}, antgo.Group(child(), failure)); err == nil {
		t.Fatal("expected failed prepare")
	}
	if len(got) != 0 {
		t.Fatal("failed render leaked warnings")
	}
	if _, err = app.Prepare(context.Background(), antgo.PageProps{}, child()); err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 {
		t.Fatal("failed render poisoned next successful render")
	}
}
func TestInvalidWarningFailsBeforeChildrenAndProviderSnapshots(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	called := false
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { called = true; return nil })
	bad := config.Props{Warning: &config.WarningConfig{Strict: option.Null[bool]()}}
	for _, root := range []bool{true, false} {
		props := antgo.PageProps{}
		body := config.Provider(bad, child)
		if root {
			props.Config = bad
			body = child
		}
		if _, err = app.Prepare(context.Background(), props, body); err == nil {
			t.Fatal("accepted null warning.strict")
		}
		if called {
			t.Fatal("invalid warning reached children")
		}
	}
	var got []antgo.Warning
	dev, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(w antgo.Warning) { got = append(got, w) }})
	if err != nil {
		t.Fatal(err)
	}
	warning := &config.WarningConfig{Strict: option.Some(false)}
	provider := config.Provider(config.Props{Warning: warning}, switcher.New(switcher.Props{Size: switcher.Default}))
	warning.Strict = option.Some(true)
	if _, err = dev.Prepare(context.Background(), antgo.PageProps{}, provider); err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].Level != "warn" {
		t.Fatalf("provider did not snapshot warning: %+v", got)
	}
}
