package card_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/tests/fixtures"
	"html"
	"io"
	"net/http/httptest"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func cardTabsState(t *testing.T, markup string) protocol.TabsConfig {
	t.Helper()
	matches := regexp.MustCompile(`<div\b[^>]*data-antgo-component="tabs"[^>]*data-antgo-props="([^"]*)"`).FindAllStringSubmatch(markup, -1)
	if len(matches) != 1 {
		t.Fatalf("want one actual managed Tabs, got %d", len(matches))
	}
	var c protocol.TabsConfig
	if err := json.Unmarshal([]byte(html.UnescapeString(matches[0][1])), &c); err != nil {
		t.Fatal(err)
	}
	return c
}

func cardTabItems() []card.TabItem {
	return []card.TabItem{{Key: "a", Label: content.Text("alpha")}, {Key: "b", Label: content.Text("beta")}}
}

func TestCardTabsListPresence(t *testing.T) {
	for _, test := range []struct {
		name          string
		list          []card.TabItem
		tabs, contain bool
	}{{"absent", nil, false, false}, {"empty", []card.TabItem{}, true, false}, {"populated", cardTabItems(), true, true}} {
		t.Run(test.name, func(t *testing.T) {
			s := must(t, card.New(card.Props{ID: "list", TabList: test.list}))
			if strings.Contains(s, `data-antgo-component="tabs"`) != test.tabs || strings.Contains(s, "ant-card-contain-tabs") != test.contain || strings.Contains(s, `data-antgo-semantic-part="header" data-antgo-semantic-part-owner="list"`) != test.tabs {
				t.Fatal(s)
			}
			if test.tabs {
				c := cardTabsState(t, s)
				if len(c.Items) != len(test.list) || !strings.Contains(s, `id="list-tabs"`) {
					t.Fatal(c, s)
				}
			}
		})
	}
}

func TestCardTabsActiveAndDefaultPrecedence(t *testing.T) {
	for _, test := range []struct {
		name                                               string
		rootActive, rootDefault, childActive, childDefault option.Value[string]
		want                                               string
		controlled                                         bool
	}{
		{"first", option.Value[string]{}, option.Value[string]{}, option.Value[string]{}, option.Value[string]{}, "a", false},
		{"child-controlled", option.Value[string]{}, option.Some("a"), option.Some("b"), option.Some("a"), "b", true},
		{"root-controlled", option.Some("a"), option.Some("b"), option.Some("b"), option.Some("b"), "a", true},
		{"root-default", option.Value[string]{}, option.Some("b"), option.Value[string]{}, option.Some("a"), "b", false},
		{"child-default", option.Value[string]{}, option.Value[string]{}, option.Value[string]{}, option.Some("b"), "b", false},
		{"null-default-falls-through", option.Value[string]{}, option.Null[string](), option.Value[string]{}, option.Some("b"), "b", false},
		{"empty-active", option.Some(""), option.Value[string]{}, option.Some("b"), option.Value[string]{}, "", true},
	} {
		t.Run(test.name, func(t *testing.T) {
			s := must(t, card.New(card.Props{TabList: cardTabItems(), ActiveTabKey: test.rootActive, DefaultActiveTabKey: test.rootDefault, TabProps: &tabs.Props{ActiveKey: test.childActive, DefaultActiveKey: test.childDefault}}))
			c := cardTabsState(t, s)
			if c.ActiveKey != test.want || c.Controlled != test.controlled || !c.ActivePresent {
				t.Fatal(c)
			}
		})
	}
}

