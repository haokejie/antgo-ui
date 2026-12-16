package input_test

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestSearchClonesNativeButtonWithoutButtonSkinOrNestedElement(t *testing.T) {
	attrs := templ.Attributes{"type": "submit", "name": "own-name", "aria-label": "Own native"}
	style := semantic.Style{"color": "rgb(12,23,34)", "padding": "3px 9px"}
	native := element.New("button", element.Props{ID: "own-native", Class: "own-class", Attrs: attrs, Style: style}, antgo.Text("Native"))
	attrs["type"], style["color"] = "reset", "red"
	s, wire, err := searchBody(t, config.Props{InputSearch: &config.InputSearchConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"button.root": "ignore-search-button"}, Styles: semantic.Styles{"button.root": {"padding": "99px"}}}}}, input.Search(input.SearchProps{Props: input.Props{ID: "query", Size: "small", Variant: config.Filled}, EnterButton: native}))
	if err != nil {
		t.Fatal(err)
	}
	if wire.Search.Kind != "native" || wire.Search.ButtonID != "own-native" || strings.Count(s, "<button") != 1 || strings.Contains(s, `data-antgo-component="button"`) {
		t.Fatal(s, wire.Search)
	}
	tag := regexp.MustCompile(`<button[^>]*>`).FindString(s)
	if !strings.Contains(tag, `class="own-class"`) || !strings.Contains(tag, `type="submit"`) || strings.Contains(tag, "ant-input-search-btn") || strings.Contains(tag, "ignore-search-button") {
		t.Fatal(tag)
	}
}

func TestSearchRecognizesLegacyNativeDeclarationAndLeavesTypeUnspecified(t *testing.T) {
	native := element.HTML("button")(templ.Attributes{"id": "own-native", "class": "legacy", "disabled": false}, antgo.Text("Native"))
	s, wire, err := searchBody(t, config.Props{ComponentDisabled: option.Some(true)}, input.Search(input.SearchProps{Props: input.Props{ID: "query", Disabled: option.Some(false)}, EnterButton: content.View(native)}))
	if err != nil {
		t.Fatal(err)
	}
	tag := regexp.MustCompile(`<button[^>]*>`).FindString(s)
	if wire.Search.Kind != "native" || strings.Contains(tag, ` type=`) || strings.Contains(tag, ` disabled`) || !strings.Contains(tag, `class="legacy"`) {
		t.Fatal(tag, wire.Search)
	}
}

func TestSearchClonesAntdDeclarationWithoutChangingOriginalOrSharingKeys(t *testing.T) {
	renders := 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		renders++
		_, err := io.WriteString(w, "Custom")
		return err
	})
	p := button.Props{Key: key.String("original"), Class: "own-class", Type: button.Primary, Size: button.Large, Variant: button.Outlined, Color: "danger", Styles: semantic.Styles{"root": {"color": "purple"}}}
	decl := button.New(p, child)
	p.Styles["root"]["color"] = "red"
	body := antgo.Group(decl, input.Search(input.SearchProps{Props: input.Props{ID: "q1", Size: "small"}, EnterButton: decl}), input.Search(input.SearchProps{Props: input.Props{ID: "q2", Size: "large"}, EnterButton: decl}))
	s, wire, err := searchBody(t, config.Props{}, body)
	if err != nil {
		t.Fatal(err)
	}
	if renders != 3 || wire.Search.Kind != "antd" || strings.Count(s, "<button") != 3 || !strings.Contains(s, `data-antgo-state-key="id-q1-search-button"`) || !strings.Contains(s, `data-antgo-state-key="id-q2-search-button"`) {
		t.Fatal(renders, s)
	}
	for _, id := range []string{"q1-search-button", "q2-search-button"} {
		tag := regexp.MustCompile(`<button[^>]*id="` + id + `"[^>]*>`).FindString(s)
		if !strings.Contains(tag, "ant-input-search-btn") || !strings.Contains(tag, `data-antgo-btn-color="danger"`) || !strings.Contains(tag, `data-antgo-btn-variant="outlined"`) {
			t.Fatal(tag)
		}
	}
}

func TestSearchLoadingReplacesWholeClonedAntdLoadingObject(t *testing.T) {
	for _, loading := range []bool{false, true} {
		clone := button.New(button.Props{Loading: button.LoadingConfig{Active: true, Delay: 150, Icon: antgo.Text("OWN-LOADING")}}, antgo.Text("Own"))
		s, _, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{Props: input.Props{ID: "query"}, EnterButton: clone, Loading: loading}))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(s, "OWN-LOADING") == loading || strings.Contains(s, `data-antgo-loading-delay="150"`) == loading {
			t.Fatal(loading, s)
		}
	}
}

