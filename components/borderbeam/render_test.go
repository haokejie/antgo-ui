package borderbeam

import (
	"bytes"
	"context"
	"html"
	"io"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func TestSingleRenderTransparentHostAndProvider(t *testing.T) {
	calls := 0
	child := element.New("section", element.Props{ID: "beam-business-root"}, templ.ComponentFunc(func(_ context.Context, out io.Writer) error {
		calls++
		_, err := io.WriteString(out, "actual content")
		return err
	}))
	p := Props{ID: "beam-owner", Count: option.Some(3.9), Duration: option.Some(9.0), Style: semantic.Style{"padding-left": "7px"}, Color: Gradient{{Color: "red", Percent: 25.17857142857143}}}
	component := New(p, child)
	p.Style["padding-left"] = "99px"
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, config.Provider(config.Props{BorderBeam: &semantic.Config{Class: "beam-provider", Style: semantic.Style{"opacity": "0.5"}}}, component))
	if err != nil {
		t.Fatal(err)
	}
	var body, head bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if err = page.Head().Render(t.Context(), &head); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || strings.Count(body.String(), `<section`) != 1 || strings.Contains(body.String(), `aria-hidden="true"`) || strings.Contains(head.String(), "99px") {
		t.Fatal("content/root or frozen props changed", calls, body.String())
	}
	m := regexp.MustCompile(`data-antgo-borderbeam-boundary="[^"]+" data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(m) != 2 {
		t.Fatal("missing descriptor")
	}
	wire, err := protocol.Decode[protocol.BorderBeamConfig]("BorderBeamConfig", []byte(html.UnescapeString(m[1])))
	if err != nil {
		t.Fatal(err)
	}
	if !wire.SingleChild || len(wire.Semantics) != 3 || wire.CallerClass != "beam-provider" || wire.Semantics[2].Styles[0].Properties["--ant-border-beam-delay"] != "-6s" || wire.Semantics[0].Styles[0].Properties["padding-left"] != "7px" {
		t.Fatal(wire)
	}
}

func TestItemsOverrideCountAndInheritSharedValues(t *testing.T) {
	var warnings []antgo.Warning
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(warning antgo.Warning) { warnings = append(warnings, warning) }})
	if err != nil {
		t.Fatal(err)
	}
	custom := Gradient{{Color: "blue", Percent: 25}}
	items := []Item{
		{Color: ""},
		{Color: custom, LineWidth: "1em", Outset: "2em", Size: 0},
		{Color: Gradient{}, Outset: 0},
	}
	component := New(Props{ID: "beam-items", Count: option.Some(99.0), Items: items, Color: "red", LineWidth: 4, Size: "3em", Outset: 5}, element.New("div", element.Props{}))
	custom[0].Color = "changed"
	items[1].Size = 30
	empty := New(Props{ID: "beam-empty", Items: []Item{}}, element.New("section", element.Props{}))
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, antgo.Group(component, empty))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	matches := regexp.MustCompile(`data-antgo-borderbeam-boundary="[^"]+" data-antgo-props="([^"]+)"`).FindAllStringSubmatch(body.String(), -1)
	if len(matches) != 2 || len(warnings) != 1 || warnings[0].Component != "BorderBeam" || !strings.Contains(warnings[0].Message, "is ignored") {
		t.Fatal(matches, warnings)
	}
	decode := func(raw string) protocol.BorderBeamConfig {
		t.Helper()
		data, err := protocol.Decode[protocol.BorderBeamConfig]("BorderBeamConfig", []byte(html.UnescapeString(raw)))
		if err != nil {
			t.Fatal(err)
		}
		return data
	}
	wire := decode(matches[0][1])
	if len(wire.Semantics) != 3 || !slices.Equal(wire.FixedInsets, []int{1, 2}) || wire.Inset == nil || *wire.Inset != "-5px" || len(wire.Warnings) != 1 {
		t.Fatal(wire)
	}
	const name = "--ant-border-beam-"
	first := wire.Semantics[0].Styles[0].Properties
	second := wire.Semantics[1].Styles[0].Properties
	third := wire.Semantics[2].Styles[0].Properties
	if first[name+"line-width"] != "4px" || first[name+"inset-offset"] != "-5px" || first[name+"size"] != "3em" || !strings.Contains(first[name+"beam-gradient"], "red 0%") {
		t.Fatal(first)
	}
	if second[name+"line-width"] != "1em" || second[name+"inset-offset"] != "calc(-1 * 2em)" || second[name+"size"] != "0px" || second[name+"delay"] != "-2s" || !strings.Contains(second[name+"beam-gradient"], "blue 17.5%") {
		t.Fatal(second)
	}
	if _, ok := third[name+"beam-gradient"]; ok || third[name+"delay"] != "-4s" || third[name+"inset-offset"] != "-0px" {
		t.Fatal(third)
	}
	if empty := decode(matches[1][1]); len(empty.Semantics) != 0 || !empty.SingleChild || len(empty.Warnings) != 0 {
		t.Fatal(empty)
	}
}