func TestCardTabsLastPropsAndExtraPrecedence(t *testing.T) {
	changed := state.New("inner-onchange", false)
	click := event.Do[tabs.TabClick](state.Set(changed, true))
	p := card.Props{ID: "last", TabList: cardTabItems(), TabProps: &tabs.Props{ID: "explicit-tabs", Class: "must-not-leak", RootClass: "retained-root", Items: []tabs.Item{{Key: "override", Label: content.Text("overridden item")}}, OnChange: event.Do[tabs.Change](state.Set(changed, true)), OnTabClick: click, Extra: tabs.Extra{Left: content.Text("ignored left")}, ExtraContent: content.Text("ignored extra")}}
	s := must(t, card.New(p))
	c := cardTabsState(t, s)
	if len(c.Items) != 2 || c.Items[0].Key != "a" || c.OnChange == nil || c.CardTabChange != nil || c.OnTabClick == nil {
		t.Fatal(c)
	}
	for _, absent := range []string{"must-not-leak", "overridden item", "ignored left", "ignored extra"} {
		if strings.Contains(s, absent) {
			t.Fatal(absent)
		}
	}
	for _, present := range []string{`id="explicit-tabs"`, "retained-root", "ant-card-head-tabs"} {
		if !strings.Contains(s, present) {
			t.Fatal(present)
		}
	}
	p.OnTabChange = event.Do[card.TabChange](state.Set(changed, false))
	p.TabBarExtraContent = tabs.Extra{Left: content.Text("card left"), Right: content.Text("card right")}
	s = must(t, card.New(p))
	c = cardTabsState(t, s)
	if c.OnChange == nil || c.CardTabChange == nil || !strings.Contains(s, "card left") || !strings.Contains(s, "card right") {
		t.Fatal(c, s)
	}
}

func TestCardTabsWireKeepsInitialInnerDistinctFromControlledDisplay(t *testing.T) {
	model := state.New("card-tabs-initial-model", "b")
	for _, test := range []struct {
		name    string
		p       card.Props
		initial string
		present bool
	}{
		{"child-default", card.Props{TabList: cardTabItems(), ActiveTabKey: option.Some("a"), TabProps: &tabs.Props{DefaultActiveKey: option.Some("b")}}, "b", true},
		{"card-default-ignored-while-controlled", card.Props{TabList: cardTabItems(), ActiveTabKey: option.Some("a"), DefaultActiveTabKey: option.Some("b")}, "a", true},
		{"model-display", card.Props{TabList: cardTabItems(), TabProps: &tabs.Props{BindActiveKey: state.Bind(model)}}, "a", true},
		{"empty-list", card.Props{TabList: []card.TabItem{}, ActiveTabKey: option.Some("b")}, "", false},
		{"empty-valid-key", card.Props{TabList: []card.TabItem{{Key: ""}, {Key: "b"}}, ActiveTabKey: option.Some("b")}, "", true},
	} {
		t.Run(test.name, func(t *testing.T) {
			c := cardTabsState(t, must(t, card.New(test.p)))
			if c.InitialKey != test.initial || c.InitialPresent != test.present || !c.Controlled {
				t.Fatal(c)
			}
		})
	}
}

func TestCardTabsLabelPresenceAndSizes(t *testing.T) {
	explicitUndefined := must(t, card.New(card.Props{TabList: []card.TabItem{{Key: "a", HasLabel: true, Tab: content.Text("old label must not leak")}}}))
	if strings.Contains(explicitUndefined, "old label must not leak") {
		t.Fatal(explicitUndefined)
	}
	for _, label := range []content.Node{content.Null(), content.Text(""), content.Number(0), content.Bool(false)} {
		s := must(t, card.New(card.Props{TabList: []card.TabItem{{Key: "a", Label: label, Tab: content.Text("old label must not leak")}}}))
		if strings.Contains(s, "old label must not leak") {
			t.Fatal(s)
		}
	}
	s := must(t, card.New(card.Props{TabList: []card.TabItem{{Key: "a", Tab: content.Text("old label")}}}))
	if !strings.Contains(s, "old label") {
		t.Fatal(s)
	}
	for _, test := range []struct {
		card  card.Size
		child config.Size
		want  config.Size
	}{{card.Medium, "", config.Large}, {card.Small, "", config.Small}, {card.Small, config.Large, config.Large}, {card.Medium, config.Small, config.Small}} {
		var seen tabs.Props
		must(t, card.New(card.Props{Size: test.card, TabList: cardTabItems(), TabProps: &tabs.Props{Size: test.child, ResolveSemantic: func(info semantic.Info) semantic.Slots { seen = info.Props.(tabs.Props); return semantic.Slots{} }}}))
		if seen.Size != test.want {
			t.Fatal(seen.Size, test.want)
		}
	}
}

