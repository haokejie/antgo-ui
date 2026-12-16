package config_test

import (
	"bytes"
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"
)

func legacyTokenTheme() *theme.Config {
	return &theme.Config{Components: map[string]theme.Component{"Layout": {Token: theme.Token{"colorBgBody": "#123456", "colorBgHeader": "#234567", "colorBgTrigger": "#345678"}}, "Skeleton": {Token: theme.Token{"color": "#456789", "colorGradientEnd": "#56789a"}}}}
}
func TestTokenWarningsConsumeRealHooksIndependentlyOfStrict(t *testing.T) {
	for _, development := range []bool{false, true} {
		var messages []antgo.Warning
		app, err := antgo.New(antgo.Options{Development: development, WarningHandler: func(m antgo.Warning) { messages = append(messages, m) }})
		if err != nil {
			t.Fatal(err)
		}
		props := antgo.PageProps{Config: config.Props{Theme: legacyTokenTheme(), Warning: &config.WarningConfig{Strict: option.Some(false)}}}
		body := antgo.Group(layout.Header(layout.PartProps{}), layout.Footer(layout.PartProps{}), layout.Content(layout.PartProps{}), layout.New(layout.Props{}, layout.Sider(layout.SiderProps{})), skeleton.New(skeleton.Props{Loading: option.Some(false), ID: "unused-id"}, antgo.Text("loaded content")), skeleton.Button(skeleton.ElementProps{}), switcher.New(switcher.Props{Size: switcher.Default}))
		page, err := app.Prepare(context.Background(), props, body)
		if err != nil {
			t.Fatal(err)
		}
		var output bytes.Buffer
		if err = page.Body().Render(context.Background(), &output); err != nil {
			t.Fatal(err)
		}
		if err = page.Scripts().Render(context.Background(), &output); err != nil {
			t.Fatal(err)
		}
		want := 0
		if development {
			want = 6
		}
		if len(messages) != want {
			t.Fatalf("development %v: %+v", development, messages)
		}
		if development {
			for _, m := range messages[:5] {
				if m.Level != "error" || m.Component != "theme" || m.Deprecated != nil {
					t.Fatal(m)
				}
			}
			if messages[5].Level != "warn" || len(messages[5].Deprecated["Switch"]) != 1 {
				t.Fatal(messages)
			}
			if !strings.Contains(output.String(), "<!--antgo-token-consumer ") || strings.Contains(output.String(), `id="unused-id"`) {
				t.Fatal("transparent consumer gained a root/ID or lost its metadata")
			}
		} else if strings.Contains(output.String(), "tokenWarnings") || strings.Contains(output.String(), "token-consumer") || strings.Contains(output.String(), "Component Token") {
			t.Fatal("production diagnostics leaked into HTML")
		}
		// A new successful Go request has an independent diagnostic lifetime.
		if _, err = app.Prepare(context.Background(), props, body); err != nil {
			t.Fatal(err)
		}
		if len(messages) != want*2 {
			t.Fatal("process-global warning cache leaked across requests")
		}
	}
}
func TestTokenWarningsPureProviderFailedRenderAndExplicitPreparation(t *testing.T) {
	var messages []antgo.Warning
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(m antgo.Warning) { messages = append(messages, m) }})
	if err != nil {
		t.Fatal(err)
	}
	props := antgo.PageProps{Config: config.Props{Theme: legacyTokenTheme()}}
	if _, err = app.Prepare(context.Background(), props, input.New(input.Props{})); err != nil || len(messages) != 0 {
		t.Fatal(err, messages)
	}
	fail := templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("late child fault") })
	if _, err = app.Prepare(context.Background(), props, layout.New(layout.Props{}, fail)); err == nil || len(messages) != 0 {
		t.Fatal(err, messages)
	}
	if _, err = app.Prepare(context.Background(), props, layout.New(layout.Props{})); err != nil || len(messages) != 3 {
		t.Fatal(err, messages)
	}
	messages = nil
	calls := 0
	prepared := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return config.Provider(config.Props{ID: "prepared-child", Theme: &theme.Config{Components: map[string]theme.Component{"Skeleton": {Token: theme.Token{"color": "#456789"}}}}}, skeleton.New(skeleton.Props{Loading: option.Some(false)}, antgo.Text("prepared content"))).Render(ctx, w)
	})
	page, err := app.Prepare(context.Background(), antgo.PageProps{}, layout.Sider(layout.SiderProps{ID: "parent", CollapsedWidth: 0, Breakpoint: layout.SM, PrepareTrigger: true, Trigger: content.View(prepared)}))
	if err != nil || calls != 1 || len(messages) != 0 {
		t.Fatal(err, calls, messages)
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out.String(), "<!--antgo-token-consumer ") {
		t.Fatal("prepared transparent consumer was not carried inertly")
	}
}
func TestPrecomputedTokenFactsProductionWireDoesNotMutateAction(t *testing.T) {
	resolved, err := theme.Resolve(*legacyTokenTheme(), nil)
	if err != nil {
		t.Fatal(err)
	}
	change := config.SetResolved("target", resolved)
	for _, development := range []bool{false, true, false} {
		app, err := antgo.New(antgo.Options{Development: development, WarningHandler: func(antgo.Warning) { t.Fatal("pure/precomputed result emitted consumer warning") }})
		if err != nil {
			t.Fatal(err)
		}
		page, err := app.Prepare(context.Background(), antgo.PageProps{}, button.New(button.Props{OnClick: event.Do[button.Click](change)}))
		if err != nil {
			t.Fatal(err)
		}
		var out bytes.Buffer
		if err = page.Body().Render(context.Background(), &out); err != nil {
			t.Fatal(err)
		}
		if strings.Contains(out.String(), "tokenWarnings") != development {
			t.Fatal("precomputed wire development mismatch", development)
		}
	}
	if len(resolved.TokenWarnings["Layout"]) != 3 {
		t.Fatal("production serialization mutated pure result")
	}
}

