package typography_test

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	ty "github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func renderTypographySSR(t *testing.T, component templ.Component, warnings *[]antgo.Warning) (*antgo.PreparedPage, string, string, string) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(warning antgo.Warning) {
		if warnings != nil {
			*warnings = append(*warnings, warning)
		}
	}})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		t.Fatal(err)
	}
	var body, head, scripts bytes.Buffer
	for _, part := range []struct {
		component templ.Component
		output    *bytes.Buffer
	}{{page.Body(), &body}, {page.Head(), &head}, {page.Scripts(), &scripts}} {
		if err := part.component.Render(t.Context(), part.output); err != nil {
			t.Fatal(err)
		}
	}
	return page, body.String(), head.String(), scripts.String()
}

var typographyTag = regexp.MustCompile(`<([A-Za-z][A-Za-z0-9:-]*)\b[^>]*>`)
var typographyAttribute = regexp.MustCompile(`([A-Za-z_:][A-Za-z0-9_:.-]*)(?:="([^"]*)")?`)

func typographyTagAttributes(raw, tag string) map[string]string {
	attrs := map[string]string{}
	for _, match := range typographyAttribute.FindAllStringSubmatch(raw[len(tag)+1:], -1) {
		attrs[match[1]] = html.UnescapeString(match[2])
	}
	return attrs
}
func typographyVisibleRoot(t *testing.T, body, owner string) (string, map[string]string) {
	t.Helper()
	for _, match := range typographyTag.FindAllStringSubmatch(body, -1) {
		attrs := typographyTagAttributes(match[0], match[1])
		if _, root := attrs["data-antgo-typography-root"]; root && attrs["data-antgo-typography-owner"] == owner+"-source" {
			return match[1], attrs
		}
	}
	t.Fatal("missing actual Typography root", owner)
	return "", nil
}
func typographyPayload(t *testing.T, body, id string) protocol.TypographyConfig {
	t.Helper()
	for _, match := range typographyTag.FindAllStringSubmatch(body, -1) {
		attrs := typographyTagAttributes(match[0], match[1])
		if match[1] == "template" && attrs["id"] == id+"-source" && attrs["data-antgo-component"] == "typography" {
			wire, err := protocol.Decode[protocol.TypographyConfig]("TypographyConfig", []byte(attrs["data-antgo-props"]))
			if err != nil {
				t.Fatal(err)
			}
			return wire
		}
	}
	t.Fatal("missing actual Typography controller", id)
	return protocol.TypographyConfig{}
}
func typographyResources(t *testing.T, scripts string) []string {
	t.Helper()
	match := regexp.MustCompile(`<script\b[^>]*id="antgo-config"[^>]*>([\s\S]*?)</script>`).FindStringSubmatch(scripts)
	if len(match) != 2 {
		t.Fatal("missing page bootstrap")
	}
	wire, err := protocol.Decode[protocol.PageConfig]("PageConfig", []byte(match[1]))
	if err != nil {
		t.Fatal(err)
	}
	return wire.Resources
}

func TestTypographySSRPreparesEachGoRoleOnceAndCollectsRealChildResources(t *testing.T) {
	calls := map[string]int{}
	view := func(name, owner, part string, child templ.Component) content.Node {
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			calls[name]++
			role, ok := ty.ContentRole(ctx)
			if !ok || role.Owner != owner || role.Part != part || role.Index != 0 {
				t.Fatalf("%s received wrong content role: %+v", name, role)
			}
			return child.Render(ctx, w)
		}))
	}
	plain := view("ordinary", "ty-article", "content", antgo.Text("ordinary Go content"))
	component := antgo.Group(
		ty.New(ty.Props{ID: "ty-article"}, plain.Component()),
		ty.Paragraph(ty.ParagraphProps{Props: ty.Props{ID: "ty-roles", Content: view("content", "ty-roles", "content", input.New(input.Props{ID: "ty-child-input", DefaultValue: option.Some("draft")}))},
			Editable: ty.EditConfig{Icon: view("edit", "ty-roles", "edit-icon", antgo.Text("edit")), EnterIcon: view("enter", "ty-roles", "enter-icon", antgo.Text("enter")), AutoSize: false},
			Copyable: ty.CopyConfig{Icon: []content.Node{view("copy", "ty-roles", "copy-ready-icon", antgo.Text("copy")), view("copied", "ty-roles", "copy-copied-icon", antgo.Text("copied"))}},
		}),
	)
	page, body, head, scripts := renderTypographySSR(t, component, nil)
	for _, role := range []string{"ordinary", "content", "edit", "enter", "copy", "copied"} {
		if calls[role] != 1 {
			t.Fatalf("%s rendered %d times", role, calls[role])
		}
	}
	if strings.Count(body, `id="ty-child-input"`) != 1 || strings.Count(body, `id="ty-roles-source-input"`) != 1 || !strings.Contains(body, `data-antgo-typography-source="editor"`) {
		t.Fatal("real Go input or inactive editor source was duplicated or lost")
	}
	if !strings.Contains(body, `aria-label="Copy"`) || !strings.Contains(body, `data-antgo-component="tooltip"`) {
		t.Fatal("native scalar copy title was lost before reaching its real Tooltip")
	}
	for _, resource := range []string{"typography", "input", "tooltip"} {
		if !slices.Contains(typographyResources(t, scripts), resource) {
			t.Fatal("missing collected child resource", resource)
		}
	}
	if !strings.Contains(head, "--ant-typography-title-margin-top") || strings.Contains(body, ` style="`) {
		t.Fatal("Typography styles were not collected through the CSP stylesheet path")
	}
	if err := antgo.Group(page.Head(), page.Body(), page.Scripts(), page.Body()).Render(t.Context(), io.Discard); err != nil {
		t.Fatal(err)
	}
	for name, count := range calls {
		if count != 1 {
			t.Fatal("prepared page re-executed Go business content", name, count)
		}
	}
}

