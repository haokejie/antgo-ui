package steps

import (
	"bytes"
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/stepscontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func prepare(t *testing.T, p Props) (string, string, protocol.StepsConfig, error) {
	t.Helper()
	return prepareComponent(t, New(p))
}

func prepareComponent(t *testing.T, component templ.Component) (string, string, protocol.StepsConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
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
		t.Fatal(body.String())
	}
	wire, err := protocol.Decode[protocol.StepsConfig]("StepsConfig", []byte(html.UnescapeString(match[1])))
	return body.String(), head.String(), wire, err
}

func TestSSRNullishContentWrappersAndAliases(t *testing.T) {
	body, _, wire, err := prepare(t, Props{ID: "presence", Items: []Item{
		{Title: content.Number(0), SubTitle: content.Text(""), Content: content.Bool(false)},
		{Title: content.Bool(false), Content: content.Text("")},
		{Title: content.Text(""), Content: content.Null(), Description: content.Text("legacy")},
		{},
	}})
	if err != nil {
		t.Fatal(err)
	}
	titles := len(regexp.MustCompile(`data-antgo-semantic-part="item-[0-9]+-title"`).FindAllString(body, -1))
	subtitles := len(regexp.MustCompile(`data-antgo-semantic-part="item-[0-9]+-subtitle"`).FindAllString(body, -1))
	contents := len(regexp.MustCompile(`data-antgo-semantic-part="item-[0-9]+-content"`).FindAllString(body, -1))
	if titles != 3 || subtitles != 1 || contents != 3 {
		t.Fatalf("real source wrappers: title=%d subtitle=%d content=%d; want 3/1/3", titles, subtitles, contents)
	}
	if !strings.Contains(body, `title=""`) || !strings.Contains(body, `>legacy</div>`) || !strings.Contains(body, `ant-steps-item-empty-header`) {
		t.Fatal(body)
	}
	if wire.Input.Current != 0 || wire.Input.Status != "" || wire.Input.Items == nil || wire.Binding != nil {
		t.Fatal(wire)
	}
	if strings.Contains(body, `</div> <div`) || strings.Contains(body, `</div> <svg`) {
		t.Fatal("extra template separator", body)
	}
	_, _, wire, err = prepare(t, Props{Direction: Vertical, Orientation: Horizontal, LabelPlacement: TitleVertical, TitlePlacement: TitleHorizontal, Responsive: option.Some(false), ProgressDot: true, Items: []Item{{}}})
	if err != nil || wire.Input.Orientation != string(Horizontal) || wire.Input.Direction != string(Vertical) || !wire.Input.ProgressDot {
		t.Fatal(wire, err)
	}
}

func TestSSRSourcesRenderOnceIncludingCollapsedSources(t *testing.T) {
	calls := make([]int, 7)
	items := make([]Item, len(calls))
	for i := range items {
		index := i
		items[i] = Item{Key: key.Int(int64(i)), Title: content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls[index]++
			_, err := io.WriteString(w, "title")
			return err
		}))}
	}
	body, _, wire, err := prepare(t, Props{ID: "collapsed", Items: items, Current: option.Some(3.0), MaxCount: option.Some(3.0)})
	if err != nil {
		t.Fatal(err)
	}
	for i, n := range calls {
		if n != 1 {
			t.Fatalf("source %d rendered %d times", i, n)
		}
	}
	if len(wire.Items) != 7 || len(wire.Input.Items) != 7 || strings.Count(body, `data-antgo-steps-ellipsis-slot=`) != 2 || strings.Count(body, `data-antgo-steps-source-index=`) != 9 {
		t.Fatal(body, wire)
	}
	if !strings.Contains(body, `<template data-antgo-steps-hidden="true">`) {
		t.Fatal(body)
	}
	for _, kind := range []Type{Default, Dot, Inline, Navigation, Panel} {
		body, _, _, err := prepare(t, Props{Type: kind, Items: []Item{{Title: content.Text("a")}, {Title: content.Text("b")}}})
		if err != nil {
			t.Fatal(kind, err)
		}
		if (strings.Count(body, `preserveAspectRatio="none"`) == 4) != (kind == Panel) {
			t.Fatal(kind, body)
		}
	}
}

