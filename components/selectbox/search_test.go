package selectbox_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"reflect"
	"strings"
	"testing"
)

func searchWire(t *testing.T, node templ.Component, settings config.Props) (map[string]any, string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Nonce: "select87-go", Config: settings}, node)
	if err != nil {
		return nil, "", err
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return nil, "", err
	}
	return selectConfig(t, body.String()), body.String(), nil
}
func TestModernSearchPresenceAndLegacyOverride(t *testing.T) {
	for _, tc := range []struct {
		name    string
		show    any
		mode    selectbox.Mode
		enabled bool
	}{
		{"unset-single", nil, selectbox.Single, false}, {"unset-multiple", nil, selectbox.Multiple, true}, {"empty-object", selectbox.SearchConfig{}, selectbox.Single, true}, {"false", false, selectbox.Multiple, false}, {"false-tags", false, selectbox.Tags, true}, {"old-false", option.Some(false), selectbox.Single, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := selectbox.Props[[]string]{ID: "search", ShowSearch: tc.show, Mode: tc.mode}
			wire, _, err := searchWire(t, selectbox.New(p), config.Props{})
			if err != nil {
				t.Fatal(err)
			}
			if wire["searchEnabled"] != tc.enabled {
				t.Fatal(wire)
			}
		})
	}
	filter := expr.Literal(true)
	sort := expr.Literal(0)
	p := selectbox.Props[*string]{ID: "overrides", SearchValue: option.Some("legacy"), FilterOption: false, FilterSort: expr.Previous(), OptionFilterProp: []string{"value"}, AutoClearSearchValue: option.Some(true), ShowSearch: selectbox.SearchConfig{SearchValue: option.Some(""), FilterOption: filter, FilterSort: sort, OptionFilterProp: []string{}, AutoClearSearchValue: option.Some(false)}}
	wire, _, err := searchWire(t, selectbox.New(p), config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if wire["searchValue"] != "" || wire["searchControlled"] != true || wire["autoClearSearchValue"] != false || len(wire["optionFilterProp"].([]any)) != 0 || wire["filterExpr"] == nil || wire["filterSort"] == nil {
		t.Fatal(wire)
	}
}
func TestModernSearchConfigSnapshotsAndProviderIconFallback(t *testing.T) {
	props := []string{"label"}
	local := &selectbox.SearchConfig{OptionFilterProp: props}
	node := selectbox.New(selectbox.Props[*string]{ID: "snap", ShowSearch: local})
	local.SearchValue = option.Some("mutated")
	props[0] = "value"
	wire, _, err := searchWire(t, node, config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if wire["searchValue"] != "" || !reflect.DeepEqual(wire["optionFilterProp"], []any{"label"}) {
		t.Fatal(wire)
	}
	providerSearch := &config.SelectSearchConfig{SearchValue: option.Some("a"), OptionFilterProp: []string{"label"}, SearchIcon: content.Text("FIND"), OnSearch: event.Do[selectbox.SearchChange](selectbox.NewRef("choice").Blur())}
	node = config.Provider(config.Props{Select: &config.SelectConfig{ShowSearch: providerSearch}}, selectbox.New(selectbox.Props[*string]{ID: "choice", ShowSearch: true, SearchValue: option.Some("legacy")}))
	providerSearch.SearchIcon = content.Text("MUTATED")
	providerSearch.OptionFilterProp[0] = "value"
	wire, _, err = searchWire(t, node, config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if wire["searchValue"] != "legacy" || wire["searchControlled"] != true || wire["onSearch"] != nil {
		t.Fatal("local bool inherited object search fields", wire)
	}
	if wire["presentation"].(map[string]any)["search"].(map[string]any)["text"] != "FIND" {
		t.Fatal(wire)
	}
	// Without local showSearch the entire Provider object is selected, including
	// a typed local command binding restored from the scope configuration.
	node = config.Provider(config.Props{Select: &config.SelectConfig{ShowSearch: config.SelectSearchConfig{OptionFilterProp: []string{}, OnSearch: event.Do[selectbox.SearchChange](selectbox.NewRef("choice").Blur())}}}, selectbox.New(selectbox.Props[*string]{ID: "choice", OptionFilterProp: []string{"label"}}))
	wire, _, err = searchWire(t, node, config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if len(wire["optionFilterProp"].([]any)) != 0 || wire["onSearch"] == nil {
		t.Fatal(wire)
	}
}

type searchScopeAction struct {
	scope string
	size  config.Size
}

func (a searchScopeAction) JSON(ctx context.Context) (json.RawMessage, error) {
	id, err := config.ScopeID(ctx)
	if err != nil {
		return nil, err
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return nil, err
	}
	if id != a.scope || settings.ComponentSize != a.size {
		return nil, fmt.Errorf("search action resolved against wrong scope: %s/%s", id, settings.ComponentSize)
	}
	return config.SetVariant(id, config.Filled).JSON(ctx)
}
func TestProviderSearchActionsResolveInTheirActualScope(t *testing.T) {
	root := config.Props{ComponentSize: config.Large, Select: &config.SelectConfig{ShowSearch: config.SelectSearchConfig{OnSearch: event.Do[selectbox.SearchChange](searchScopeAction{"antgo-theme-root", config.Large})}}}
	node := selectbox.New(selectbox.Props[*string]{ID: "root-search"})
	if _, _, err := searchWire(t, node, root); err != nil {
		t.Fatal(err)
	}
	node = config.Provider(config.Props{ID: "search-scope", ComponentSize: config.Small, Select: &config.SelectConfig{ShowSearch: config.SelectSearchConfig{OnSearch: event.Do[selectbox.SearchChange](searchScopeAction{"search-scope", config.Small})}}}, selectbox.New(selectbox.Props[*string]{ID: "local-search"}))
	if _, _, err := searchWire(t, node, root); err != nil {
		t.Fatal(err)
	}
}

func TestModernSearchOverridesDoNotEvaluateRetiredBindings(t *testing.T) {
	p := selectbox.Props[*string]{ID: "active", OnSearch: event.Do[selectbox.SearchChange](), ShowSearch: selectbox.SearchConfig{OnSearch: event.Do[selectbox.SearchChange](selectbox.NewRef("active").Blur())}}
	wire, _, err := searchWire(t, selectbox.New(p), config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if wire["onSearch"] == nil {
		t.Fatal(wire)
	}
	p = selectbox.Props[*string]{ID: "icon", SearchIcon: content.Text("LOCAL")}
	wire, _, err = searchWire(t, selectbox.New(p), config.Props{Select: &config.SelectConfig{ShowSearch: config.SelectSearchConfig{SearchIcon: content.Text("PROVIDER")}}})
	if err != nil {
		t.Fatal(err)
	}
	if wire["presentation"].(map[string]any)["search"].(map[string]any)["text"] != "LOCAL" {
		t.Fatal(wire)
	}
}

func TestSearchSSRUsesSameFilteredSortedOptionsForSelectedPresentation(t *testing.T) {
	a := "a"
	title := func(name string) expr.Expression {
		return expr.Number(expr.Get(expr.Get(expr.Value(), expr.Literal(name)), expr.Literal("title")))
	}
	node := selectbox.New(selectbox.Props[*string]{ID: "styled", DefaultValue: option.Some(&a), Options: []selectbox.Option{{Value: "a", Label: content.Text("first"), Class: "rank-two", Title: option.Some("2")}, {Value: "a", Label: content.Text("second"), Class: "rank-one", Title: option.Some("1")}}, ShowSearch: selectbox.SearchConfig{FilterSort: expr.Call("subtract", title("optionA"), title("optionB"))}})
	_, body, err := searchWire(t, node, config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `class="ant-select-content-value rank-one"`) || strings.Contains(body, `class="ant-select-content-value rank-two"`) {
		t.Fatal("SSR did not choose first sorted matching option", body)
	}
}
func TestModernSearchRejectsInvalidDeclarations(t *testing.T) {
	for name, p := range map[string]selectbox.Props[*string]{
		"show-type": {ShowSearch: "yes"}, "show-null": {ShowSearch: option.Null[bool]()}, "object-search-null": {ShowSearch: selectbox.SearchConfig{SearchValue: option.Null[string]()}}, "object-auto-null": {ShowSearch: selectbox.SearchConfig{AutoClearSearchValue: option.Null[bool]()}}, "filter-type": {FilterOption: "yes"}, "filter-null": {FilterOption: option.Null[bool]()}, "filter-scope": {FilterOption: expr.Previous()}, "sort-scope": {FilterSort: expr.Previous()}, "sort-output": {Options: []selectbox.Option{{Value: "a"}, {Value: "b"}}, FilterSort: expr.Literal("bad")},
	} {
		t.Run(name, func(t *testing.T) {
			if _, _, err := searchWire(t, selectbox.New(p), config.Props{}); err == nil {
				b, _ := json.Marshal(p)
				t.Fatalf("accepted invalid declaration: %s", b)
			}
		})
	}
}
