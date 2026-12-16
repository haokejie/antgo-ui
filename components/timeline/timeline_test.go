package timeline

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func TestItemConversionKeepsNullishTruthinessAndPendingOrder(t *testing.T) {
	property := "--brand-cmp-steps-item-icon-dot-color"
	items := []Item{
		{Title: content.Bool(false), Label: content.Text("unused"), Content: content.Bool(false), Children: content.Text("unused"), Icon: content.Number(0), Dot: content.Text("unused"), Loading: true, Color: "#123456", Style: semantic.Style{property: ""}},
		{Title: content.Null(), Label: content.Text("legacy"), Content: content.Null(), Children: content.Number(0), Icon: content.Null(), Dot: content.Bool(false), Color: "red", Position: Right},
	}
	p := Props{Mode: Alternate, Reverse: true, Pending: content.Text("pending"), PendingDot: content.Number(0)}
	got := convertItems(items, p, "brand-timeline", "brand")
	if len(got) != 3 || got[0].Content.TextValue() != "pending" || got[0].Icon.Kind() != "number" || got[0].Icon.NumberValue() != 0 || got[0].Class != "" || got[0].Status() != steps.Process {
		t.Fatal("pending must append before reversal and bypass placement conversion", got)
	}
	if got[1].Title.TextValue() != "legacy" || got[1].Content.Kind() != "number" || got[1].Icon.Kind() != "bool" || !strings.Contains(got[1].Class, "brand-timeline-item-color-red") || !strings.Contains(got[1].Class, "brand-timeline-item-placement-right") || got[1].Status() != steps.Finish {
		t.Fatal(got[1])
	}
	if got[2].Title.Kind() != "bool" || got[2].Content.Kind() != "bool" || got[2].Icon.Kind() != "view" || got[2].Status() != steps.Process || got[2].Style[property] != "" || !strings.Contains(got[2].Class, "brand-timeline-item-placement-start") {
		t.Fatal(got[2])
	}
	if got[2].Loading || got[2].Color != "" || got[2].Label.IsSet() || got[2].Children.IsSet() || got[2].Dot.IsSet() || got[2].Placement != "" || got[2].Position != "" {
		t.Fatal("merged semantic item must expose converted fields", got[2])
	}
	got[2].Style[property] = "changed"
	if items[0].Style[property] != "" {
		t.Fatal("converted item mutated caller data")
	}
	for _, pending := range []content.Node{content.Node{}, content.Null(), content.Bool(false), content.Text(""), content.Number(0)} {
		if got := convertItems(nil, Props{Mode: Start, Pending: pending}, "ant-timeline", "ant"); len(got) != 0 {
			t.Fatal("falsey pending added a node", pending.Kind())
		}
	}
}

func TestLegacyCollectorDefersContentAndRejectsOrdinaryChildren(t *testing.T) {
	calls := 0
	component := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, err := io.WriteString(w, "body"); return err })
	items, err := collect(t.Context(), []templ.Component{Fragment(Child(Item{Title: content.Text("legacy")}, component))}, templ.NopComponent)
	if err != nil || len(items) != 1 || calls != 0 {
		t.Fatal(len(items), calls, err)
	}
	var output bytes.Buffer
	if err := contents.Render(items[0].Children, nil).Render(t.Context(), &output); err != nil || output.String() != "body" || calls != 1 {
		t.Fatal(calls, output.String(), err)
	}
	if _, err := collect(t.Context(), []templ.Component{component}, templ.NopComponent); err == nil || calls != 1 {
		t.Fatal("undeclared child must fail before rendering", calls, err)
	}
	if _, err := collect(t.Context(), nil, component); err == nil || calls != 2 {
		t.Fatal("ordinary templ slot must report an error", calls, err)
	}
}

func prepare(t *testing.T, options antgo.Options, component templ.Component) (string, string, protocol.StepsConfig, error) {
	t.Helper()
	app, err := antgo.New(options)
	if err != nil {
		return "", "", protocol.StepsConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		return "", "", protocol.StepsConfig{}, err
	}
	var body, head bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", "", protocol.StepsConfig{}, err
	}
	if err = page.Head().Render(t.Context(), &head); err != nil {
		return "", "", protocol.StepsConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Steps descriptor")
	}
	wire, err := protocol.Decode[protocol.StepsConfig]("StepsConfig", []byte(html.UnescapeString(match[1])))
	return body.String(), head.String(), wire, err
}

