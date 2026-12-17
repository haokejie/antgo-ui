package menu

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"html"
	"io"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func TestItemsKeepRawKeyAttributesNullsAndGroupPaths(t *testing.T) {
	input := []Item{{Type: Group, Key: key.String("group"), Children: []Item{{Type: Null}, {Key: key.Int(2), Label: content.Number(0), Attrs: templ.Attributes{"id": "two", "data-business": false}}}}, {Key: key.String("sub"), Children: []Item{}}, {Label: content.Bool(false)}}
	cloned, err := cloneProps(Props{Items: input})
	if err != nil {
		t.Fatal(err)
	}
	input[0].Children[1].Attrs["id"] = "changed"
	list, roots, err := prepareItems(cloned.Items)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(roots, []int{0, 2, 3}) || list[1].Key != "2" || !reflect.DeepEqual(list[1].Path, []string{"2"}) || list[2].Kind != SubMenu || list[3].Key != "tmp-2" {
		t.Fatal("native shape/key path lost", roots, list)
	}
	if list[1].Data.Object.Fields["key"].Kind != "number" || string(list[1].Data.Object.Fields["id"].Scalar) != `"two"` || list[0].Data.Object.Fields["children"].Array.Length != 2 || list[0].Data.Object.Fields["children"].Array.Items["0"].Kind != "null" {
		t.Fatal("raw callback record lost presence or identity")
	}
	cyclic := make([]Item, 1)
	cyclic[0].Children = cyclic
	if _, err = cloneProps(Props{Items: cyclic}); err == nil {
		t.Fatal("cyclic declarations accepted")
	}
}

func TestDirectionKeepsNativeInheritanceAndExplicitDOMAttribute(t *testing.T) {
	for _, attrs := range []templ.Attributes{nil, {"dir": "rtl"}} {
		output, _, err := renderMenu(t, New(Props{Items: []Item{}, Attrs: attrs}))
		if err != nil {
			t.Fatal(err)
		}
		root := output[:strings.Index(output, ">")]
		if attrs == nil && strings.Contains(root, " dir=") {
			t.Fatal("Menu must not replace native DOM direction inheritance")
		}
		if attrs != nil && !strings.Contains(root, `dir="rtl"`) {
			t.Fatal("explicit native direction attribute was lost")
		}
	}
}
func renderMenu(t *testing.T, node templ.Component) (string, protocol.MenuConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", protocol.MenuConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
	if err != nil {
		return "", protocol.MenuConfig{}, err
	}
	var output bytes.Buffer
	if err = page.Body().Render(t.Context(), &output); err != nil {
		return "", protocol.MenuConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="menu"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(output.String())
	if len(match) != 2 {
		t.Fatal("missing Menu wire")
	}
	wire, err := protocol.Decode[protocol.MenuConfig]("MenuConfig", []byte(html.UnescapeString(match[1])))
	return output.String(), wire, err
}
func TestGoSourcesRenderPerRoleAndPopupOriginIsLazy(t *testing.T) {
	calls := map[string]int{}
	node := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			role, ok := ContentRole(ctx)
			if !ok {
				t.Fatal("missing Menu role")
			}
			calls[name+":"+role.Part]++
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	output, wire, err := renderMenu(t, New(Props{Items: []Item{{Key: key.String("leaf"), Label: node("label"), Icon: node("icon"), Extra: node("extra")}, {Key: key.String("sub"), Label: content.Text("Sub"), Children: []Item{{Key: key.String("child"), Label: node("unused")}}, PopupRender: func(_ content.Node, info PopupInfo) content.Node {
		if !reflect.DeepEqual(info.Keys, []string{"sub"}) {
			t.Fatal("popup receives full current path", info.Keys)
		}
		return node("footer")
	}}}}))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(calls, map[string]int{"label:label": 1, "icon:icon": 1, "extra:extra": 1, "footer:popup": 1}) || len(wire.Items) != 3 || strings.Contains(output, "unused") {
		t.Fatal("source was repeated or discarded Origin executed", calls)
	}
}
func TestTooltipHasStableControllerAndSeparateActualRoles(t *testing.T) {
	for _, collapsed := range []bool{false, true} {
		roles := map[string]int{}
		label := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			role, _ := ContentRole(ctx)
			roles[role.Part]++
			return nil
		}))
		output, _, err := renderMenu(t, New(Props{Mode: Inline, InlineCollapsed: option.Some(collapsed), Items: []Item{{Key: key.String("a"), Label: label}}}))
		if err != nil {
			t.Fatal(err)
		}
		expected := map[string]int{"label": 1}
		if collapsed {
			expected["tooltip"] = 1
		}
		if !reflect.DeepEqual(roles, expected) || !strings.Contains(output, `data-antgo-menu-tooltip="0"`) {
			t.Fatal("Tooltip controller or role execution changed", collapsed, roles)
		}
	}
}

func TestDisabledSubmenuPropagatesAndNumericIconsRemainRenderable(t *testing.T) {
	output, wire, err := renderMenu(t, New(Props{
		ID: "menu-merged", Mode: Inline, ItemIcon: content.Text("root-icon"), ForceSubMenuRender: true,
		Items: []Item{{Key: key.String("parent"), Label: content.Text("Parent"), Disabled: true, ItemIcon: content.Text("sub-icon"), ExpandIcon: content.Number(0),
			Children: []Item{{Key: key.String("nested"), Label: content.Text("Nested"), ItemIcon: content.Bool(false)}, {Key: key.String("zero"), Label: content.Text("Zero"), ItemIcon: content.Number(0)}}}},
	}))
	if err != nil {
		t.Fatal(err)
	}
	if len(wire.Items) != 3 || !wire.Items[1].Disabled || !wire.Items[2].Disabled {
		t.Fatal("disabled ancestor did not reach descendants")
	}
	if _, declared := wire.Items[1].ItemData.Object.Fields["disabled"]; declared {
		t.Fatal("inherited disabled changed the raw item")
	}
	if strings.Count(output, `aria-disabled="true"`) != 3 || !strings.Contains(output, `>Nested</span>sub-icon</li>`) || !strings.Contains(output, `>Zero</span>0</li>`) || !strings.Contains(output, `>Parent</span>0</div>`) {
		t.Fatal("disabled state or inherited and zero icons were lost")
	}
}
