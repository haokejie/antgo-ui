package popover_test

import (
	"bytes"
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"
)

func TestTokenDiagnosticsUseRealPopoverAndPanelHooks(t *testing.T) {
	for _, development := range []bool{false, true} {
		messages := []antgo.Warning{}
		app, e := antgo.New(antgo.Options{Development: development, WarningHandler: func(m antgo.Warning) { messages = append(messages, m) }})
		if e != nil {
			t.Fatal(e)
		}
		props := antgo.PageProps{Config: config.Props{Warning: &config.WarningConfig{Strict: option.Some(false)}, Theme: &theme.Config{Components: map[string]theme.Component{"Popover": {Token: theme.Token{"width": 210, "minWidth": 190}}}}}}
		card := antgo.Group(popover.New(popover.Props{ID: "p", Title: content.Text("Title")}), popover.Panel(popover.PanelProps{Props: popover.Props{ID: "panel", Content: content.Text("Content")}}))
		page, e := app.Prepare(t.Context(), props, card)
		if e != nil {
			t.Fatal(e)
		}
		var out bytes.Buffer
		if e = page.Body().Render(t.Context(), &out); e != nil {
			t.Fatal(e)
		}
		if e = page.Scripts().Render(t.Context(), &out); e != nil {
			t.Fatal(e)
		}
		want := 0
		if development {
			want = 2
		}
		if len(messages) != want {
			t.Fatal(development, messages)
		}
		if development {
			if strings.Count(out.String(), `data-antgo-token-consumer="Popover"`) != 2 {
				t.Fatal("both real hooks must declare consumption")
			}
			for i, name := range []string{"width", "minWidth"} {
				m := messages[i]
				if m.Component != "theme" || m.Level != "error" || !strings.Contains(m.Message, "`"+name+"`") || m.Deprecated != nil {
					t.Fatal(m)
				}
			}
		} else if strings.Contains(out.String(), "token-consumer") || strings.Contains(out.String(), "tokenWarnings") || strings.Contains(out.String(), "Component Token") {
			t.Fatal("production diagnostics leaked")
		}
		messages = nil
		failed := antgo.Group(card, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("late Popover failure") }))
		if _, e = app.Prepare(t.Context(), props, failed); e == nil || len(messages) != 0 {
			t.Fatal("failed render published token warnings", e, messages)
		}
		if _, e = app.Prepare(t.Context(), props, card); e != nil || len(messages) != want {
			t.Fatal("request warning lifetime leaked", e, messages)
		}
	}
}

func TestInertPopupPreparationDefersNestedStyleConsumers(t *testing.T) {
	for _, outer := range []string{"tooltip", "popover"} {
		t.Run(outer, func(t *testing.T) {
			messages := []antgo.Warning{}
			app, e := antgo.New(antgo.Options{Development: true, WarningHandler: func(m antgo.Warning) { messages = append(messages, m) }})
			if e != nil {
				t.Fatal(e)
			}
			inner := config.Provider(config.Props{Theme: &theme.Config{Components: map[string]theme.Component{"Popover": {Token: theme.Token{"width": 210, "minWidth": 190}}}}}, popover.New(popover.Props{ID: "inner-card", Title: content.Text("Inner"), Styles: semantic.Styles{"container": {"padding": "17px"}}}), popover.Panel(popover.PanelProps{Props: popover.Props{ID: "inner-panel", Content: content.Text("Panel"), Style: semantic.Style{"padding": "3px"}}}))
			var body templ.Component = tooltip.New(tooltip.Props{Title: content.View(inner)})
			if outer == "popover" {
				body = popover.New(popover.Props{Content: content.View(inner)})
			}
			page, e := app.Prepare(t.Context(), antgo.PageProps{}, body)
			if e != nil {
				t.Fatal(e)
			}
			var head, source bytes.Buffer
			if e = page.Head().Render(t.Context(), &head); e != nil {
				t.Fatal(e)
			}
			if e = page.Body().Render(t.Context(), &source); e != nil {
				t.Fatal(e)
			}
			if len(messages) != 0 {
				t.Errorf("inert %s source published nested consumers: %+v", outer, messages)
			}
			for _, id := range []string{"inner-card", "inner-panel"} {
				if strings.Contains(head.String(), `data-antgo-component-style="`+id+`"`) {
					t.Errorf("inert %s instance style was published", id)
				}
			}
			if strings.Count(source.String(), `data-antgo-token-consumer="Popover"`) < 2 {
				t.Fatal("prepared consumers lost activation metadata")
			}
		})
	}
}
