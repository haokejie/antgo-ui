package tabs_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/tests/fixtures"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func prepared(t *testing.T, c templ.Component) (string, error) {
	t.Helper()
	a, e := antgo.New(antgo.Options{})
	if e != nil {
		t.Fatal(e)
	}
	p, e := a.Prepare(context.Background(), antgo.PageProps{}, c)
	if e != nil {
		return "", e
	}
	var b bytes.Buffer
	e = p.Body().Render(context.Background(), &b)
	return b.String(), e
}
func must(t *testing.T, c templ.Component) string {
	t.Helper()
	s, e := prepared(t, c)
	if e != nil {
		t.Fatal(e)
	}
	return s
}
func TestKeyPresenceAndDisabledFirst(t *testing.T) {
	s := must(t, tabs.New(tabs.Props{ID: "tabs", Items: []tabs.Item{{Key: "", Label: content.Number(0), Disabled: true, Body: content.Bool(false)}, {Key: "b", Label: content.Text("B")}}}))
	for _, want := range []string{`id="tabs-tab-"`, `aria-selected="true"`, `aria-disabled="true"`, `id="tabs-panel-" role="tabpanel" tabindex="0"`, `data-node-key=""`} {
		if !strings.Contains(s, want) {
			t.Fatalf("missing %s", want)
		}
	}
	s = must(t, tabs.New(tabs.Props{ID: "missing", ActiveKey: option.Some("unknown"), Items: []tabs.Item{{Key: "a", Body: content.Text("A")}}}))
	if strings.Contains(regexp.MustCompile(`(?s)<template[^>]*>.*?</template>`).ReplaceAllString(s, ""), `id="missing-panel-a" role=`) {
		t.Fatal("controlled unknown rendered live pane")
	}
}
func TestTemplSlotsMatchGoAndRenderOnce(t *testing.T) {
	calls := 0
	body := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return input.New(input.Props{ID: "slot-input"}).Render(ctx, w)
	})
	got := must(t, fixtures.TabsSlots(body))
	// The active pane and its inert template share the same rendered slot.
	live := regexp.MustCompile(`(?s)<template[^>]*>.*?</template>`).ReplaceAllString(got, "")
	const slot = `id="slot-input"`
	if calls != 1 || strings.Count(live, slot) != 1 || strings.Count(got, slot) != 2 {
		t.Fatalf("slot renders %d, live inputs %d, total inputs %d", calls, strings.Count(live, slot), strings.Count(got, slot))
	}
	want := must(t, tabs.New(tabs.Props{ID: "templ-tabs", Items: []tabs.Item{
		{Key: "a", Label: content.Text("概览"), Body: content.View(input.New(input.Props{ID: "slot-input"}))},
		{Key: "b", Label: content.Text("详情"), Body: content.Text("详情内容")},
	}}))
	if got != want {
		t.Error("templ and Go rendered different tab markup")
	}
}

