package empty_test

import (
	"bytes"
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"
)

func prepare(t *testing.T, options antgo.Options, props config.Props, node templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(options)
	if err != nil {
		return "", "", err
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: props}, node)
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
func TestDescriptionAndImagePresence(t *testing.T) {
	for _, row := range []struct {
		name    string
		n       content.Node
		present bool
		value   string
	}{{"unset", content.Node{}, true, "No data"}, {"null", content.Null(), false, ""}, {"false", content.Bool(false), false, ""}, {"empty", content.Text(""), false, ""}, {"true", content.Bool(true), true, ""}, {"zero", content.Number(0), true, "0"}, {"fragment", content.View(antgo.Group()), true, ""}, {"text", content.Text("<text>"), true, "&lt;text&gt;"}} {
		t.Run(row.name, func(t *testing.T) {
			body, _, err := prepare(t, antgo.Options{}, config.Props{}, empty.New(empty.Props{Description: row.n}))
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(body, `data-antgo-semantic-part="description"`) != row.present {
				t.Fatal(body)
			}
			if row.present && !strings.Contains(body, ">"+row.value+"</div>") {
				t.Fatal(body)
			}
		})
	}
	for _, row := range []struct {
		name        string
		n           content.Node
		svg, normal bool
		needle      string
	}{{"unset", content.Node{}, true, false, ""}, {"null", content.Null(), true, false, ""}, {"false", content.Bool(false), false, false, ""}, {"true", content.Bool(true), false, false, ""}, {"zero", content.Number(0), false, false, ">0</div>"}, {"empty", content.Text(""), false, false, `<img draggable="false" alt="No data">`}, {"simple", empty.PresentedImageSimple(), true, true, ""}, {"view", content.View(empty.SimpleImage()), true, false, ""}} {
		t.Run("image-"+row.name, func(t *testing.T) {
			body, _, err := prepare(t, antgo.Options{}, config.Props{}, empty.New(empty.Props{Image: row.n}))
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(body, "<svg") != row.svg || strings.Contains(body, "ant-empty-normal") != row.normal || !strings.Contains(body, row.needle) {
				t.Fatal(body)
			}
		})
	}
}
func TestLocalizedTitleAndAlt(t *testing.T) {
	language, err := locale.EnUS().With(map[string]any{"Empty": map[string]any{"description": ""}})
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range []struct {
		language   locale.Locale
		desc       content.Node
		alt, title string
	}{{locale.ZhCN(), content.Text("自定义"), "自定义", "暂无数据"}, {locale.EnUS(), content.Number(0), "empty", "No data"}, {language, content.Node{}, "", "Empty"}, {locale.EnUS(), content.Text(""), "", "No data"}} {
		body, _, err := prepare(t, antgo.Options{}, config.Props{Locale: row.language}, antgo.Group(empty.New(empty.Props{Image: content.Text("/a.png?a=1&b=2"), Description: row.desc}), empty.New(empty.Props{Description: row.desc})))
		if err != nil {
			t.Fatal(err)
		}
		for _, needle := range []string{`alt="` + row.alt + `"`, `<title>` + row.title + `</title>`, `src="/a.png?a=1&amp;b=2"`} {
			if !strings.Contains(body, needle) {
				t.Fatal(needle, body)
			}
		}
	}
}
func TestSlotsExecuteOnceAndHiddenNever(t *testing.T) {
	count := 0
	slot := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { count++; _, err := io.WriteString(w, "slot"); return err })
	for _, visible := range []bool{false, true} {
		count = 0
		body, _, err := prepare(t, antgo.Options{}, config.Props{}, empty.New(empty.Props{HasFooter: option.Some(visible)}, slot))
		if err != nil {
			t.Fatal(err)
		}
		want := 0
		if visible {
			want = 1
		}
		if count != want || strings.Contains(body, `data-antgo-semantic-part="footer"`) != visible {
			t.Fatal(count, body)
		}
	}
	count = 0
	_, _, err := prepare(t, antgo.Options{}, config.Props{}, empty.New(empty.Props{Image: content.View(slot), Description: content.View(slot)}, slot))
	if err != nil || count != 3 {
		t.Fatal(err, count)
	}
	body, _, err := prepare(t, antgo.Options{}, config.Props{}, empty.New(empty.Props{HasFooter: option.Some(true)}))
	if err != nil || !strings.Contains(body, `data-antgo-semantic-part="footer"></div>`) {
		t.Fatal(err, body)
	}
	sentinel := errors.New("selected view failed")
	_, _, err = prepare(t, antgo.Options{}, config.Props{}, empty.New(empty.Props{Image: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return sentinel }))}))
	if !errors.Is(err, sentinel) {
		t.Fatal(err)
	}
}
func TestProviderRegisteredImageAndWholeReplacement(t *testing.T) {
	count := 0
	reg, err := content.NewRegistry(content.Definition{Name: "go:picture@1", Content: templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		count++
		_, err := io.WriteString(w, "registered-picture")
		return err
	})})
	if err != nil {
		t.Fatal(err)
	}
	ref, _ := reg.Ref("go:picture@1")
	child := config.Provider(config.Props{Empty: &config.EmptyConfig{}}, empty.New(empty.Props{ID: "reset"}))
	body, _, err := prepare(t, antgo.Options{Contents: reg}, config.Props{Empty: &config.EmptyConfig{Config: semantic.Config{Class: "parent-class"}, Image: content.Use(ref)}}, antgo.Group(empty.New(empty.Props{ID: "inherit", Image: content.Null()}), empty.New(empty.Props{ID: "hidden", Image: content.Bool(false)}), child))
	if err != nil {
		t.Fatal(err)
	}
	if count != 1 || strings.Count(body, "parent-class") != 4 || strings.Count(body, "<svg") != 1 {
		t.Fatal(count, body)
	}
	_, _, err = prepare(t, antgo.Options{}, config.Props{Empty: &config.EmptyConfig{Image: content.Use(ref)}}, empty.New(empty.Props{}))
	if err == nil {
		t.Fatal("missing registry accepted")
	}
	_, _, err = prepare(t, antgo.Options{}, config.Props{Empty: &config.EmptyConfig{Image: content.View(antgo.Text("not serializable"))}}, empty.New(empty.Props{}))
	if err == nil {
		t.Fatal("Provider local view accepted")
	}
}
func TestSemanticsReceiveRawPropsAndPriority(t *testing.T) {
	seen := 0
	resolver := func(info semantic.Info) semantic.Slots {
		p := info.Props.(empty.Props)
		seen++
		if p.ID != "" || p.Image.IsSet() || p.Description.IsSet() || p.PrefixCls != "" {
			t.Fatalf("normalized props %v", p)
		}
		p.Style["outline-offset"] = "99px"
		return semantic.Slots{Styles: semantic.Styles{"root": {"outline-offset": "6px"}, "image": {"height": "66px"}}}
	}
	props := empty.Props{Style: semantic.Style{"outline-offset": "8px"}, ResolveSemantic: resolver}
	body, head, err := prepare(t, antgo.Options{}, config.Props{Empty: &config.EmptyConfig{Config: semantic.Config{Style: semantic.Style{"outline-offset": "3px"}, Styles: semantic.Styles{"root": {"outline-offset": "2px"}, "image": {"height": "54px"}}}}}, empty.New(props))
	if err != nil {
		t.Fatal(err)
	}
	if seen != 1 || props.Style["outline-offset"] != "8px" || !strings.Contains(head, "outline-offset:8px;") || !strings.Contains(head, "height:66px;") || strings.Contains(body, ` style=`) {
		t.Fatal(seen, head, body)
	}
	_, head, err = prepare(t, antgo.Options{}, config.Props{Empty: &config.EmptyConfig{Config: semantic.Config{Styles: semantic.Styles{"image": {"height": "54px"}}}}}, empty.New(empty.Props{ImageStyle: semantic.Style{"height": "120px"}}))
	if err != nil || !strings.Contains(head, "height:54px;") {
		t.Fatal(err, head)
	}
}
func TestWarningsArePresenceBasedAndProductionSilent(t *testing.T) {
	for _, row := range []struct {
		dev   bool
		style semantic.Style
		count int
	}{{true, nil, 0}, {true, semantic.Style{}, 1}, {false, semantic.Style{}, 0}} {
		warnings := []antgo.Warning{}
		_, _, err := prepare(t, antgo.Options{Development: row.dev, WarningHandler: func(w antgo.Warning) { warnings = append(warnings, w) }}, config.Props{}, empty.New(empty.Props{ImageStyle: row.style}))
		if err != nil || len(warnings) != row.count {
			t.Fatal(err, warnings)
		}
	}
}
func TestInvalidBeforeSelectedContent(t *testing.T) {
	count := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { count++; return nil })
	for _, props := range []empty.Props{{Image: content.Text("javascript:alert(1)")}, {Image: content.Text("data:text/html,hello")}, {Image: content.Text("https://x/\n")}, {HasFooter: option.Null[bool]()}, {Styles: semantic.Styles{"wrong": {"color": "red"}}}, {Attrs: templ.Attributes{"onclick": "x"}}, {ID: "one", Ref: empty.NewRef("two")}, {Image: content.Use(content.Ref{})}} {
		_, _, err := prepare(t, antgo.Options{}, config.Props{}, empty.New(props, child))
		if err == nil || count != 0 {
			t.Fatal(props, err, count)
		}
	}
}

