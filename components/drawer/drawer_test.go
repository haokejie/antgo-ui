package drawer

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"math"
	"reflect"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func renderDrawer(t *testing.T, node templ.Component) (string, protocol.DrawerConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", protocol.DrawerConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
	if err != nil {
		return "", protocol.DrawerConfig{}, err
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", protocol.DrawerConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="drawer"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Drawer descriptor")
	}
	wire, err := protocol.Decode[protocol.DrawerConfig]("DrawerConfig", []byte(html.UnescapeString(match[1])))
	return body.String(), wire, err
}
func TestPreparedContentAndLazyDrawerRender(t *testing.T) {
	calls := map[string]int{}
	node := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		owner, role, ok := ContentRole(ctx)
		if !ok || owner != "drawer-once" {
			t.Fatal("missing content identity")
		}
		calls[role]++
		_, err := io.WriteString(w, "content-"+role)
		return err
	}))
	p := Props{ID: "drawer-once", Open: option.Some(true), Title: node, Extra: node, Footer: node, CloseIcon: node, DrawerRender: func(info RenderInfo) content.Node { calls["render"]++; return info.Origin }}
	output, wire, err := renderDrawer(t, New(p, node.Component()))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(calls, map[string]int{"title": 1, "extra": 1, "footer": 1, "close": 1, "body": 1, "render": 1}) {
		t.Fatal("content rendered more than once", calls)
	}
	if !wire.Open || !strings.Contains(output, `data-antgo-drawer-template="drawer-once"`) || strings.Contains(output, `class="ant-drawer ant-drawer-right ant-drawer-open`) {
		t.Fatal("SSR must prepare content without pretending Portal is open")
	}
	calls = map[string]int{}
	p.DrawerRender = func(RenderInfo) content.Node { calls["render"]++; return content.Text("replacement") }
	output, _, err = renderDrawer(t, New(p, node.Component()))
	if err != nil || !reflect.DeepEqual(calls, map[string]int{"render": 1}) || !strings.Contains(output, "replacement") {
		t.Fatal("discarded Origin executed", calls, err)
	}
}
func TestProviderMaskCloseAndInlineFocus(t *testing.T) {
	p := Props{ID: "drawer-provider", GetContainer: false, Closable: true, Mask: MaskConfig{Closable: option.Some(false)}}
	provider := config.Props{Drawer: &config.DrawerConfig{Mask: MaskConfig{Enabled: option.Some(false), Blur: option.Some(true)}, Closable: ClosableConfig{Placement: "end", Disabled: option.Some(true)}}}
	_, wire, err := renderDrawer(t, config.Provider(provider, New(p)))
	if err != nil {
		t.Fatal(err)
	}
	if !wire.Inline || wire.Mask || !wire.MaskBlur || wire.MaskClosable || wire.FocusTrap || !wire.CloseDisabled || wire.ClosePlacement != "start" {
		t.Fatal("Provider fields or local closable precedence changed")
	}
}
func TestBindingAndInvalidDeclarations(t *testing.T) {
	model := state.New("drawer-open", true)
	_, wire, err := renderDrawer(t, New(Props{Bind: state.Bind(model)}))
	if err != nil || wire.Binding == nil || wire.ValueCodec == nil || wire.ValueCodec.Kind != "boolean" || !wire.Open {
		t.Fatal("actual boolean source missing", err)
	}
	missing := state.New("drawer-missing", map[string]bool{})
	nullable := state.New("drawer-null", struct {
		Open *bool `json:"open"`
	}{})
	for _, bound := range []state.Binding[bool]{state.Field[bool](missing, state.Path("open")), state.Field[bool](nullable, state.Path("open"))} {
		_, wire, err = renderDrawer(t, New(Props{Bind: bound}))
		if err != nil || wire.Open {
			t.Fatal("nullish boolean source must stay closed", err)
		}
	}
	for _, p := range []Props{{Bind: state.Bind(model), Open: option.Some(false)}, {Size: math.Inf(1)}, {Size: true}, {GetContainer: container.Window()}, {GetContainer: true}, {Mask: "false"}, {Closable: "false"}, {Resizable: "false"}} {
		if _, _, err = renderDrawer(t, New(p)); err == nil {
			t.Fatal("invalid Drawer declaration accepted")
		}
	}
}