func TestEveryLayoutAndSkeletonStyleHookConsumesDiagnostics(t *testing.T) {
	for _, row := range []struct {
		name        string
		body        templ.Component
		count       int
		transparent bool
	}{
		{"layout", layout.New(layout.Props{}), 3, false}, {"header", layout.Header(layout.PartProps{}), 3, false}, {"footer", layout.Footer(layout.PartProps{}), 3, false}, {"content", layout.Content(layout.PartProps{}), 3, false}, {"sider", layout.Sider(layout.SiderProps{}), 3, false},
		{"skeleton", skeleton.New(skeleton.Props{}), 2, false}, {"avatar", skeleton.Avatar(skeleton.ElementProps{}), 2, false}, {"button", skeleton.Button(skeleton.ElementProps{}), 2, false}, {"input", skeleton.Input(skeleton.ElementProps{}), 2, false}, {"image", skeleton.Image(skeleton.ElementProps{}), 2, false}, {"node", skeleton.Node(skeleton.ElementProps{}), 2, false}, {"loaded", skeleton.New(skeleton.Props{Loading: option.Some(false)}), 2, true},
	} {
		t.Run(row.name, func(t *testing.T) {
			count := 0
			app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(m antgo.Warning) {
				if m.Component != "theme" || m.Level != "error" {
					t.Fatal(m)
				}
				count++
			}})
			if err != nil {
				t.Fatal(err)
			}
			page, err := app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{Theme: legacyTokenTheme()}}, row.body)
			if err != nil || count != row.count {
				t.Fatal(err, count)
			}
			var body bytes.Buffer
			if err = page.Body().Render(context.Background(), &body); err != nil {
				t.Fatal(err)
			}
			if row.transparent {
				if !strings.HasPrefix(body.String(), "<!--antgo-token-consumer ") || strings.Contains(body.String(), "<div") {
					t.Fatal(body.String())
				}
			} else if !strings.Contains(body.String(), "data-antgo-token-consumer=") {
				t.Fatal("missing actual root consumer")
			}
		})
	}
}
