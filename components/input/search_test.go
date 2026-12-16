package input_test

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func searchBody(t *testing.T, root config.Props, body templ.Component) (string, protocol.InputConfig, error) {
	return searchBodyWithOptions(t, antgo.Options{}, root, body)
}
func searchBodyWithOptions(t *testing.T, options antgo.Options, root config.Props, body templ.Component) (string, protocol.InputConfig, error) {
	t.Helper()
	app, err := antgo.New(options)
	if err != nil {
		return "", protocol.InputConfig{}, err
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: root}, body)
	if err != nil {
		return "", protocol.InputConfig{}, err
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		return "", protocol.InputConfig{}, err
	}
	text := out.String()
	for _, m := range regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindAllStringSubmatch(text, -1) {
		var raw map[string]json.RawMessage
		if err := json.Unmarshal([]byte(html.UnescapeString(m[1])), &raw); err != nil {
			t.Fatal(err)
		}
		if raw["search"] == nil {
			continue
		}
		var wire protocol.InputConfig
		err := json.Unmarshal([]byte(html.UnescapeString(m[1])), &wire)
		return text, wire, err
	}
	t.Fatal("Search Input descriptor missing", text)
	return "", protocol.InputConfig{}, nil
}

func TestSearchComposesSingleInputButtonAndCompact(t *testing.T) {
	p := input.SearchProps{Props: input.Props{ID: "query", Type: "email", Class: "caller", Attrs: templ.Attributes{"data-query": "root", "aria-label": "Query"}, ClassNames: semantic.ClassNames{"root": "semantic-root", "input": "semantic-input"}, Styles: semantic.Styles{"root": {"color": "red"}, "input": {"font-weight": "600"}}}, EnterButton: true}
	body := input.Search(p)
	p.ClassNames["root"] = "mutated"
	p.Styles["root"]["color"] = "blue"
	s, wire, err := searchBody(t, config.Props{}, body)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(s, `data-antgo-component="input"`) != 1 || strings.Count(s, `data-antgo-component="button"`) != 1 || strings.Count(s, `type="search"`) != 1 {
		t.Fatal(s)
	}
	if wire.Search == nil || wire.Search.RootID != "query-search" || wire.Search.ButtonID != "query-search-button" || !wire.Search.WithButton {
		t.Fatal(wire)
	}
	root := regexp.MustCompile(`<div[^>]*id="query-search"[^>]*>`).FindString(s)
	if !strings.Contains(root, `data-query="root"`) || !strings.Contains(root, "semantic-root") || !strings.Contains(root, "caller") || strings.Contains(root, "mutated") {
		t.Fatal(root)
	}
	native := regexp.MustCompile(`<input[^>]*>`).FindString(s)
	nativeClass := regexp.MustCompile(`(?:^|\s)class="([^"]*)"`).FindStringSubmatch(native)
	if len(nativeClass) != 2 {
		t.Fatal("missing native class", native)
	}
	if !strings.Contains(native, `aria-label="Query"`) || strings.Contains(native, `data-query`) || strings.Contains(nativeClass[1], "semantic-root") || !strings.Contains(nativeClass[1], "semantic-input") {
		t.Fatal(native)
	}
}

func TestSearchGeneratedDOMIdentityDoesNotCreateStableState(t *testing.T) {
	for _, p := range []input.Props{{}, {ID: "query"}, {Ref: input.NewRef("query")}, {Key: key.String("query")}} {
		s, _, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{Props: p}))
		if err != nil {
			t.Fatal(err)
		}
		tag := regexp.MustCompile(`<input[^>]*>`).FindString(s)
		stable := p.ID != "" || p.Ref.ID() != "" || p.Key.IsSet()
		if strings.Contains(tag, `data-antgo-state-key=""`) == stable {
			t.Fatalf("stable=%v %s", stable, tag)
		}
	}
}

func TestSearchInputOnlyVariantDoesNotChangeButtonVariant(t *testing.T) {
	s, wire, err := searchBody(t, config.Props{Input: &config.InputConfig{Variant: config.Filled}}, input.Search(input.SearchProps{Props: input.Props{ID: "query"}, EnterButton: true}))
	if err != nil {
		t.Fatal(err)
	}
	if wire.Variant != "filled" || !strings.Contains(s, `data-antgo-search-variant="outlined"`) || !strings.Contains(s, `data-antgo-btn-variant="solid"`) {
		t.Fatal(s, wire)
	}
	for _, v := range []config.Variant{config.Filled, config.Borderless, config.Underlined} {
		s, _, err = searchBody(t, config.Props{Variant: v}, input.Search(input.SearchProps{Props: input.Props{ID: "query"}, EnterButton: content.Text("Go")}))
		if err != nil || !strings.Contains(s, `data-antgo-btn-variant="text"`) {
			t.Fatal(err, s)
		}
	}
}

func TestSearchFormOwnsOnlyNativeInput(t *testing.T) {
	type values struct {
		Query string `json:"query"`
	}
	ref := form.NewRef("search-form", option.Some(values{Query: "from form"}))
	s, wire, err := searchBody(t, config.Props{}, form.New(form.Props[values]{Ref: ref, Variant: config.Filled}, form.Item(form.ItemProps{Name: form.Path("query")}, input.Search(input.SearchProps{Props: input.Props{Ref: input.NewRef("query")}, EnterButton: true}))))
	if err != nil {
		t.Fatal(err)
	}
	if wire.Value != "from form" || wire.Binding == nil || wire.Variant != "filled" || !strings.Contains(s, `data-antgo-search-variant="filled"`) || strings.Count(s, `data-antgo-field-control=`) != 1 {
		t.Fatal(s, wire)
	}
}

func TestSearchContentPresenceAndSingleRender(t *testing.T) {
	for _, label := range []any{nil, false, true, content.Null(), content.Number(0), content.Text("Go")} {
		s, wire, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{Props: input.Props{ID: "query"}, EnterButton: label}))
		if err != nil {
			t.Fatal(err)
		}
		wantIcon := label == nil || label == false || label == true
		if strings.Contains(s, `aria-label="search"`) != wantIcon {
			t.Fatal(label, s, wire)
		}
	}
	count := 0
	label := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { count++; _, err := io.WriteString(w, "Go"); return err })
	_, _, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{EnterButton: label, SearchIcon: label}))
	if err != nil || count != 1 {
		t.Fatal(count, err)
	}
}

func TestSearchRejectsReservedAttrsAndUnknownSemanticParts(t *testing.T) {
	for _, p := range []input.SearchProps{
		{Props: input.Props{Attrs: templ.Attributes{"data-antgo-search": "false"}}},
		{Props: input.Props{ID: "a", Ref: input.NewRef("b")}},
		{Props: input.Props{Styles: semantic.Styles{"button.unknown": {"color": "red"}}}},
		{EnterButton: 42},
	} {
		app, _ := antgo.New(antgo.Options{})
		if _, err := app.Prepare(context.Background(), antgo.PageProps{}, input.Search(p)); err == nil {
			t.Fatal("invalid Search accepted", p)
		}
	}
}