func TestCardTabsCloneAndSingleModelOwner(t *testing.T) {
	active := state.New("card-tab-model", "b")
	list := cardTabItems()
	list[0].Style = semantic.Style{"color": "red"}
	more := &tabs.More{Style: semantic.Style{"padding": "3px"}}
	var seen tabs.Props
	p := card.Props{TabList: list, TabProps: &tabs.Props{BindActiveKey: state.Bind(active), More: more, ResolveSemantic: func(info semantic.Info) semantic.Slots { seen = info.Props.(tabs.Props); return semantic.Slots{} }}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		q := info.Props.(card.Props)
		q.TabList[0].Label = content.Text("callback mutated")
		q.TabList[0].Style["color"] = "blue"
		q.TabProps.More.Style["padding"] = "99px"
		return semantic.Slots{}
	}}
	node := card.New(p)
	list[0].Label = content.Text("caller mutated")
	more.Style["padding"] = "44px"
	s := must(t, node)
	c := cardTabsState(t, s)
	if c.Binding == nil || c.ActiveKey != "b" || !c.Controlled || !strings.Contains(s, "alpha") || seen.Items[0].Style["color"] != "red" || seen.More.Style["padding"] != "3px" {
		t.Fatal(c, seen, s)
	}
	p.ActiveTabKey = option.Some("a")
	c = cardTabsState(t, must(t, card.New(p)))
	if c.Binding != nil || c.ActiveKey != "a" || !c.Controlled {
		t.Fatal(c)
	}
}

func TestCardTabsLoadingKeepsNavigationAndRejectsInvalidUnion(t *testing.T) {
	s := must(t, card.New(card.Props{Loading: true, TabList: cardTabItems(), Body: content.Text("hidden card body")}))
	if !strings.Contains(s, "alpha") || strings.Contains(s, "hidden card body") || !strings.Contains(s, "ant-skeleton") {
		t.Fatal(s)
	}
	for _, p := range []card.Props{{TabList: cardTabItems(), TabBarExtraContent: 3}, {TabList: cardTabItems(), ActiveTabKey: option.Null[string]()}, {TabList: []card.TabItem{{Key: "a"}, {Key: "a"}}}} {
		if _, err := prepare(t, card.New(p)); err == nil {
			t.Fatal("accepted invalid Tabs bridge", p)
		}
	}
}

func TestCardTabsTemplPreparesEachDeclaredBodyOnce(t *testing.T) {
	calls := 0
	opaque := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return antgo.Text("opaque").Render(ctx, w)
	})
	s := must(t, fixtures.CardTabs(opaque))
	c := cardTabsState(t, s)
	if calls != 2 || c.ActiveKey != "details" || !strings.Contains(s, "额外操作") || strings.Contains(s, "旧概览") {
		t.Fatal(calls, c, s)
	}
}

func TestCardTabsResourcesFollowActualComposition(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, list := range [][]card.TabItem{nil, {}, cardTabItems()} {
		page, err := app.Prepare(t.Context(), antgo.PageProps{}, card.New(card.Props{TabList: list}))
		if err != nil {
			t.Fatal(err)
		}
		var scripts bytes.Buffer
		if err = page.Scripts().Render(t.Context(), &scripts); err != nil {
			t.Fatal(err)
		}
		cfg := cardTabsPageConfig(t, scripts.String())
		if !slices.Contains(cfg.Resources, "card") || slices.Contains(cfg.Resources, "tabs") != (list != nil) {
			t.Fatal(cfg.Resources)
		}
	}
}

func cardTabsPageConfig(t *testing.T, markup string) protocol.PageConfig {
	t.Helper()
	match := regexp.MustCompile(`(?s)<script type="application/json" id="antgo-config"[^>]*>(.*?)</script>`).FindStringSubmatch(markup)
	if len(match) != 2 {
		t.Fatal("missing actual page configuration")
	}
	var cfg protocol.PageConfig
	if err := json.Unmarshal([]byte(match[1]), &cfg); err != nil {
		t.Fatal(err)
	}
	return cfg
}

