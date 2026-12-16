package collapse

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"math"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func TestKeyNormalizationKeepsNativePresenceOrderAndIdentity(t *testing.T) {
	for _, test := range []struct {
		value any
		keys  []string
		set   bool
	}{{nil, []string{}, false}, {option.Null[any](), []string{}, true}, {"", []string{""}, true}, {math.Copysign(0, -1), []string{"0"}, true}, {[]any{"unknown", key.Int(1), "1", "a", "a"}, []string{"unknown", "1", "1", "a", "a"}, true}} {
		keys, set, err := normalizeKeys(test.value)
		if err != nil || set != test.set || !reflect.DeepEqual(keys, test.keys) {
			t.Fatal(keys, set, err)
		}
	}
	cycle := make([]any, 1)
	cycle[0] = cycle
	for _, value := range []any{true, math.Inf(1), cycle, []any{nil}, map[string]any{"a": 1}} {
		if _, _, err := normalizeKeys(value); err == nil {
			t.Fatal("invalid key shape accepted")
		}
	}
	if active([]string{"unknown", "a"}, "a", true) || !active([]string{"unknown", "a"}, "a", false) {
		t.Fatal("accordion must use the first key only")
	}
}
func renderCollapse(t *testing.T, node templ.Component) (string, protocol.CollapseConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", protocol.CollapseConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
	if err != nil {
		return "", protocol.CollapseConfig{}, err
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", protocol.CollapseConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="collapse"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Collapse descriptor")
	}
	wire, err := protocol.Decode[protocol.CollapseConfig]("CollapseConfig", []byte(html.UnescapeString(match[1])))
	return body.String(), wire, err
}
func TestSSRSourcesRenderOnceAndSnapshotDeclarations(t *testing.T) {
	calls, iconCalls, iconRenders := 0, 0, 0
	body := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
	items := []Item{{Key: key.Int(1), Label: content.Text("Original"), Body: body}, {Key: key.String("forced"), Body: body, ForceRender: true}, {Key: key.String("hidden"), Body: body, ShowArrow: option.Some(false)}}
	component := New(Props{Items: items, DefaultActiveKey: []string{"1"}, ExpandIcon: func(info ExpandIconInfo) content.Node {
		iconCalls++
		return info.Icon(element.HTML("span"), nil, content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { iconRenders++; return nil })))
	}})
	items[0].Label = content.Text("Changed")
	output, wire, err := renderCollapse(t, component)
	if err != nil {
		t.Fatal(err)
	}
	if calls != 3 || iconCalls != 6 || iconRenders != 4 || !strings.Contains(output, "Original") || strings.Contains(output, "Changed") {
		t.Fatal("bounded source execution or constructor snapshot failed", calls, iconCalls, iconRenders)
	}
	if len(wire.Items) != 3 || wire.Items[0].Key != "1" || !wire.Items[1].ForceRender || wire.Items[2].ShowArrow {
		t.Fatal("native item declarations changed")
	}
	if strings.Contains(output, `role="tabpanel"`) {
		t.Fatal("non-accordion content has no tabpanel role")
	}
}
func TestLegacyPanelsAndExplicitEmptyItems(t *testing.T) {
	calls := 0
	child := Panel(PanelProps{Item: Item{Key: key.String("legacy"), ShowArrow: option.Some(false)}, Header: content.Text("Legacy")}, templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
	output, wire, err := renderCollapse(t, New(Props{DefaultActiveKey: "legacy"}, Fragment(child), element.HTML("div")(nil, templ.Raw("raw-child"))))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || !wire.Items[0].Legacy || !strings.Contains(output, "-no-arrow") || !strings.Contains(output, "raw-child") {
		t.Fatal("legacy panel or ordinary child lost", calls)
	}
	_, wire, err = renderCollapse(t, New(Props{Items: []Item{}}, child))
	if err != nil || len(wire.Items) != 0 || calls != 1 {
		t.Fatal("explicit empty Items must ignore children", err, calls)
	}
}
func TestBindAndGoSemanticCallbacksAreExplicitlySeparate(t *testing.T) {
	model := state.New("collapse-keys", []string{"a"})
	_, _, err := renderCollapse(t, New(Props{BindActiveKey: state.Bind(model), Items: []Item{{Key: key.String("a")}}, ResolveSemantic: func(semantic.Info) semantic.Slots { return semantic.Slots{} }}))
	if err == nil || !strings.Contains(err.Error(), "Go semantic callbacks") {
		t.Fatal("bound Go callbacks were silently frozen", err)
	}
	_, wire, err := renderCollapse(t, config.Provider(config.Props{ComponentSize: config.Medium}, New(Props{BindActiveKey: state.Bind(model), Items: []Item{{Key: key.String("a")}}})))
	if err != nil || wire.Binding == nil || wire.ValueCodec == nil || !wire.Controlled || !reflect.DeepEqual(wire.ActiveKeys, []string{"a"}) {
		t.Fatal("real model source was not used", err)
	}
}