func TestFiniteBodiesExecuteOnceAndInertStyles(t *testing.T) {
	counts := []int{0, 0, 0}
	items := []tabs.Item{}
	for i := 0; i < 3; i++ {
		index := i
		items = append(items, tabs.Item{Key: string(rune('a' + i)), ForceRender: i == 2, Body: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			counts[index]++
			return input.New(input.Props{ID: "input-" + string(rune('a'+index))}).Render(ctx, w)
		}))})
	}
	s := must(t, tabs.New(tabs.Props{ID: "finite", Items: items}))
	for _, n := range counts {
		if n != 1 {
			t.Fatalf("rendered %v", counts)
		}
	}
	if !strings.Contains(s, `data-antgo-tabs-source="1"`) {
		t.Fatal("missing inert source")
	}
	if strings.Count(s, `id="input-a"`) != 2 || strings.Count(s, `id="input-b"`) != 1 || strings.Count(s, `id="input-c"`) != 2 {
		t.Fatal("active/force/source layout")
	}
}
func TestDefaultsAndDestroyPrecedence(t *testing.T) {
	s := must(t, config.Provider(config.Props{ComponentSize: config.Small, Direction: config.RTL, Tabs: &config.TabsConfig{Config: semantic.Config{Class: "provider", Styles: semantic.Styles{"header": {"padding": "7px"}}}}}, tabs.New(tabs.Props{ID: "s", Placement: tabs.Start, DestroyOnHidden: option.Some(false), Items: []tabs.Item{{Key: "a", DestroyOnHidden: option.Some(true)}}})))
	for _, want := range []string{"ant-tabs-small", "ant-tabs-right", "provider", "&#34;padding&#34;:&#34;7px&#34;", "&#34;destroy&#34;:false"} {
		if !strings.Contains(s, want) {
			t.Fatal("missing", want)
		}
	}
}
func TestConstructedPropsOwnMutableContainers(t *testing.T) {
	style := semantic.Style{"padding": "5px"}
	more := &tabs.More{Trigger: []string{"click"}, Style: semantic.Style{"color": "red"}}
	indicator := &tabs.Indicator{Size: 17}
	p := tabs.Props{ID: "owned", Items: []tabs.Item{{Key: "a", Style: style}}, More: more, Indicator: indicator}
	n := tabs.New(p)
	style["padding"] = "99px"
	more.Style["color"] = "blue"
	more.Trigger[0] = "invalid"
	indicator.Size = 90
	s := must(t, n)
	if strings.Contains(s, "99px") || strings.Contains(s, "blue") || strings.Contains(s, "invalid") {
		t.Fatal("caller mutation reached node")
	}
	if !strings.Contains(s, "&#34;size&#34;:17") {
		t.Fatal("indicator alias")
	}
}
func TestInvalidContractsReturnNoDocument(t *testing.T) {
	for _, p := range []tabs.Props{
		{Items: []tabs.Item{{Key: "a"}, {Key: "a"}}},
		{Items: []tabs.Item{{Key: "a", Style: semantic.Style{"color": "red;}body{display:none"}}}},
		{More: &tabs.More{Style: semantic.Style{"color": "red;display:none"}}},
		{Indicator: &tabs.Indicator{Size: func(n float64) float64 { return n / 2 }}},
		{ActiveKey: option.Null[string]()},
	} {
		if s, e := prepared(t, tabs.New(p)); e == nil || s != "" {
			t.Fatalf("accepted invalid contract: %v %s", e, s)
		}
	}
}
func TestWireUsesOneStateOwner(t *testing.T) {
	s := must(t, tabs.New(tabs.Props{ID: "w", Type: tabs.EditableCard, Items: []tabs.Item{{Key: "a", Closable: option.Some(false)}, {Key: "b", CloseIcon: content.Bool(false)}, {Key: "c", Closable: option.Some(true), CloseIcon: content.Bool(false)}}}))
	pattern := regexp.MustCompile(`data-antgo-props="([^"]+)"`)
	m := pattern.FindStringSubmatch(s)
	if len(m) != 2 {
		t.Fatal("missing wire")
	}
	var wire struct{ Items []struct{ Removable bool } }
	if e := json.Unmarshal([]byte(html.UnescapeString(m[1])), &wire); e != nil {
		t.Fatal(e)
	}
	if len(wire.Items) != 3 || wire.Items[0].Removable || wire.Items[1].Removable || !wire.Items[2].Removable {
		t.Fatal("invalid removable wire")
	}
	if strings.Count(s, `data-antgo-tabs-remove=`) != 1 {
		t.Fatal("removable rules")
	}
}

func TestInvalidDefaultRemainsAbsentInSSRAndZeroMoreIconIsNotDefaulted(t *testing.T) {
	s := must(t, tabs.New(tabs.Props{ID: "fallback", DefaultActiveKey: option.Some("missing"), MoreIcon: content.Number(0), Items: []tabs.Item{{Key: "a", Body: content.Text("A")}}}))
	live := regexp.MustCompile(`(?s)<template[^>]*>.*?</template>`).ReplaceAllString(s, "")
	if strings.Contains(live, `role="tabpanel"`) {
		t.Fatal("SSR must not run the client fallback effect")
	}
	if strings.Contains(live, `anticon-ellipsis`) {
		t.Fatal("explicit MoreIcon zero was defaulted")
	}
}

func TestMorePopupPreparesEachRestLabelOnceWithoutChangingNavigation(t *testing.T) {
	var preparedKeys []string
	styles := semantic.Style{"color": "red"}
	rendered := 0
	props := tabs.Props{ID: "more-info", Items: []tabs.Item{
		{Key: "a", Label: content.Text("First"), Style: styles},
		{Key: "b", Label: content.Text("Second"), Disabled: true},
	}, More: &tabs.More{PopupRenderWithInfo: func(info tabs.PopupRenderInfo) content.Node {
		rendered++
		if info.Owner != "more-info" {
			t.Fatalf("unexpected owner %q", info.Owner)
		}
		menu := info.RestTabs(func(item tabs.Item) content.Node {
			preparedKeys = append(preparedKeys, item.Key)
			if item.Style != nil {
				item.Style["color"] = "purple"
			}
			if item.Disabled != (item.Key == "b") {
				t.Errorf("wrong disabled state for %q", item.Key)
			}
			return content.Text("Rest <" + item.Key + ">")
		})
		return content.View(antgo.Group(info.Count(), menu, info.OnClose(antgo.Text("dismiss"))))
	}}}
	s := must(t, tabs.New(props))
	if rendered != 1 || strings.Join(preparedKeys, ",") != "a,b" || styles["color"] != "red" || strings.Contains(s, "purple") {
		t.Fatalf("aliased or repeated menu render %d %v %v", rendered, preparedKeys, styles)
	}
	for _, part := range []string{">First<", ">Second<", "Rest &lt;a&gt;", "Rest &lt;b&gt;", "data-antgo-tabs-count=\"more-info\"", "data-antgo-tabs-close=\"more-info\"", "id=\"more-info-more-popup\""} {
		if strings.Count(s, part) != 1 {
			t.Fatalf("expected one %q", part)
		}
	}
}

