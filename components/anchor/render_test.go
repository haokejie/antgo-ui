package anchor

import (
	"bytes"
	"context"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func TestItemsPrecedenceAndHorizontalContentAreSingleRender(t *testing.T) {
	root, child, legacy := 0, 0, 0
	counter := func(value *int) templ.Component {
		return templ.ComponentFunc(func(_ context.Context, out io.Writer) error {
			*value++
			_, err := io.WriteString(out, "actual title")
			return err
		})
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	items := []Item{{Key: key.String("one"), Href: "#one", Title: content.View(counter(&root)), Children: []Item{{Key: key.String("child"), Href: "#child", Title: content.View(counter(&child))}}}}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, New(Props{ID: "anchor", Affix: false, Direction: Horizontal, Items: items}, counter(&legacy)))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if root != 1 || child != 0 || legacy != 0 || strings.Contains(body.String(), `data-antgo-component="affix"`) {
		t.Fatal(root, child, legacy, body.String())
	}
	_, err = app.Prepare(t.Context(), antgo.PageProps{}, New(Props{Items: []Item{}}, counter(&legacy)))
	if err != nil || legacy != 0 {
		t.Fatal(legacy, err)
	}
}

func TestAffixAndOrderedProviderSemantics(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	p := Props{ID: "anchor-owned", Style: semantic.Style{"padding-left": "9px"}, Styles: semantic.Styles{"root": {"padding": "7px"}}, Items: []Item{{Key: key.String("one"), Href: "#one", Title: "One"}}}
	component := New(p)
	p.Style["padding-left"] = "99px"
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, config.Provider(config.Props{Anchor: &semantic.Config{Style: semantic.Style{"padding": "3px"}}}, component))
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
	if !strings.Contains(body.String(), `data-antgo-component="affix"`) || !strings.Contains(body.String(), `data-antgo-anchor-kind="root"`) || !strings.Contains(head.String(), "padding-left:9px") || strings.Contains(head.String(), "99px") {
		t.Fatal("Affix, semantics or frozen declaration changed")
	}
	link := regexp.MustCompile(`<div[^>]*data-antgo-anchor-kind="link"[^>]*>`).FindString(body.String())
	root := regexp.MustCompile(`<div[^>]*data-antgo-anchor-kind="root"[^>]*>`).FindString(body.String())
	themeAttribute := regexp.MustCompile(`data-antgo-theme="([^"]+)"`)
	linkTheme, rootTheme := themeAttribute.FindStringSubmatch(link), themeAttribute.FindStringSubmatch(root)
	if len(linkTheme) != 2 || len(rootTheme) != 2 || linkTheme[1] != rootTheme[1] {
		t.Fatal("managed Anchor link must retain its actual theme scope")
	}
}

func TestConstructorCyclesReturnAtRenderEntryWithoutBusinessContent(t *testing.T) {
	calls := 0
	business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	titleCycle := make([]any, 2)
	titleCycle[0], titleCycle[1] = business, titleCycle
	itemCycle := make([]Item, 1)
	itemCycle[0].Title, itemCycle[0].Children = business, itemCycle
	components := []templ.Component{
		New(Props{Items: []Item{{Title: business}, {Title: titleCycle}}}),
		New(Props{Items: itemCycle}, business),
		Link(LinkProps{Title: titleCycle}, business),
	}
	for index, component := range components {
		var output bytes.Buffer
		err := component.Render(t.Context(), &output)
		if err == nil || !strings.Contains(err.Error(), "cyclic") || output.Len() != 0 || calls != 0 {
			t.Fatal("invalid declaration reached context or business rendering", index, err, output.Len(), calls)
		}
	}
}

func TestUnsafeHrefRejectedBeforeSemanticOrBusinessRendering(t *testing.T) {
	semanticCalls, businessCalls := 0, 0
	business := templ.ComponentFunc(func(context.Context, io.Writer) error { businessCalls++; return nil })
	resolve := func(semantic.Info) semantic.Slots { semanticCalls++; return semantic.Slots{} }
	for _, href := range []string{"javascript:alert(1)", "\tjava\nscript:alert(1)"} {
		components := []templ.Component{
			New(Props{ResolveSemantic: resolve, Items: []Item{{Href: "#safe", Title: business}, {Href: href, Title: business}}}, business),
			New(Props{ResolveSemantic: resolve, Items: []Item{{Href: "#safe", Title: business, Children: []Item{{Href: href, Title: business}}}}}, business),
			Link(LinkProps{Href: href, Title: business}, business),
		}
		for index, component := range components {
			var output bytes.Buffer
			err := component.Render(t.Context(), &output)
			if err == nil || !strings.Contains(err.Error(), "unsafe JavaScript href") || output.Len() != 0 || semanticCalls != 0 || businessCalls != 0 {
				t.Fatal("unsafe href reached context, semantics or business rendering", index, err, output.Len(), semanticCalls, businessCalls)
			}
		}
	}
}

func TestAffixObjectOverridesOnlyExplicitFields(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, explicit := range []bool{false, true} {
		affixProps := &affix.Props{}
		wantOffset, wantTarget := 12.0, "anchor-scroll"
		if explicit {
			affixProps.OffsetTop = option.Some(7.0)
			affixProps.Target = container.Element("affix-scroll")
			wantOffset, wantTarget = 7, "affix-scroll"
		}
		page, err := app.Prepare(t.Context(), antgo.PageProps{}, New(Props{Affix: affixProps, OffsetTop: option.Some(12.0), Target: container.Element("anchor-scroll")}))
		if err != nil {
			t.Fatal(err)
		}
		var body bytes.Buffer
		if err = page.Body().Render(t.Context(), &body); err != nil {
			t.Fatal(err)
		}
		tag := regexp.MustCompile(`<div[^>]*data-antgo-component="affix"[^>]*>`).FindString(body.String())
		encoded := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(tag)
		if len(encoded) != 2 {
			t.Fatal("missing Affix descriptor")
		}
		wire, err := protocol.Decode[protocol.AffixConfig]("AffixConfig", []byte(html.UnescapeString(encoded[1])))
		if err != nil || wire.OffsetTop == nil || *wire.OffsetTop != wantOffset || wire.Target == nil || wire.Target.Id == nil || *wire.Target.Id != wantTarget {
			t.Fatal(explicit, wire, err)
		}
	}
}