func TestCardTabsEditableBarAndOverflow(t *testing.T) {
	changed := state.New("card-bar-changed", false)
	items := cardTabItems()
	items[0].Closable = option.Some(false)
	items[1].ForceRender = true
	p := tabs.Props{
		Type: tabs.EditableCard, Placement: tabs.Bottom, Centered: true,
		Animated:     tabs.Animated{InkBar: option.Some(false), TabPane: option.Some(true)},
		Indicator:    &tabs.Indicator{Size: tabs.IndicatorScale{Factor: 0.75}, Align: "start"},
		TabBarGutter: option.Some(18.0), DestroyOnHidden: option.Some(true),
		OnEdit:      event.Do[tabs.Edit](state.Set(changed, true)),
		OnTabScroll: event.Do[tabs.Scroll](state.Set(changed, true)),
		RenderTabBar: func(info tabs.TabBarInfo) templ.Component {
			return antgo.Group(antgo.Text("custom bar"), info.Default)
		},
		More: &tabs.More{
			Trigger: []string{"click"}, Arrow: option.Some(true), AutoDestroy: option.Some(true),
			PopupRenderWithInfo: func(info tabs.PopupRenderInfo) content.Node {
				menu := info.RestTabs(func(item tabs.Item) content.Node {
					return content.Text("rest-" + item.Key)
				})
				return content.View(antgo.Group(info.Count(), menu, info.OnClose(antgo.Text("close menu"))))
			},
		},
	}
	s := must(t, card.New(card.Props{ID: "editable", TabList: items, TabProps: &p}))
	c := cardTabsState(t, s)
	if c.Kind != "editable-card" || !c.ShowAdd || c.OnEdit == nil || c.OnTabScroll == nil ||
		len(c.Items) != 2 || c.Items[0].Removable || !c.Items[1].Removable || !c.Items[1].ForceRender || !c.Items[1].Destroy {
		t.Fatalf("lost editable panel settings: %+v", c)
	}
	if c.Placement != "bottom" || c.InkAnimated || !c.PaneAnimated || c.Gutter == nil || *c.Gutter != 18 ||
		c.Indicator.Align != "start" || c.Indicator.Scale == nil || c.Indicator.Scale.Factor != 0.75 {
		t.Fatalf("lost tab bar settings: %+v", c)
	}
	if !c.More.CustomOverlay || !c.More.Arrow || !c.More.Destroy || !slices.Equal(c.More.Trigger, []string{"click"}) {
		t.Fatalf("lost overflow settings: %+v", c.More)
	}
	if !regexp.MustCompile(`<div id="editable-tabs" class="[^"]*\bant-tabs-centered\b[^"]*"`).MatchString(s) {
		t.Fatal("missing centered class on embedded Tabs")
	}
	for _, part := range []string{"custom bar", "rest-a", "rest-b", "close menu",
		`data-antgo-tabs-count="editable-tabs"`, `data-antgo-tabs-close="editable-tabs"`} {
		if strings.Count(s, part) != 1 {
			t.Errorf("expected one %q in Card navigation", part)
		}
	}
}