func TestUnusedEmptyDoesNotRejectExistingCSSOnlyPalette(t *testing.T) {
	props := config.Props{Theme: &theme.Config{Token: theme.Token{"colorFill": "currentColor"}}}
	_, head, err := prepare(t, antgo.Options{}, props, antgo.Text("no Empty resource"))
	if err != nil || strings.Contains(head, "--antgo-empty-") {
		t.Fatal(err, head)
	}
	if _, _, err = prepare(t, antgo.Options{}, props, empty.New(empty.Props{})); err == nil {
		t.Fatal("unsupported consumed color silently converted")
	}
}

func TestSemanticRulesOwnOnlyDirectParts(t *testing.T) {
	_, head, err := prepare(t, antgo.Options{}, config.Props{}, empty.New(empty.Props{ID: "outer", Styles: semantic.Styles{"image": {"height": "30px"}, "description": {"color": "red"}, "footer": {"margin-top": "28px"}}}, empty.New(empty.Props{ID: "inner"}, antgo.Text("inner footer"))))
	if err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{"image", "description", "footer"} {
		if !strings.Contains(head, `[data-antgo-semantic-owner="outer"][data-antgo-semantic-state="static"] > [data-antgo-semantic-part="`+part+`"]`) {
			t.Fatal(part, head)
		}
	}
}

