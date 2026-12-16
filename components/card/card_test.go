package card_test

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/tests/fixtures"
	"io"
	"slices"
	"strings"
	"testing"
)

func prepare(t *testing.T, c templ.Component) (string, error) {
	t.Helper()
	a, e := antgo.New(antgo.Options{})
	if e != nil {
		t.Fatal(e)
	}
	p, e := a.Prepare(context.Background(), antgo.PageProps{}, c)
	if e != nil {
		return "", e
	}
	var b bytes.Buffer
	e = p.Body().Render(context.Background(), &b)
	return b.String(), e
}
func must(t *testing.T, c templ.Component) string {
	t.Helper()
	s, e := prepare(t, c)
	if e != nil {
		t.Fatal(e)
	}
	return s
}
func TestLogicalBodyAndGrid(t *testing.T) {
	cases := []struct {
		name       string
		node       templ.Component
		body, grid bool
	}{
		{"empty", card.New(card.Props{}), false, false},
		{"zero", card.New(card.Props{Body: content.Number(0)}), true, false},
		{"empty-text", card.New(card.Props{Body: content.Text("")}), true, false},
		{"boolean", card.New(card.Props{Body: content.Bool(true)}), false, false},
		{"opaque-empty", card.New(card.Props{}, templ.NopComponent), true, false},
		{"empty-fragment", card.New(card.Props{}, card.Fragment()), false, false},
		{"grid-fragment", card.New(card.Props{}, card.Fragment(card.Grid(card.GridProps{}, antgo.Text("one")))), true, true},
		{"opaque-wrapper", card.New(card.Props{}, element.HTML("section")(nil, card.Grid(card.GridProps{}))), true, false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			s := must(t, c.node)
			if strings.Contains(s, `data-antgo-semantic-part="body"`) != c.body {
				t.Fatal(s)
			}
			if strings.Contains(s, `ant-card-contain-grid`) != c.grid {
				t.Fatal(s)
			}
		})
	}
}
func TestLoadingSuppressesBodyOnlyAndRendersOnce(t *testing.T) {
	calls := 0
	business := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { calls++; return antgo.Text("business").Render(ctx, w) })
	for _, loading := range []bool{true, false} {
		calls = 0
		s := must(t, card.New(card.Props{Loading: loading, Title: content.Text("heading"), Cover: content.Text("cover"), Actions: []content.Node{content.Text("action")}}, card.Grid(card.GridProps{}, business)))
		if loading {
			if calls != 0 || strings.Contains(s, "business") || strings.Count(s, `data-antgo-semantic-part="row-`) != 4 {
				t.Fatal(calls, s)
			}
		} else if calls != 1 || !strings.Contains(s, "business") {
			t.Fatal(calls, s)
		}
		for _, v := range []string{"heading", "cover", "action", "ant-card-contain-grid"} {
			if !strings.Contains(s, v) {
				t.Fatal(v, s)
			}
		}
	}
}
func TestProviderSemanticAndDeprecatedPriority(t *testing.T) {
	var seen card.Props
	s := must(t, config.Provider(config.Props{ComponentSize: config.Small, Card: &config.CardConfig{Variant: "borderless", Config: semantic.Config{Class: "provider", Styles: semantic.Styles{"header": {"color": "red"}}, Style: semantic.Style{"padding": "2px"}}}, CardMeta: &semantic.Config{Class: "metadata"}}, card.New(card.Props{ID: "main", Bordered: option.Some(true), HeadStyle: semantic.Style{"color": "green"}, Style: semantic.Style{"padding": "5px"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		seen = info.Props.(card.Props)
		return semantic.Slots{Styles: semantic.Styles{"header": {"color": "blue"}}}
	}}, card.Meta(card.MetaProps{Title: content.Text("meta")}))))
	if seen.Size != card.Small || seen.Variant != card.Borderless || strings.Contains(s, `ant-card-bordered`) {
		t.Fatal(seen, s)
	}
	for _, v := range []string{`ant-card-small`, `provider`, `metadata`, `&#34;color&#34;:&#34;blue&#34;`, `&#34;padding&#34;:&#34;5px&#34;`} {
		if !strings.Contains(s, v) {
			t.Fatal(v, s)
		}
	}
}
func TestStandaloneGridMetaDoNotInstallCardHook(t *testing.T) {
	for _, node := range []templ.Component{card.Grid(card.GridProps{}), card.Meta(card.MetaProps{Title: content.Text("meta")})} {
		a, e := antgo.New(antgo.Options{})
		if e != nil {
			t.Fatal(e)
		}
		p, e := a.Prepare(t.Context(), antgo.PageProps{}, node)
		if e != nil {
			t.Fatal(e)
		}
		var b bytes.Buffer
		if e = p.Head().Render(t.Context(), &b); e != nil {
			t.Fatal(e)
		}
		s := b.String()
		if strings.Contains(s, `id="antgo-card-style-`) {
			t.Fatal(s)
		}
	}
}
func TestSemanticRawPropsAndIndependentSnapshots(t *testing.T) {
	registry, e := semantic.NewRegistry(semantic.Definition{Name: "go:card-test@1", Component: "Card", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(card.Props)
		p.Style["padding"] = "99px"
		p.Actions[0] = content.Text("changed")
		return semantic.Slots{}
	}})
	if e != nil {
		t.Fatal(e)
	}
	ref, e := registry.Ref("go:card-test@1")
	if e != nil {
		t.Fatal(e)
	}
	a, e := antgo.New(antgo.Options{Semantics: registry})
	if e != nil {
		t.Fatal(e)
	}
	calls := 0
	variants := []card.Variant{}
	p := card.Props{Style: semantic.Style{"padding": "1px"}, Actions: []content.Node{content.Text("action")}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		calls++
		v := info.Props.(card.Props)
		variants = append(variants, v.Variant)
		if v.Style["padding"] != "1px" || v.Actions[0].TextValue() != "action" {
			t.Fatal(v)
		}
		return semantic.Slots{}
	}}
	_, e = a.Prepare(context.Background(), antgo.PageProps{}, config.Provider(config.Props{Card: &config.CardConfig{Config: semantic.Config{Resolve: ref}}}, card.New(p)))
	if e != nil {
		t.Fatal(e)
	}
	if calls != 4 || !slices.Equal(variants, []card.Variant{"outlined", "borderless", "filled", "underlined"}) || p.Style["padding"] != "1px" {
		t.Fatal(calls, p)
	}
}
func TestInvalidBeforeChildren(t *testing.T) {
	for i, p := range []card.Props{{Size: "large"}, {Variant: "filled"}, {Type: "bad"}, {Bordered: option.Null[bool]()}, {ID: "a", Ref: card.NewRef("b")}, {Attrs: templ.Attributes{"style": "color:red"}}, {Style: semantic.Style{"padding": "1px;display:none"}}, {Styles: semantic.Styles{"unknown": {"color": "red"}}}} {
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			calls := 0
			_, e := prepare(t, card.New(p, templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })))
			if e == nil || calls != 0 {
				t.Fatal(e, calls)
			}
		})
	}
}

func TestTemplDeclarationsExecuteOnceAndIdentifyGrid(t *testing.T) {
	calls := 0
	opaque := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { calls++; return antgo.Text("opaque").Render(ctx, w) })
	s := must(t, fixtures.CardSlots(opaque))
	if calls != 3 || strings.Count(s, `id="templ-card-grid-a"`) != 1 || strings.Count(s, `id="templ-card-grid-b"`) != 1 || !strings.Contains(s, "ant-card-contain-grid") {
		t.Fatal(calls, s)
	}
}