func TestSSRReusesStepsAndPreservesSemanticOrder(t *testing.T) {
	calls, contentCalls := 0, 0
	var seen Props
	component := New(Props{ID: "timeline", PrefixCls: "custom-timeline", Mode: Left, Orientation: Horizontal, TitleSpan: 6.5, Items: []Item{{Label: content.Text("first"), Children: content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		contentCalls++
		_, err := io.WriteString(w, "body")
		return err
	}))}, {Title: content.Number(0), Loading: true}}, Style: semantic.Style{"font": "12px serif", "--ant-timeline-head-span": "99"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		calls++
		seen = info.Props.(Props)
		return semantic.Slots{ClassNames: semantic.ClassNames{"itemContent": "custom-content"}}
	}})
	component = config.Provider(config.Props{Timeline: &semantic.Config{Class: "timeline-provider", Styles: semantic.Styles{"root": {"font-size": "22px"}}}, Steps: &semantic.Config{Class: "steps-provider", ClassNames: semantic.ClassNames{"item": "must-not-inherit"}}}, component)
	body, head, wire, err := prepare(t, antgo.Options{}, component)
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || contentCalls != 1 || seen.Mode != Start || seen.Orientation != Horizontal || seen.Variant != config.Outlined || len(seen.Items) != 2 || seen.Items[0].Title.TextValue() != "first" || seen.Items[1].Status() != steps.Process {
		t.Fatal(calls, contentCalls, seen)
	}
	stepsStyle, timelineStyle := strings.Index(head, `id="antgo-steps-style-`), strings.Index(head, `id="antgo-timeline-style-`)
	if stepsStyle < 0 || timelineStyle < stepsStyle {
		t.Fatal("Timeline styles must follow Steps, matching native insertion effects")
	}
	if !strings.Contains(body, `data-antgo-steps-family="timeline"`) || strings.Contains(body, `data-antgo-token-consumer="Steps"`) {
		t.Fatal("family CSS must not impersonate a development token diagnostic")
	}
	if !strings.HasPrefix(body, "<ol ") || !strings.Contains(body, `data-antgo-component="timeline"`) || !strings.Contains(body, `data-antgo-prefix="ant-steps"`) || !strings.Contains(body, `data-antgo-icon="loading"`) || !strings.Contains(body, "custom-timeline-horizontal") || !strings.Contains(body, "timeline-provider") || !strings.Contains(body, "steps-provider") || strings.Contains(body, "must-not-inherit") {
		t.Fatal("Timeline must add its own classes to the unwrapped Steps root")
	}
	if wire.Component != "timeline" || wire.RootTag != "ol" || wire.ItemTag != "li" || wire.Input.Type != "dot" || wire.Input.Current != 1 || !wire.Input.Responsive || wire.Input.Orientation != "horizontal" || wire.Variant != "outlined" {
		t.Fatal(wire.Input, wire.Component)
	}
	raw, err := json.Marshal(wire)
	if err != nil || !strings.Contains(string(raw), `"componentPrefix":"custom-timeline"`) {
		t.Fatal("missing independent Timeline prefix", err)
	}
	for _, state := range wire.Semantics {
		for _, style := range state.Styles {
			if style.Part != "root" {
				continue
			}
			if style.Properties["--ant-timeline-head-span"] != "6.5" {
				t.Fatal("titleSpan must remain the final ordinary style", style.Properties)
			}
			fontSize, font := -1, -1
			for i, name := range style.Order {
				if name == "font-size" {
					fontSize = i
				}
				if name == "font" {
					font = i
				}
			}
			if fontSize < 0 || font < fontSize {
				t.Fatal("semantic layers lost shorthand order", style.Order)
			}
		}
	}
}

func TestModernItemsOverrideLegacyChildrenAndKeepBodyErrors(t *testing.T) {
	calls := 0
	ignored := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return io.ErrUnexpectedEOF })
	_, _, wire, err := prepare(t, antgo.Options{}, New(Props{ID: "empty", Items: []Item{}}, ignored))
	if err != nil || calls != 0 || len(wire.Items) != 0 {
		t.Fatal(calls, len(wire.Items), err)
	}
	items := []Item{{Title: content.Text("old"), Style: semantic.Style{"color": "red"}}}
	component := New(Props{Items: items})
	items[0].Title = content.Text("changed")
	items[0].Style["color"] = "blue"
	body, head, _, err := prepare(t, antgo.Options{}, component)
	if err != nil || !strings.Contains(body, ">old</div>") || strings.Contains(body, "changed") || !strings.Contains(head, "color:red") {
		t.Fatal("New did not snapshot item data", err)
	}
	_, _, _, err = prepare(t, antgo.Options{}, New(Props{Items: []Item{{Content: content.View(ignored)}}}))
	if !errors.Is(err, io.ErrUnexpectedEOF) {
		t.Fatal(err)
	}
}

func TestTitleSpanPreservesNumberStringAndExplicitEmpty(t *testing.T) {
	for _, test := range []struct {
		span     any
		mode     Mode
		expected semantic.Style
	}{
		{0, Start, semantic.Style{"--brand-timeline-head-span": "0"}},
		{"25%", Start, semantic.Style{"--brand-timeline-head-span-ptg": "25%"}},
		{"", Start, semantic.Style{"--brand-timeline-head-span-ptg": ""}},
		{6, Alternate, semantic.Style{}},
	} {
		got, err := titleStyle(Props{Mode: test.mode, TitleSpan: test.span}, "brand")
		if err != nil || !reflect.DeepEqual(got, test.expected) {
			t.Fatal(got, test.expected, err)
		}
	}
	for _, p := range []Props{{TitleSpan: true}, {Mode: "unknown"}, {Orientation: "unknown"}, {Variant: config.Borderless}, {ClassNames: semantic.ClassNames{"itemSubtitle": "unsupported"}}} {
		if err := validateProps(p); err == nil {
			t.Fatal("invalid declaration accepted", p)
		}
	}
}
