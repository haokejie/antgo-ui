package divider_test

import (
	"bytes"
	"context"
	"errors"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"reflect"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func prepare(t *testing.T, options antgo.Options, props antgo.PageProps, child templ.Component) (string, string, error) {
	t.Helper()
	a, err := antgo.New(options)
	if err != nil {
		return "", "", err
	}
	p, err := a.Prepare(context.Background(), props, child)
	if err != nil {
		return "", "", err
	}
	var body, head bytes.Buffer
	if err = p.Body().Render(context.Background(), &body); err != nil {
		return "", "", err
	}
	err = p.Head().Render(context.Background(), &head)
	return body.String(), head.String(), err
}
func TestOrientationPlacementAndChildren(t *testing.T) {
	for _, row := range []struct {
		p                      divider.Props
		direction              config.Direction
		orientation, placement string
	}{
		{divider.Props{}, config.LTR, "horizontal", "center"},
		{divider.Props{Orientation: divider.Horizontal, Vertical: option.Some(true), Type: divider.Vertical}, config.LTR, "horizontal", "center"},
		{divider.Props{Vertical: option.Some(false), Type: divider.Vertical}, config.LTR, "horizontal", "center"},
		{divider.Props{Type: divider.Vertical}, config.LTR, "vertical", "center"},
		{divider.Props{Orientation: "left"}, config.RTL, "horizontal", "end"},
		{divider.Props{TitlePlacement: divider.Right}, config.RTL, "horizontal", "start"},
		{divider.Props{Orientation: "left", TitlePlacement: divider.End}, config.LTR, "horizontal", "end"},
	} {
		body, _, err := prepare(t, antgo.Options{}, antgo.PageProps{Config: config.Props{Direction: row.direction}}, divider.New(row.p, antgo.Text("标题")))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(body, `data-antgo-divider-orientation="`+row.orientation+`"`) || !strings.Contains(body, `data-antgo-divider-placement="`+row.placement+`"`) {
			t.Fatal(body)
		}
		if (row.orientation == "vertical") == strings.Contains(body, `>标题</span>`) {
			t.Fatal(body)
		}
	}
}
func TestOneRenderAndEmptyRail(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, err := io.WriteString(w, "0"); return err })
	body, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{}, child))
	if err != nil || calls != 1 || !strings.Contains(body, ">0</span>") {
		t.Fatal(calls, body, err)
	}
	body, head, err := prepare(t, antgo.Options{}, antgo.PageProps{Nonce: "test"}, divider.New(divider.Props{ID: "empty", ClassNames: semantic.ClassNames{"rail": "custom-rail"}, Styles: semantic.Styles{"root": {"color": "red"}, "rail": {"color": "blue"}}, Style: semantic.Style{"color": "green"}}, antgo.Text("")))
	if err != nil || !strings.Contains(body, "ant-divider-rail custom-rail") || strings.Contains(body, "<span") || !strings.Contains(head, "color:green;") || strings.Contains(body, "style=") {
		t.Fatal(body, head, err)
	}
}

func TestHiddenChildrenNeverRenderOrRegisterAndExplicitPresence(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(_ context.Context, _ io.Writer) error { calls++; return errors.New("hidden child ran") })
	body, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{Orientation: divider.Vertical}, child))
	if err != nil || calls != 0 || !strings.Contains(body, `data-antgo-divider-title="true"`) {
		t.Fatal(calls, body, err)
	}
	wrapped := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return divider.New(divider.Props{Orientation: divider.Vertical, HasTitle: option.Some(true)}).Render(templ.WithChildren(ctx, child), w)
	})
	body, _, err = prepare(t, antgo.Options{}, antgo.PageProps{}, wrapped)
	if err != nil || calls != 0 || !strings.Contains(body, `data-antgo-divider-title="true"`) {
		t.Fatal(calls, body, err)
	}
	_, _, err = prepare(t, antgo.Options{}, antgo.PageProps{}, antgo.Group(divider.New(divider.Props{Orientation: divider.Vertical}, input.New(input.Props{ID: "same-id"})), input.New(input.Props{ID: "same-id"})))
	if err != nil {
		t.Fatal(err)
	}
	body, _, err = prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{HasTitle: option.Some(true)}, antgo.Text("")))
	if err != nil || strings.Count(body, `data-antgo-divider-rail=`) != 2 {
		t.Fatal(body, err)
	}
	body, _, err = prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{HasTitle: option.Some(false)}, child))
	if err != nil || calls != 0 || strings.Contains(body, "<span") {
		t.Fatal(calls, body, err)
	}
	_, _, err = prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{HasTitle: option.Null[bool]()}))
	if err == nil {
		t.Fatal("accepted null HasTitle")
	}
}