func TestTypographySSRScalarNodesDecorationsAndInvalidTitleMatchNative(t *testing.T) {
	var warnings []antgo.Warning
	_, body, _, _ := renderTypographySSR(t, antgo.Group(
		ty.Text(ty.TextProps{Props: ty.Props{ID: "ty-zero", Content: content.Number(0)}, Copyable: true}),
		ty.Text(ty.TextProps{Props: ty.Props{ID: "ty-false", Content: content.Bool(false)}, Copyable: true}),
		ty.Text(ty.TextProps{Props: ty.Props{ID: "ty-nodes", Nodes: []content.Node{content.Number(0), content.Bool(false), content.Null(), {}, content.Text("A")}}, Copyable: true}),
		ty.Text(ty.TextProps{Props: ty.Props{ID: "ty-empty-nodes", Nodes: []content.Node{}}, Copyable: true}),
		ty.Text(ty.TextProps{Props: ty.Props{ID: "ty-decorated", Content: content.Text("decorated")}, Strong: true, Underline: true, Delete: true, Code: true, Mark: true, Keyboard: true, Italic: true}),
		ty.Title(ty.TitleProps{BlockProps: ty.BlockProps{Props: ty.Props{ID: "ty-invalid-title", Content: content.Text("heading")}}, Level: option.Some(2.5)}),
	), &warnings)
	for _, test := range []struct {
		id, kind string
		iconOnly bool
	}{{"ty-zero", "number", false}, {"ty-false", "boolean", true}, {"ty-nodes", "array", false}, {"ty-empty-nodes", "array", false}} {
		wire := typographyPayload(t, body, test.id)
		if wire.Children.Kind != test.kind || wire.Copy == nil || wire.Copy.IconOnly != test.iconOnly {
			t.Fatal("scalar/array renderability changed at actual SSR", test.id, wire.Children, wire.Copy)
		}
	}
	if !strings.Contains(body, `>0<span`) || !strings.Contains(body, `>0A<span`) || strings.Contains(body, `>false<`) {
		t.Fatal("zero, false or mixed Nodes changed their visible text")
	}
	if !strings.Contains(body, `<i><kbd><mark><code><del><u><strong>decorated</strong></u></del></code></mark></kbd></i>`) {
		t.Fatal("actual seven-decoration DOM order changed")
	}
	tag, _ := typographyVisibleRoot(t, body, "ty-invalid-title")
	if tag != "h1" || len(warnings) != 1 || warnings[0].Component != "Typography.Title" || !strings.Contains(warnings[0].Message, "Title only accept") {
		t.Fatal("invalid title level did not warn and render native h1", tag, warnings)
	}
}