func TestCardTabsLazyPanelQuery(t *testing.T) {
	loads := 0
	source, err := content.NewAsyncSource("/card/panel", "card-panel-slot", func(context.Context) (templ.Component, error) {
		loads++
		return antgo.Text("loaded panel"), nil
	})
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	items := cardTabItems()
	items[1].BodySource = source
	node := card.New(card.Props{ID: "lazy", TabList: items, TabProps: &tabs.Props{DestroyOnHidden: option.Some(true)}})
	items[1].BodySource = nil
	var document bytes.Buffer
	if err = app.Document(antgo.PageProps{}, node).Render(t.Context(), &document); err != nil {
		t.Fatal(err)
	}
	s := document.String()
	c := cardTabsState(t, s)
	if loads != 0 || strings.Contains(s, "loaded panel") || strings.Count(s, `id="card-panel-slot"`) != 1 ||
		c.ActiveKey != "a" || len(c.Items) != 2 || c.Items[0].ContentSource != nil || !c.Items[1].HasBody || !c.Items[1].Destroy {
		t.Fatalf("unexpected initial panel state: %d loads, %+v", loads, c.Items)
	}
	lazy := c.Items[1].ContentSource
	if lazy == nil || lazy.Slot != source.ID() || lazy.Binding.Kind != "query" || lazy.Binding.Path == nil ||
		*lazy.Binding.Path != source.Path() || lazy.Binding.Schema == nil || !slices.Equal(lazy.Binding.Targets, []string{source.ID()}) {
		t.Fatalf("unexpected panel binding: %+v", lazy)
	}
	page := cardTabsPageConfig(t, s)
	if len(page.Themes) != 1 {
		t.Fatalf("unexpected theme scopes: %d", len(page.Themes))
	}
	root := page.Themes[0].Definition
	body, err := json.Marshal(protocol.Envelope{
		Protocol: protocol.Version, Build: page.Build, Scope: page.Scope, Request: "load-card-panel",
		Instance: "lazy-tabs", Event: "content.load", Schema: *lazy.Binding.Schema, Sequence: 1,
		Regions: map[string]int{lazy.Slot: 1}, Data: json.RawMessage(`{}`),
		Context: &protocol.ThemeContext{
			Registry: page.ThemeRuntime.Stamp, Origin: root.Id, Scopes: []protocol.ThemeDefinition{root},
			Revisions: map[string]int{root.Id: 1}, Regions: map[string]string{lazy.Slot: root.Id},
			Layouts: map[string]protocol.LayoutContext{lazy.Slot: {}},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("POST", *lazy.Binding.Path, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res := httptest.NewRecorder()
	app.EventHandler(source).ServeHTTP(res, req)
	if res.Code != 200 {
		t.Fatalf("panel request failed: %d %s", res.Code, res.Body.String())
	}
	var reply protocol.Response
	if err = json.Unmarshal(res.Body.Bytes(), &reply); err != nil {
		t.Fatal(err)
	}
	if loads != 1 || len(reply.Fragments) != 1 || reply.Fragments[0].Region != lazy.Slot || reply.Fragments[0].Html != "loaded panel" {
		t.Fatalf("unexpected update: %d loads, %+v", loads, reply.Fragments)
	}
	items[1].BodySource, items[1].Body = source, content.Text("conflicting body")
	if _, err = prepare(t, card.New(card.Props{TabList: items})); err == nil || !strings.Contains(err.Error(), "Body and BodySource are exclusive") {
		t.Fatalf("expected Tabs to reject conflicting panel sources, got %v", err)
	}
}

func TestCardTabChangeDoesNotLeakIntoNestedTabs(t *testing.T) {
	model := state.New("nested-card-tab-change", false)
	nested := tabs.New(tabs.Props{ID: "nested-tabs", Items: []tabs.Item{{Key: "child", Label: content.Text("child")}}})
	markup := must(t, card.New(card.Props{ID: "outer", TabList: []card.TabItem{{Key: "a", Label: content.Text("outer"), Body: content.View(nested)}}, OnTabChange: event.Do[card.TabChange](state.Set(model, true))}))
	matches := regexp.MustCompile(`<div\b[^>]*data-antgo-component="tabs"[^>]*data-antgo-props="([^"]*)"`).FindAllStringSubmatch(markup, -1)
	// The active panel and its reusable template both contain the nested Tabs.
	if len(matches) != 3 {
		t.Fatal("expected outer, active and prepared nested tabs", len(matches))
	}
	for i, match := range matches {
		var wire protocol.TabsConfig
		if err := json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire); err != nil {
			t.Fatal(err)
		}
		if (wire.CardTabChange != nil) != (i == 0) || wire.OnChange != nil {
			t.Fatal("unexpected callback owner", i, wire)
		}
	}
}