func TestIconCallbackGetsMappedNativeItemAndLazyOrigin(t *testing.T) {
	var seen []IconRenderInfo
	originCalls := 0
	originIcon := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		originCalls++
		_, err := io.WriteString(w, "unused-icon")
		return err
	}))
	body, head, wire, err := prepare(t, Props{ID: "icons", Initial: 4, Current: option.Some(5.0), Percent: option.Some(150.0), Styles: semantic.Styles{"itemIcon": {"color": "red", "font-size": "20px"}}, Items: []Item{{Title: content.Text("first")}, {Title: content.Text("current"), Description: content.Text("fallback"), Icon: originIcon}}, IconRender: func(origin content.Node, info IconRenderInfo) content.Node {
		seen = append(seen, info)
		if info.Active {
			return info.Icon(IconProps{Content: content.Text("custom"), Class: "custom-icon", Style: semantic.Style{"color": "", "background-color": "purple"}, Attrs: templ.Attributes{"aria-label": "custom"}})
		}
		return origin
	}})
	if err != nil {
		t.Fatal(err)
	}
	if len(seen) != 2 || seen[0].Index != 4 || seen[0].Item.Status != Finish || seen[0].Active || seen[1].Index != 5 || !seen[1].Active || seen[1].Item.Status != Process || seen[1].Item.Content.TextValue() != "fallback" {
		t.Fatal(seen)
	}
	if !strings.Contains(body, `aria-label="custom"`) || !strings.Contains(body, `>custom</div>`) || !strings.Contains(body, `data-antgo-steps-semantic-source="item-1-icon"`) || !wire.Items[0].CustomIcon || !wire.Items[1].CustomIcon {
		t.Fatal(body, head, wire)
	}
	customPart := regexp.MustCompile(`data-antgo-semantic-part="(item-1-icon-[^"]+)"`).FindStringSubmatch(body)
	if len(customPart) != 2 {
		t.Fatal(body)
	}
	start := strings.Index(head, `data-antgo-semantic-part="`+customPart[1]+`"`)
	if start < 0 {
		t.Fatal(head)
	}
	rule := head[start:]
	open, close := strings.IndexByte(rule, '{'), strings.IndexByte(rule, '}')
	if open < 0 || close < open {
		t.Fatal(rule)
	}
	declarations := rule[open+1 : close]
	if regexp.MustCompile(`(?:^|;)color:`).MatchString(declarations) || !strings.Contains(declarations, "font-size:20px") || !strings.Contains(declarations, "background-color:purple") {
		t.Fatal("IconProps must replace the merged declaration plan", declarations)
	}
	actualSources := strings.SplitN(body, `<template data-antgo-steps-default-icons`, 2)[0]
	if strings.Contains(actualSources, `aria-valuenow="150"`) || originCalls != 0 {
		t.Fatal("unused Origin was rendered", body)
	}
	body, _, _, err = prepare(t, Props{Items: []Item{{}}, Percent: option.Some(-20.0)})
	if err != nil || !strings.Contains(body, `aria-valuenow="-20"`) {
		t.Fatal(body, err)
	}
}

func TestInlineContentHasSeparateRealTooltipRole(t *testing.T) {
	calls := 0
	node := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return element.New("input", element.Props{Attrs: templ.Attributes{"aria-label": "step-detail"}}).Render(ctx, w)
	}))
	body, _, _, err := prepare(t, Props{ID: "inline", Type: Inline, Items: []Item{{Title: content.Text("item"), Content: node}}})
	if err != nil {
		t.Fatal(err)
	}
	if calls != 2 || strings.Count(body, `aria-label="step-detail"`) != 2 || !strings.Contains(body, `data-antgo-tooltip-trigger="inline-tooltip-0"`) {
		t.Fatal(calls, body)
	}
	_, _, _, err = prepare(t, Props{Items: []Item{{Content: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return io.ErrUnexpectedEOF }))}}})
	if !errors.Is(err, io.ErrUnexpectedEOF) {
		t.Fatal(err)
	}
}

