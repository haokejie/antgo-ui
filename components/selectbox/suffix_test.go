package selectbox_test

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func TestSuffixRenderUsesTheInitialSearchAndDefersOpen(t *testing.T) {
	field := func(name string) expr.Expression { return expr.Get(expr.Value(), expr.Literal(name)) }
	rules := []selectbox.SuffixCase{
		{When: field("open"), Content: content.Text("open")},
		{When: field("focused"), Content: content.Text("focused")},
		{When: expr.Call("equal", field("searchValue"), expr.Literal("Alpha")), Content: content.Number(0)},
		{When: field("showSearch"), Content: content.Text("ready")},
	}
	p := selectbox.Props[string]{ID: "suffix", Open: option.Some(true), ShowSearch: true, SearchValue: option.Some("Alpha"), SuffixIcon: content.Text("legacy"), SuffixRender: rules}
	node := selectbox.New(p)
	rules[2].Content = content.Text("mutated")
	_, body, err := renderSelect(t, node)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `data-antgo-part="select-suffix"`) || !strings.Contains(body, ">0</div>") || strings.Contains(body, "mutated") || strings.Contains(body, "legacy") {
		t.Fatal("dynamic suffix did not preserve the SSR state, numeric zero or its declaration snapshot")
	}
	wire := selectConfig(t, body)
	if len(wire["suffixConditions"].([]any)) != 4 || !wire["showArrow"].(bool) {
		t.Fatal("suffix conditions missing from wire")
	}
	p.SuffixRender = []selectbox.SuffixCase{{When: field("open"), Content: content.View(templ.Raw("<strong>Open</strong>"))}}
	_, body, err = renderSelect(t, selectbox.New(p))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, `data-antgo-part="select-suffix"`) || !strings.Contains(body, `data-antgo-select-slot-source="suffix-case-0"`) || strings.Count(body, "<strong>Open</strong>") != 1 {
		t.Fatal("unmatched suffix should have one deferred source only")
	}
}

func TestProviderSuffixIsOnlyTheDownIconFallback(t *testing.T) {
	provider := config.Props{Select: &config.SelectConfig{SuffixRender: []selectbox.SuffixCase{{When: expr.Literal(true), Content: content.Text("provider")}}}}
	for _, test := range []struct {
		loading bool
		suffix  content.Node
		want    string
	}{
		{false, content.Node{}, "provider"}, {true, content.Node{}, "waiting"}, {true, content.Text("local"), "local"},
	} {
		p := selectbox.Props[string]{ID: "provider-suffix", Suffix: test.suffix, Loading: test.loading, LoadingIcon: content.Text("waiting")}
		_, body, err := renderSelect(t, config.Provider(provider, selectbox.New(p)))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(body, ">"+test.want+"</div>") {
			t.Fatalf("expected %q suffix", test.want)
		}
		wire := selectConfig(t, body)
		if (wire["providerSuffixConditions"] != nil) == test.suffix.IsSet() {
			t.Fatal("provider rules override the local owner")
		}
	}
}

func TestSuffixRenderRejectsInvalidConditionsAndCompetingOwners(t *testing.T) {
	for _, p := range []selectbox.Props[string]{
		{SuffixRender: []selectbox.SuffixCase{{}}},
		{SuffixRender: []selectbox.SuffixCase{{When: expr.Previous()}}},
		{SuffixRender: []selectbox.SuffixCase{{When: expr.Literal("truthy")}}},
		{Suffix: content.Null(), SuffixRender: []selectbox.SuffixCase{{When: expr.Literal(true)}}},
	} {
		if _, _, err := renderSelect(t, selectbox.New(p)); err == nil {
			t.Fatal("invalid dynamic suffix accepted")
		}
	}
}