func TestGoThenTemplChildrenAreConsumedOnce(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, "templ-child")
		return err
	})
	wrapped := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return divider.New(divider.Props{}, antgo.Text("go-child-")).Render(templ.WithChildren(ctx, child), w)
	})
	body, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, wrapped)
	if err != nil || calls != 1 || strings.Count(body, "go-child-templ-child") != 1 {
		t.Fatal(calls, body, err)
	}
}
func TestProviderSemanticOrderAndImmutableMergedProps(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:divider@1", Component: "Divider", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(divider.Props)
		if p.Orientation != divider.Horizontal || p.TitlePlacement != divider.End || p.Size != config.Small {
			t.Fatalf("merged props: %+v", p)
		}
		p.Styles["root"]["color"] = "bad"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider-function"}, Styles: semantic.Styles{"root": {"color": "orange"}}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:divider@1")
	if err != nil {
		t.Fatal(err)
	}
	props := divider.Props{Styles: semantic.Styles{"root": {"color": "purple"}}, TitlePlacement: divider.Left, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(divider.Props)
		if p.Styles["root"]["color"] != "purple" {
			t.Fatal("provider mutated local props")
		}
		return semantic.Slots{Styles: semantic.Styles{"root": {"color": "blue"}}}
	}, Style: semantic.Style{"color": "green"}}
	body, head, err := prepare(t, antgo.Options{Semantics: registry}, antgo.PageProps{Config: config.Props{Direction: config.RTL, ComponentSize: config.Small, Divider: &semantic.Config{Resolve: ref, Class: "provider", Style: semantic.Style{"color": "red"}}}}, divider.New(props, antgo.Text("text")))
	if err != nil || !strings.Contains(body, "provider-function") || !strings.Contains(head, "color:green;") || props.Styles["root"]["color"] != "purple" {
		t.Fatal(body, head, err)
	}
}
func TestInvalidDeclarationsFail(t *testing.T) {
	for _, props := range []divider.Props{
		{Orientation: "diagonal"}, {Type: "left"}, {TitlePlacement: "unknown"}, {Variant: "double"}, {Size: "huge"},
		{Vertical: option.Null[bool]()}, {OrientationMargin: option.Null[string]()},
		{Styles: semantic.Styles{"unknown": {"color": "red"}}},
		{Style: semantic.Style{"color": "red;display:none"}}, {Styles: semantic.Styles{"rail": {"Color": "red"}}},
		{Ref: divider.NewRef("other"), ID: "here"},
	} {
		if _, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(props)); err == nil {
			t.Fatalf("accepted %+v", props)
		}
	}
}
func TestMarginThemeAndWarnings(t *testing.T) {
	warnings := []antgo.Warning{}
	ref := divider.NewRef("native-divider")
	body, head, err := prepare(t, antgo.Options{Development: true, WarningHandler: func(v antgo.Warning) { warnings = append(warnings, v) }}, antgo.PageProps{Nonce: "nonce", Config: config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("Brand"), Key: "custom-key"}, Components: map[string]theme.Component{"Divider": {Token: theme.Token{"orientationMargin": 0.2, "verticalMarginInline": "2em"}}}}}}, divider.New(divider.Props{Ref: ref, Type: divider.Horizontal, TitlePlacement: divider.Start, OrientationMargin: option.Some("12")}, antgo.Text("margin")))
	if err != nil {
		t.Fatal(err)
	}
	for _, text := range []string{`id="native-divider"`, "custom-key", `data-antgo-divider-margin-start="true"`} {
		if !strings.Contains(body, text) {
			t.Fatal(body)
		}
	}
	for _, text := range []string{"margin-inline-start:12px;", "--brand-divider-orientation-margin:0.2;", "--brand-divider-vertical-margin-inline:2em;", `nonce="nonce"`} {
		if !strings.Contains(head, text) {
			t.Fatal(text, head)
		}
	}
	if ref.ID() != "native-divider" || len(warnings) != 2 {
		t.Fatal(ref.ID(), warnings)
	}
}

// Expectations were independently captured from pinned Ant Design 6.7.4's
// prepareComponentToken/getDefaultComponentToken/getComponentToken, not generated by this engine.
func TestPinnedNativeDividerTokenCases(t *testing.T) {
	for _, row := range []struct {
		name     string
		config   theme.Config
		expected theme.Token
	}{
		{"default", theme.Config{}, theme.Token{"textPaddingInline": "1em", "orientationMargin": 0.05, "verticalMarginInline": float64(8)}},
		{"dark", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}, theme.Token{"textPaddingInline": "1em", "orientationMargin": 0.05, "verticalMarginInline": float64(8)}},
		{"compact", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}}, theme.Token{"textPaddingInline": "1em", "orientationMargin": 0.05, "verticalMarginInline": float64(4)}},
		{"dark+compact", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}}, theme.Token{"textPaddingInline": "1em", "orientationMargin": 0.05, "verticalMarginInline": float64(4)}},
		{"global override", theme.Config{Token: theme.Token{"marginXS": 7}}, theme.Token{"textPaddingInline": "1em", "orientationMargin": 0.05, "verticalMarginInline": float64(7)}},
		{"component override", theme.Config{Components: map[string]theme.Component{"Divider": {Token: theme.Token{"textPaddingInline": 12, "orientationMargin": 0.2, "verticalMarginInline": 17}}}}, theme.Token{"textPaddingInline": float64(12), "orientationMargin": 0.2, "verticalMarginInline": float64(17)}},
		{"explicit zero", theme.Config{Components: map[string]theme.Component{"Divider": {Token: theme.Token{"textPaddingInline": 0, "orientationMargin": 0, "verticalMarginInline": 0}}}}, theme.Token{"textPaddingInline": float64(0), "orientationMargin": float64(0), "verticalMarginInline": float64(0)}},
	} {
		t.Run(row.name, func(t *testing.T) {
			result, err := theme.Resolve(row.config, nil)
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(result.Components["Divider"], row.expected) {
				t.Fatalf("got %#v, native %#v", result.Components["Divider"], row.expected)
			}
		})
	}
}
