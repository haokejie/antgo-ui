package ownedstyles_test

import (
	"bytes"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"strings"
	"testing"
)

type component struct {
	name   string
	node   templ.Component
	styles func(...string) templ.Component
}

var cases = []component{
	{"button", button.New(button.Props{}), button.Styles},
	{"switcher", switcher.New(switcher.Props{}), switcher.Styles},
	{"checkbox", checkbox.New(checkbox.Props{}), checkbox.Styles},
	{"tag", tag.New(tag.Props{}), tag.Styles},
	{"radio", radio.New(radio.Props{Value: option.Some[any]("apple")}), radio.Styles},
	{"badge", badge.New(badge.Props{}), badge.Styles},
	{"layout", layout.New(layout.Props{}), layout.Styles},
	{"space", space.New(space.Props{}, antgo.Text("one"), antgo.Text("two")), space.Styles},
	{"alert", alert.New(alert.Props{}), alert.Styles},
	{"avatar", avatar.New(avatar.Props{}), avatar.Styles},
	{"card", card.New(card.Props{}), card.Styles},
	{"progress", progress.New(progress.Props{}), progress.Styles},
	{"spin", spin.New(spin.Props{}), spin.Styles},
}

func TestOwnedComponentStyles(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			render := func(settings config.Props, head templ.Component) (string, string) {
				t.Helper()
				page, err := app.Prepare(t.Context(), antgo.PageProps{Config: settings, Head: head}, antgo.Group(c.node, c.node))
				if err != nil {
					t.Fatal(err)
				}
				var b, h bytes.Buffer
				if err = page.Body().Render(t.Context(), &b); err != nil {
					t.Fatal(err)
				}
				if err = page.Head().Render(t.Context(), &h); err != nil {
					t.Fatal(err)
				}
				return b.String(), h.String()
			}
			marker := `data-antgo-shared-style="antgo-` + c.name + `-style-`
			body, head := render(config.Props{}, nil)
			if strings.Count(body, `data-antgo-structural-hash="css-13xtzji"`) != 2 || strings.Count(head, marker) != 1 || !strings.Contains(head, `:where([class~="css-13xtzji"])`) {
				t.Fatal("expected one shared scoped stylesheet for two instances")
			}
			custom := config.Props{PrefixCls: "shop", IconPrefixCls: "glyph", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("org")}, Hashed: option.Some(false)}}
			body, head = render(custom, nil)
			if strings.Count(body, `data-antgo-structural-hash=""`) != 2 || strings.Count(head, marker) != 1 || !strings.Contains(head, "var(--org-") || strings.Contains(head, `:where([class~="css-`) {
				t.Fatal("unhashed namespace did not use its own structural CSS")
			}
			zero := config.Props{Theme: &theme.Config{ZeroRuntime: option.Some(true)}}
			_, head = render(zero, nil)
			if strings.Contains(head, marker) || strings.Contains(head, c.name+"-static-") {
				t.Fatal("unexpected implicit structural CSS with zero runtime")
			}
			_, head = render(zero, c.styles())
			if !strings.Contains(head, c.name+"-static-") {
				t.Fatal("missing explicit static resource")
			}
			custom.Theme.ZeroRuntime = option.Some(true)
			_, head = render(custom, c.styles())
			if strings.Count(head, marker) != 1 || !strings.Contains(head, "var(--org-") {
				t.Fatal("custom static resource did not use Provider namespace")
			}
		})
	}
}