func TestMorePopupRejectsConflictingOrRepeatedMenuOwners(t *testing.T) {
	original := func(menu content.Node) content.Node { return menu }
	wrap := func(info tabs.PopupRenderInfo) content.Node { return content.View(info.Origin) }
	for _, more := range []tabs.More{
		{PopupRender: original, PopupRenderWithInfo: wrap},
		{PopupRenderWithInfo: wrap, Overlay: content.Text("override")},
		{PopupRenderWithInfo: func(info tabs.PopupRenderInfo) content.Node {
			return content.View(antgo.Group(info.Origin, info.RestTabs(func(item tabs.Item) content.Node { return item.Label })))
		}},
	} {
		body, err := prepared(t, tabs.New(tabs.Props{ID: "bad-menu", More: &more}))
		if err == nil || body != "" || !strings.Contains(err.Error(), "tabs:") {
			t.Fatalf("unexpected conflicting menu result %v %q", err, body)
		}
	}
	for _, more := range []tabs.More{{PopupRender: original}, {PopupRenderWithInfo: wrap}} {
		body := must(t, tabs.New(tabs.Props{ID: "original", More: &more}))
		if strings.Count(body, "id=\"original-more-popup\"") != 1 {
			t.Fatal("missing original menu")
		}
	}
}

func TestMoreOpenPrecedenceAndZeroSlots(t *testing.T) {
	configured := &config.TabsConfig{More: &config.TabsMoreConfig{Icon: content.Text("provider-more")}}
	p := tabs.Props{ID: "open-tabs", Type: tabs.EditableCard, MoreIcon: content.Text("local-more"), ExtraContent: content.Number(0), Items: []tabs.Item{{Key: "one", Label: content.Text("First"), Icon: content.Number(0), CloseIcon: content.Number(0)}}}
	p.More = &tabs.More{Open: option.Some(false), Visible: option.Some(true), OnOpenChange: event.Do[tabs.OpenChange](input.NewRef("next").Focus()), OnVisibleChange: event.Do[tabs.VisibleChange](input.NewRef("legacy").Focus())}
	output := must(t, config.Provider(config.Props{Tabs: configured}, tabs.New(p)))
	for _, want := range []string{`class="ant-tabs-tab-icon">0</span><span>First</span>`, `class="ant-tabs-extra-content" data-antgo-reset="false">0</div>`, `>local-more</button>`, `&#34;visible&#34;:false`, `&#34;controlled&#34;:true`, `&#34;onOpenChange&#34;:`, `&#34;next&#34;`} {
		if !strings.Contains(output, want) {
			t.Fatalf("missing %s", want)
		}
	}
	for _, unexpected := range []string{"provider-more", `&#34;legacy&#34;`, "anticon-close"} {
		if strings.Contains(output, unexpected) {
			t.Fatalf("unexpected %s", unexpected)
		}
	}
	p.More = &tabs.More{Visible: option.Some(true), OnVisibleChange: event.Do[tabs.VisibleChange](input.NewRef("legacy").Focus())}
	output = must(t, tabs.New(p))
	if !strings.Contains(output, `&#34;visible&#34;:true`) || !strings.Contains(output, `&#34;legacy&#34;`) {
		t.Fatal("legacy More lost its state or callback")
	}
	p.More = &tabs.More{BindOpen: state.Bind(state.New("more-open", true)), Visible: option.Some(false)}
	output = must(t, tabs.New(p))
	if !strings.Contains(output, `&#34;visible&#34;:true`) || !strings.Contains(output, `&#34;more-open&#34;`) {
		t.Fatal("More lost its bound open value")
	}
	p.More.Open = option.Some(false)
	if _, err := prepared(t, tabs.New(p)); err == nil {
		t.Fatal("accepted conflicting More open owners")
	}
}