func TestTypographySSRNormalAndEditingRootsKeepTheirNativeAttributeBoundary(t *testing.T) {
	for _, editing := range []bool{false, true} {
		t.Run(map[bool]string{false: "normal", true: "editing"}[editing], func(t *testing.T) {
			_, body, _, scripts := renderTypographySSR(t, ty.Title(ty.TitleProps{Level: option.Some(2.0), BlockProps: ty.BlockProps{
				Props: ty.Props{ID: "ty-boundary", Class: "caller-class", RootClass: "caller-root", Attrs: templ.Attributes{"aria-label": "caller label", "data-caller": "kept"}, Content: content.Text("normal text")},
				Title: option.Some("caller title"), Type: ty.Danger, Disabled: true,
				Editable: ty.EditConfig{Editing: option.Some(editing), Text: option.Some("edit text"), AutoSize: false},
			}}), nil)
			tag, attrs := typographyVisibleRoot(t, body, "ty-boundary")
			classes := strings.Fields(attrs["class"])
			if !slices.Contains(classes, "caller-class") || slices.Contains(classes, "ant-typography-css-var") {
				t.Fatal("actual root caller class or native CSS-var carrier changed", attrs)
			}
			if editing {
				if tag != "div" || attrs["id"] != "" || attrs["title"] != "" || attrs["aria-label"] != "" || attrs["data-caller"] != "" || slices.Contains(classes, "caller-root") || slices.Contains(classes, "ant-typography-danger") || slices.Contains(classes, "ant-typography-disabled") || !slices.Contains(classes, "ant-typography-edit-content") || !slices.Contains(classes, "ant-typography-h2") {
					t.Fatal("editor forwarded attributes or classes dropped by native Editable", tag, attrs)
				}
			} else if tag != "h2" || attrs["id"] != "ty-boundary" || attrs["title"] != "caller title" || attrs["aria-label"] != "caller label" || attrs["data-caller"] != "kept" || !slices.Contains(classes, "caller-root") || !slices.Contains(classes, "ant-typography-danger") {
				t.Fatal("normal root lost caller attributes", tag, attrs)
			}
			if !strings.Contains(body, `<textarea`) || !strings.Contains(body, `data-antgo-component="input"`) || !strings.Contains(body, `>edit text</textarea>`) || !slices.Contains(typographyResources(t, scripts), "input") {
				t.Fatal("editing used a placeholder instead of the actual TextArea")
			}
		})
	}
}

func TestTypographySSRRejectsUnsupportedSourcesBeforeBusinessContent(t *testing.T) {
	for _, kind := range []string{"empty measurement", "Go async copy text"} {
		t.Run(kind, func(t *testing.T) {
			contentCalls, asyncCalls, measurementCalls := 0, 0, 0
			view := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { contentCalls++; return nil }))
			props := ty.ParagraphProps{Props: ty.Props{ID: "ty-rejected", Content: view}}
			want := "measurement"
			switch kind {
			case "empty measurement":
				props.Ellipsis = ty.EllipsisConfig{Suffix: option.Some("suffix"), Measurement: func(ty.Role) content.Node {
					measurementCalls++
					return content.Node{}
				}}
			case "Go async copy text":
				props.Copyable = ty.CopyConfig{Text: func(context.Context) (string, error) { asyncCalls++; return "async", nil }}
				want = "explicit HTTP source"
			}
			app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
			if err != nil {
				t.Fatal(err)
			}
			_, err = app.Prepare(t.Context(), antgo.PageProps{}, ty.Paragraph(props))
			expectedMeasurements := 0
			if kind == "empty measurement" {
				expectedMeasurements = 1
			}
			if err == nil || !strings.Contains(err.Error(), want) || contentCalls != 0 || asyncCalls != 0 || measurementCalls != expectedMeasurements {
				t.Fatal("unsupported source reached business content or was silently accepted", err, contentCalls, asyncCalls, measurementCalls)
			}
		})
	}
}

func TestCopyTooltipRolesAndDeclaredEnterIcon(t *testing.T) {
	calls := [2]int{}
	title := func(index int, text string) content.Node {
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			role, ok := ty.ContentRole(ctx)
			if !ok || role.Part != "copy-tooltip" || role.Owner != "rich" || role.Index != index {
				t.Fatalf("wrong tooltip source: %#v", role)
			}
			calls[index]++
			return element.HTML("em")(nil, antgo.Text(text)).Render(ctx, w)
		}))
	}
	icon := element.HTML("span")(templ.Attributes{"class": "initial-class", "data-return": "true"}, antgo.Text("Return"))
	node := ty.Paragraph(ty.ParagraphProps{
		Props:    ty.Props{ID: "rich", Content: content.Text("Body")},
		Editable: ty.EditConfig{EnterIcon: content.View(icon)},
		Copyable: ty.CopyConfig{Tooltips: []content.Node{title(0, "before"), title(1, "after")}},
	})
	_, body, _, _ := renderTypographySSR(t, antgo.Group(node, icon), nil)
	if calls != [2]int{1, 1} {
		t.Fatalf("unexpected render counts %v", calls)
	}
	for _, part := range []string{"<em>before</em>", "<em>after</em>", `class="ant-typography-edit-content-confirm"`, `class="initial-class"`, `data-antgo-typography-source="copy-copied-tooltip"`} {
		if strings.Count(body, part) != 1 {
			t.Fatalf("expected one %q in %s", part, body)
		}
	}
}