func TestProviderSemanticReferenceSeesRawProps(t *testing.T) {
	calls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:empty-styles@1", Component: "Empty", Resolve: func(info semantic.Info) semantic.Slots {
		calls++
		p := info.Props.(empty.Props)
		if p.ID != "" || p.PrefixCls != "" || p.Image.IsSet() || p.Description.IsSet() {
			t.Fatal("normalized Provider info", p)
		}
		p.Style["outline-offset"] = "99px"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider-function"}, Styles: semantic.Styles{"root": {"outline-offset": "2px"}, "image": {"height": "58px"}}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:empty-styles@1")
	if err != nil {
		t.Fatal(err)
	}
	props := empty.Props{Style: semantic.Style{"outline-offset": "8px"}}
	body, head, err := prepare(t, antgo.Options{Semantics: registry}, config.Props{Empty: &config.EmptyConfig{Config: semantic.Config{Resolve: ref, Style: semantic.Style{"outline-offset": "3px"}}}}, empty.New(props))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || props.Style["outline-offset"] != "8px" || !strings.Contains(body, "provider-function") || !strings.Contains(head, "outline-offset:8px;") || !strings.Contains(head, "height:58px;") {
		t.Fatal(calls, body, head)
	}
}

func TestRawSemanticPropsPreserveNilMapsAndSlices(t *testing.T) {
	count := 0
	check := func(info semantic.Info) semantic.Slots {
		count++
		p := info.Props.(empty.Props)
		if p.Attrs != nil || p.Events != nil || p.ClassNames != nil || p.Styles != nil || p.Style != nil || p.ImageStyle != nil {
			t.Fatal("raw absence normalized", p)
		}
		return semantic.Slots{}
	}
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:empty-raw@1", Component: "Empty", Resolve: check})
	if err != nil {
		t.Fatal(err)
	}
	ref, _ := registry.Ref("go:empty-raw@1")
	_, _, err = prepare(t, antgo.Options{Semantics: registry}, config.Props{Empty: &config.EmptyConfig{Config: semantic.Config{Resolve: ref}}}, empty.New(empty.Props{ResolveSemantic: check}))
	if err != nil || count != 2 {
		t.Fatal(err, count)
	}
}

func TestIllustrationColorsAreNativeAttributesWithoutInheritedPrivateVariables(t *testing.T) {
	body, head, err := prepare(t, antgo.Options{}, config.Props{}, empty.New(empty.Props{Image: empty.PresentedImageSimple()}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(head, "--antgo-empty-") || strings.Contains(body, "var(--antgo-empty-") {
		t.Fatal("illustration palette escaped into inherited CSS variables")
	}
	for _, part := range []string{`data-antgo-empty-fill="simpleShadow"`, `data-antgo-empty-stroke="simpleBorder"`, `data-antgo-empty-fill="simpleContent"`} {
		if !strings.Contains(body, part) {
			t.Fatalf("missing native illustration color binding %s", part)
		}
	}
}