func TestBindUsesOnlyModelAndRejectsGoCallbacks(t *testing.T) {
	model := state.New("current", 2.0)
	body, _, wire, err := prepare(t, Props{ID: "bound", Bind: state.Bind(model), Items: []Item{{}, {}, {}}})
	if err != nil {
		t.Fatal(err)
	}
	if wire.Binding == nil || wire.Input.Current != 2 || wire.ValueCodec.Kind != "number" || !strings.Contains(body, `role="button"`) {
		t.Fatal(wire, body)
	}
	calls := 0
	callback := func(origin content.Node, _ IconRenderInfo) content.Node { calls++; return origin }
	for _, p := range []Props{
		{Bind: state.Bind(model), Current: option.Some(0.0)},
		{Bind: state.Bind(model), IconRender: callback},
		{Bind: state.Bind(model), ResolveSemantic: func(semantic.Info) semantic.Slots { calls++; return semantic.Slots{} }},
		{Bind: state.Bind(model), ProgressDot: ProgressDotRender(func(origin content.Node, _ ProgressDotInfo) content.Node { calls++; return origin })},
	} {
		if _, _, _, err := prepare(t, p); err == nil {
			t.Fatal("conflicting dynamic owner accepted")
		}
	}
	if calls != 0 {
		t.Fatal("rejected callback executed", calls)
	}
}

func TestTimelineContextReusesTheSameNodesAndReversesRailStatus(t *testing.T) {
	var component templ.Component = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		frame := &stepscontext.Frame{RootTag: "ol", ItemTag: "li", Component: "steps", SuppressProviderSemantic: true, RailFollowPrevStatus: true}
		nested := New(Props{ID: "nested-adapter", Items: []Item{{Title: content.Text("nested")}}})
		return New(Props{ID: "timeline-adapter", Items: []Item{{Title: content.Text("first"), Content: content.View(nested)}, {Title: content.Text("second")}}, Current: option.Some(1.0)}).Render(stepscontext.With(ctx, frame), w)
	})
	component = config.Provider(config.Props{Steps: &semantic.Config{Class: "provider-class", ClassNames: semantic.ClassNames{"item": "suppressed"}, Styles: semantic.Styles{"item": {"color": "red"}}}}, component)
	body, head, wire, err := prepareComponent(t, component)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(body, "<ol ") || strings.Count(body, "<ol ") != 2 || strings.Count(body, "<li ") != 7 || strings.Contains(body, "suppressed") || strings.Contains(head, "color:red") || !strings.Contains(body, "provider-class") || !wire.RailFollowPrevStatus || !strings.Contains(body, `ant-steps-item-rail-finish`) {
		t.Fatal(body, head, wire)
	}
}

func TestConstructorSnapshotsAndInvalidDeclarations(t *testing.T) {
	items := []Item{{Title: content.Text("old"), Style: semantic.Style{"color": "red"}}}
	component := New(Props{ID: "snapshot", Items: items})
	items[0].Title = content.Text("changed")
	items[0].Style["color"] = "blue"
	body, head, _, err := prepareComponent(t, component)
	if err != nil || !strings.Contains(body, `>old</div>`) || strings.Contains(body, "changed") || !strings.Contains(head, "color:red") {
		t.Fatal(body, head, err)
	}
	for _, p := range []Props{{Type: "unknown"}, {Size: config.Large}, {Percent: option.Null[float64]()}, {ProgressDot: func() {}}, {Items: []Item{{Status: "unknown"}}}, {Styles: semantic.Styles{"unknown": {"color": "red"}}}} {
		if _, _, _, err := prepare(t, p); err == nil {
			t.Fatal("invalid declaration accepted", p)
		}
	}
}
