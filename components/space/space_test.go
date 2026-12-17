package space_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func prepare(t *testing.T, options antgo.Options, settings config.Props, node templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(options)
	if err != nil {
		return "", "", err
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: settings}, node)
	if err != nil {
		return "", "", err
	}
	var body, head bytes.Buffer
	err = page.Body().Render(context.Background(), &body)
	if err == nil {
		err = page.Head().Render(context.Background(), &head)
	}
	return body.String(), head.String(), err
}
func TestLogicalScalarAndOpaquePresence(t *testing.T) {
	for _, row := range []struct {
		name       string
		node       content.Node
		root, item bool
	}{{"undefined", content.Node{}, false, false}, {"null", content.Null(), false, false}, {"true", content.Bool(true), true, false}, {"false", content.Bool(false), true, false}, {"empty", content.Text(""), true, false}, {"zero", content.Number(0), true, true}, {"whitespace", content.Text(" "), true, true}, {"empty-component", content.View(antgo.Group()), true, true}} {
		t.Run(row.name, func(t *testing.T) {
			body, _, err := prepare(t, antgo.Options{}, config.Props{}, space.New(space.Props{}, space.Value(row.node)))
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(body, `data-antgo-space-kind="space"`) != row.root || strings.Contains(body, `data-antgo-semantic-part="item"`) != row.item {
				t.Fatal(body)
			}
		})
	}
	body, _, err := prepare(t, antgo.Options{}, config.Props{}, space.New(space.Props{}, nil, nil))
	if err != nil || !strings.Contains(body, `data-antgo-space-kind="space"`) || strings.Contains(body, `data-antgo-semantic-part="item"`) {
		t.Fatal(err, body)
	}
}
func TestSeparatorsKeepZeroAndOpaqueEmptyBoundary(t *testing.T) {
	for _, row := range []struct {
		sep  content.Node
		span int
		zero bool
	}{{content.Number(0), 0, true}, {content.Bool(false), 0, false}, {content.Text(""), 0, false}, {content.Bool(true), 1, false}, {content.View(antgo.Group()), 1, false}, {content.Text("|"), 1, false}} {
		body, _, err := prepare(t, antgo.Options{}, config.Props{}, space.New(space.Props{Separator: row.sep, Split: content.Text("legacy")}, space.Child(), antgo.Text("A")))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Count(body, `data-antgo-semantic-part="separator"`) != row.span || strings.Contains(body, `</div>0<div`) != row.zero || strings.Contains(body, "legacy</span>") {
			t.Fatal(body)
		}
	}
}
func TestSpaceSizeOrientationAndRootPriority(t *testing.T) {
	body, head, err := prepare(t, antgo.Options{}, config.Props{Space: &config.SpaceConfig{Config: semantic.Config{Style: semantic.Style{"column-gap": "19px"}}, Size: "large"}, ComponentSize: config.Small}, space.New(space.Props{Size: [2]any{12, 0}, Wrap: true, Vertical: option.Some(true), Orientation: space.Horizontal, Style: semantic.Style{"column-gap": "23px", "flex-wrap": "nowrap"}}, antgo.Text("A")))
	if err != nil {
		t.Fatal(err)
	}
	for _, needle := range []string{`data-antgo-space-orientation="horizontal"`, `data-antgo-space-align="center"`, `data-antgo-reset="false"`} {
		if !strings.Contains(body, needle) {
			t.Fatal(body)
		}
	}
	if !strings.Contains(head, "column-gap:23px;") || !strings.Contains(head, "flex-wrap:nowrap;") || strings.Contains(head, "row-gap:0px") {
		t.Fatal(head)
	}
}
func TestSemanticMergedPropsAreClonedBeforeIDsAndKeepPresence(t *testing.T) {
	calls := 0
	resolve := func(info semantic.Info) semantic.Slots {
		calls++
		p := info.Props.(space.Props)
		if p.ID != "" || p.PrefixCls != "" || p.Size != "large" || p.Orientation != space.Horizontal || p.Align != "center" || p.ClassNames != nil || p.Style != nil {
			t.Fatal("incorrect merged props", p)
		}
		return semantic.Slots{Styles: semantic.Styles{"root": {"padding": "9px"}, "item": {"color": "red"}}}
	}
	reg, err := semantic.NewRegistry(semantic.Definition{Name: "go:space-semantic@1", Component: "Space", Resolve: resolve})
	if err != nil {
		t.Fatal(err)
	}
	ref, _ := reg.Ref("go:space-semantic@1")
	_, head, err := prepare(t, antgo.Options{Semantics: reg}, config.Props{Space: &config.SpaceConfig{Config: semantic.Config{Resolve: ref}, Size: "large"}}, space.New(space.Props{ResolveSemantic: resolve}, antgo.Text("child")))
	if err != nil || calls != 2 || !strings.Contains(head, ` > [data-antgo-semantic-part="item"]`) {
		t.Fatal(err, calls, head)
	}
}
func TestCompactNestedSizeAndItemBoundaries(t *testing.T) {
	body, head, err := prepare(t, antgo.Options{}, config.Props{}, space.Compact(space.CompactProps{Size: config.Small}, button.New(button.Props{ID: "a"}, antgo.Text("A")), space.Compact(space.CompactProps{}, button.New(button.Props{ID: "b"}, antgo.Text("B")), button.New(button.Props{ID: "c"}, antgo.Text("C"))), button.New(button.Props{ID: "d", Size: button.Large}, antgo.Text("D"))))
	if err != nil {
		t.Fatal(err)
	}
	for _, needle := range []string{`id="a"`, `data-antgo-btn-size="small"`, `id="b"`, `data-antgo-btn-size="middle"`, `data-antgo-btn-size="large"`, `ant-btn-compact-first-item`, `ant-btn-compact-last-item`} {
		if !strings.Contains(body, needle) {
			t.Fatal(needle, body)
		}
	}
	if strings.Count(head, `data-antgo-shared-style="`+structuralstyles.IDWithIcon("compact", "ant-btn", "css-13xtzji", "ant", "", "")+`"`) != 1 || strings.Count(head, `data-antgo-shared-style="`+structuralstyles.IDWithIcon("button", "ant-btn", "css-13xtzji", "ant", "", "")+`"`) != 1 {
		t.Fatal(head)
	}
}
func TestCompactEmptyValuesAndOnceRendering(t *testing.T) {
	count := 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { count++; _, err := io.WriteString(w, "opaque"); return err })
	for _, row := range []struct {
		node content.Node
		root bool
	}{{content.Bool(true), false}, {content.Null(), false}, {content.Text(""), true}, {content.View(antgo.Group()), true}, {content.Number(0), true}} {
		body, _, err := prepare(t, antgo.Options{}, config.Props{}, space.Compact(space.CompactProps{}, space.Value(row.node)))
		if err != nil || strings.Contains(body, `data-antgo-space-kind="compact"`) != row.root {
			t.Fatal(row, err, body)
		}
	}
	_, _, err := prepare(t, antgo.Options{}, config.Props{}, space.Compact(space.CompactProps{}, child))
	if err != nil || count != 1 {
		t.Fatal(err, count)
	}
}
func TestNoCompactStyleAndTargetLayoutCapsules(t *testing.T) {
	body, _, err := prepare(t, antgo.Options{}, config.Props{}, space.Compact(space.CompactProps{Size: config.Small}, antgo.Region("inside", input.New(input.Props{ID: "inside-input"})), space.NoCompactStyle(antgo.Region("outside", button.New(button.Props{ID: "outside-button"})))))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `data-antgo-layout="{&#34;compact&#34;:`) || !strings.Contains(body, `id="outside" data-antgo-region="outside" data-antgo-revision="1" data-antgo-theme="antgo-theme-root" data-antgo-layout="{&#34;tooltipUnique&#34;:&#34;&#34;}"`) {
		t.Fatal(body)
	}
	if strings.Contains(body, `outside-button&quot;`) {
		t.Fatal(body)
	}
}
func TestButtonRootStyleWinsCompactHookAndAnchorDoesNotInstallIt(t *testing.T) {
	body, head, err := prepare(t, antgo.Options{}, config.Props{}, space.Compact(space.CompactProps{}, button.New(button.Props{ID: "styled", Style: semantic.Style{"border-radius": "13px", "margin-inline-end": "11px", "transition": "none"}}, antgo.Text("A")), button.New(button.Props{}, antgo.Text("B"))))
	if err != nil || !strings.Contains(head, "border-radius:13px;") || !strings.Contains(body, `data-antgo-semantic-owner="styled"`) {
		t.Fatal(err, body, head)
	}
	_, head, err = prepare(t, antgo.Options{}, config.Props{}, space.Compact(space.CompactProps{}, button.New(button.Props{Href: "/safe"}, antgo.Text("anchor"))))
	if err != nil || strings.Contains(head, `data-antgo-shared-style="`+structuralstyles.IDWithIcon("compact", "ant-btn", "css-13xtzji", "ant", "", "")+`"`) || strings.Count(head, `data-antgo-shared-style="`+structuralstyles.IDWithIcon("button", "ant-btn", "css-13xtzji", "ant", "", "")+`"`) != 1 {
		t.Fatal(err, head)
	}
}
func TestAddonOnlyUsesOwnPropsAndCompactContext(t *testing.T) {
	body, head, err := prepare(t, antgo.Options{}, config.Props{ComponentSize: config.Large, ComponentDisabled: option.Some(true), Theme: &theme.Config{Components: map[string]theme.Component{"Addon": {Token: theme.Token{"paddingSM": 19}}}}}, space.Addon(space.AddonProps{ID: "addon", Variant: "filled", Status: "error", Disabled: true, Style: semantic.Style{"border-radius": "12px"}}, antgo.Text("addon")))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `data-antgo-space-size=""`) || strings.Contains(body, ` disabled`) || strings.Contains(body, `aria-disabled`) || !strings.Contains(head, "border-radius:12px;") {
		t.Fatal(body, head)
	}
}
func TestInvalidBeforeChildrenAndNoMutation(t *testing.T) {
	count := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { count++; return nil })
	for _, p := range []space.Props{{Size: "12"}, {Size: []int{1}}, {Vertical: option.Null[bool]()}, {Align: "invalid"}, {Attrs: templ.Attributes{"style": "color:red"}}, {Styles: semantic.Styles{"other": {"color": "red"}}}} {
		_, _, err := prepare(t, antgo.Options{}, config.Props{}, space.New(p, child))
		if err == nil || count != 0 {
			t.Fatal(fmt.Sprint(p), err, count)
		}
	}
}

func TestMixedGoAndUnmarkedTemplTailContextIsKnownBeforeExecution(t *testing.T) {
	count := 0
	tail := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		count++
		return antgo.Region("tail-region", button.New(button.Props{ID: "tail-button"}, antgo.Text("tail"))).Render(ctx, w)
	})
	node := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return space.Compact(space.CompactProps{Size: config.Small}, button.New(button.Props{ID: "first-button"})).Render(templ.WithChildren(ctx, tail), w)
	})
	body, _, err := prepare(t, antgo.Options{}, config.Props{}, node)
	if err != nil || count != 1 {
		t.Fatal(err, count)
	}
	raw := regexp.MustCompile(`data-antgo-layout="([^"]+)"`).FindStringSubmatch(body)
	if len(raw) != 2 {
		t.Fatal(body)
	}
	var layout struct {
		Compact struct {
			Size, Orientation string
			First, Last       bool
		}
	}
	if err = json.Unmarshal([]byte(html.UnescapeString(raw[1])), &layout); err != nil {
		t.Fatal(err)
	}
	if layout.Compact.First || !layout.Compact.Last || layout.Compact.Size != "small" || layout.Compact.Orientation != "horizontal" {
		t.Fatal(layout)
	}
}