func TestShimmerDurationsDisabledAndEditing(t *testing.T) {
	cfg := &ty.ShimmerConfig{Duration: [2]float64{1.75, 0.25}}
	title := ty.Title(ty.TitleProps{BlockProps: ty.BlockProps{Props: ty.Props{ID: "sh-title"}, Shimmer: cfg}})
	cfg.Duration = 50
	group := antgo.Group(
		title,
		ty.Text(ty.TextProps{Props: ty.Props{ID: "sh-text"}, Shimmer: true}),
		ty.Paragraph(ty.ParagraphProps{Props: ty.Props{ID: "sh-paragraph"}, Shimmer: ty.ShimmerConfig{Duration: 2}}),
		ty.Link(ty.LinkProps{BlockProps: ty.BlockProps{Props: ty.Props{ID: "sh-link"}, Shimmer: true, Disabled: true}}),
		ty.Text(ty.TextProps{Props: ty.Props{ID: "sh-off"}, Shimmer: false}),
		ty.Text(ty.TextProps{Props: ty.Props{ID: "sh-custom", PrefixCls: "custom-text", Style: semantic.Style{"--ant-typography-shimmer-motion-time": "7"}, Attrs: templ.Attributes{"aria-busy": "false"}}, Shimmer: true}),
		ty.Text(ty.TextProps{Props: ty.Props{ID: "sh-edit"}, Shimmer: true, Editable: ty.EditConfig{Editing: option.Some(true)}}),
	)
	_, body, head, _ := renderTypographySSR(t, group, nil)
	for _, check := range []struct{ id, motion, wait string }{{"sh-text", "1", "1"}, {"sh-title", "1.75", "0.25"}, {"sh-paragraph", "2", "1"}, {"sh-link", "1", "1"}} {
		_, attrs := typographyVisibleRoot(t, body, check.id)
		disabled := check.id == "sh-link"
		if _, leak := attrs["shimmer"]; leak || strings.Contains(attrs["class"], "ant-typography-shimmer") == disabled || (attrs["aria-busy"] == "false") != disabled || (attrs["aria-disabled"] == "true") != disabled {
			t.Fatal(check.id, attrs)
		}
		wire := typographyPayload(t, body, check.id)
		if len(wire.Semantics) != 2 || wire.Semantics[1].Key != "shimmer" {
			t.Fatal(wire.Semantics)
		}
		style := wire.Semantics[1].Styles[0].Properties
		if style["--ant-typography-shimmer-motion-time"] != check.motion || style["--ant-typography-shimmer-wait-time"] != check.wait {
			t.Fatal(check.id, style)
		}
	}
	_, attrs := typographyVisibleRoot(t, body, "sh-custom")
	if !strings.Contains(attrs["class"], "custom-text-shimmer") || attrs["aria-busy"] != "false" || !strings.Contains(head, "--ant-typography-shimmer-motion-time:7;") {
		t.Fatal(attrs)
	}
	for _, id := range []string{"sh-off", "sh-edit"} {
		_, attrs := typographyVisibleRoot(t, body, id)
		if strings.Contains(attrs["class"], "ant-typography-shimmer") || attrs["aria-busy"] != "" {
			t.Fatal(id, attrs)
		}
	}
	if strings.Contains(body, ` style="`) || !strings.Contains(head, "--ant-typography-shimmer-motion-time:1.75;") || !strings.Contains(head, "--ant-typography-shimmer-wait-time:0.25;") {
		t.Fatal("missing CSP-safe timing properties")
	}
}

func TestShimmerRejectsInvalidConfiguration(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, invalid := range []any{"true", ty.ShimmerConfig{Duration: "2s"}, ty.ShimmerConfig{Duration: [3]float64{1, 2, 3}}} {
		if _, err := app.Prepare(t.Context(), antgo.PageProps{}, ty.Text(ty.TextProps{Shimmer: invalid})); err == nil {
			t.Fatal("accepted invalid shimmer", invalid)
		}
	}
}