func TestClonedButtonResolverReceivesMergedFiniteIndependentSnapshots(t *testing.T) {
	calls := 0
	buttonProps := button.Props{Color: "danger", Variant: button.Solid, Class: "own-class", Styles: semantic.Styles{"root": {"padding": "3px"}}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(button.Props)
		calls++
		if p.Size != button.Small || p.Type != button.Default || p.Shape != button.DefaultShape || !p.Danger || p.Color != "danger" || p.Variant != button.Solid || p.IconPlacement != button.Start || !strings.Contains(p.Class, "ant-input-search-btn") || p.ID != "" || p.Styles["root"]["padding"] != "3px" {
			t.Fatalf("resolver received internal/raw or mutated props: %+v", p)
		}
		p.Styles["root"]["padding"] = "99px"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "own-resolved"}, Styles: semantic.Styles{"root": {"color": "purple"}}}
	}}
	s, _, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{Props: input.Props{ID: "query", Size: "small"}, EnterButton: button.New(buttonProps, antgo.Text("Own"))}))
	if err != nil || calls != 10 || !strings.Contains(s, "own-resolved") {
		t.Fatal(err, calls, s)
	}
}

func TestNativeButtonEventBindingAndReservedAttributesAreValidated(t *testing.T) {
	for _, props := range []element.Props{
		{Attrs: templ.Attributes{"data-antgo-search-control": "native"}},
		{Disabled: option.Null[bool]()},
		{Events: event.DOMEvents{{Type: event.MouseDown}}},
	} {
		app, _ := antgo.New(antgo.Options{})
		_, err := app.Prepare(context.Background(), antgo.PageProps{}, input.Search(input.SearchProps{EnterButton: element.New("button", props, antgo.Text("Own"))}))
		if err == nil {
			t.Fatal("invalid native button declaration accepted", props)
		}
	}
}

func TestSearchRejectsNullDisabledOnOriginalAntdButton(t *testing.T) {
	app, _ := antgo.New(antgo.Options{})
	_, err := app.Prepare(context.Background(), antgo.PageProps{}, input.Search(input.SearchProps{Props: input.Props{Disabled: option.Some(false)}, EnterButton: button.New(button.Props{Disabled: option.Null[bool]()}, antgo.Text("Own"))}))
	if err == nil {
		t.Fatal("cloning swallowed the original Button's invalid null disabled")
	}
}

func TestLegacyNativeClonePreservesTemplBooleanAttributeForms(t *testing.T) {
	for _, tc := range []struct {
		value any
		want  bool
	}{
		{nil, false}, {false, false}, {true, true}, {templ.KV(false, true), false}, {templ.KV(true, true), true},
		{func() bool { return false }, false}, {func() bool { return true }, true},
		{(*string)(nil), false}, {(*int)(nil), false}, {"", true}, {0, true},
	} {
		native := element.HTML("button")(templ.Attributes{"disabled": tc.value}, antgo.Text("Own"))
		s, _, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{EnterButton: native}))
		if err != nil {
			t.Fatal(err)
		}
		tag := regexp.MustCompile(`<button[^>]*>`).FindString(s)
		if strings.Contains(tag, " disabled") != tc.want {
			t.Fatalf("%T want disabled=%v: %s", tc.value, tc.want, tag)
		}
	}
}

func TestLegacyNativeCloneOwnedAttributesUseHTMLCaseRules(t *testing.T) {
	native := element.HTML("button")(templ.Attributes{"ID": "own-uppercase", "CLASS": "own-uppercase-class", "DISABLED": false}, antgo.Text("Own"))
	s, wire, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{EnterButton: native}))
	if err != nil {
		t.Fatal(err)
	}
	if wire.Search.ButtonID != "own-uppercase" || !strings.Contains(s, `class="own-uppercase-class"`) {
		t.Fatal(s, wire)
	}
	app, _ := antgo.New(antgo.Options{})
	_, err = app.Prepare(context.Background(), antgo.PageProps{}, input.Search(input.SearchProps{EnterButton: element.HTML("button")(templ.Attributes{"id": "one", "ID": "two"}, antgo.Text("Own"))}))
	if err == nil {
		t.Fatal("ambiguous case aliases accepted")
	}
}
