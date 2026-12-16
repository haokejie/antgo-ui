package dropdown

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"math"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func renderDropdown(t *testing.T, node templ.Component) (string, protocol.DropdownConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", protocol.DropdownConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
	if err != nil {
		return "", protocol.DropdownConfig{}, err
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", protocol.DropdownConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="dropdown"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Dropdown source")
	}
	wire, err := protocol.Decode[protocol.DropdownConfig]("DropdownConfig", []byte(html.UnescapeString(match[1])))
	return body.String(), wire, err
}
func TestPopupOriginIsLazyAndMenuSourceIsCaptured(t *testing.T) {
	calls := 0
	label := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, "one-menu-label")
		return err
	}))
	items := []menu.Item{{Key: key.String("one"), Label: label}}
	component := New(Props{ID: "lazy", Menu: &menu.Props{Items: items}, Child: content.Text("trigger"), PopupRender: func(content.Node) content.Node { return content.Text("replacement") }})
	output, _, err := renderDropdown(t, component)
	if err != nil || calls != 0 || strings.Contains(output, "one-menu-label") || strings.Count(output, "replacement") != 1 {
		t.Fatal("discarded origin must not execute Go content", err, calls)
	}
	component = New(Props{ID: "captured", Menu: &menu.Props{Items: items}, Child: content.Text("trigger")})
	items[0].Label = content.Text("mutated")
	output, wire, err := renderDropdown(t, component)
	if err != nil || calls != 1 || strings.Count(output, "one-menu-label") != 1 || strings.Contains(output, "mutated") || wire.KeepMenuOpen || wire.Warnings == nil {
		t.Fatal("menu declaration/source presence changed", err, calls)
	}
	match := regexp.MustCompile(`data-antgo-component="menu"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(output)
	if len(match) != 2 {
		t.Fatal("missing actual Menu source")
	}
	menuWire, err := protocol.Decode[protocol.MenuConfig]("MenuConfig", []byte(html.UnescapeString(match[1])))
	if err != nil || menuWire.ParentOwner == nil || *menuWire.ParentOwner != "captured" || !menuWire.SuppressStructuralStyle {
		t.Fatal("Menu must keep its parent notification and style policy", err)
	}
}
func TestControlledTriggerAndLegacyAliases(t *testing.T) {
	output, wire, err := renderDropdown(t, New(Props{ID: "explicit", Open: option.Some(true), Disabled: option.Some(true), ChildDisabled: option.Some(false), Trigger: []Trigger{}, Child: content.Text("child"), RenderTrigger: ButtonTrigger(button.Props{}), Placement: TopCenter, TransitionName: option.Some(""), OpenClass: option.Some(""), DestroyPopupOnHide: option.Some(true), DestroyOnHidden: option.Some(false), Menu: &menu.Props{Items: []menu.Item{}, Selectable: option.Some(true), Multiple: true}}))
	if err != nil {
		t.Fatal(err)
	}
	if !wire.Open || !wire.Controlled || !wire.Disabled || len(wire.Triggers) != 0 || wire.Triggers == nil || wire.MotionName != "" || wire.OpenClass != "" || wire.Placement != "top" || wire.Destroy || !wire.KeepMenuOpen {
		t.Fatal("explicit empty/default/alias presence changed")
	}
	if strings.Contains(output, ` disabled`) {
		t.Fatal("child disabled=false must override Dropdown disabled")
	}
}
func TestInvalidPropsDoNotRenderTrigger(t *testing.T) {
	calls := 0
	child := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
	for _, props := range []Props{{MouseEnterDelay: option.Some(math.NaN())}, {Placement: "unknown"}, {Trigger: []Trigger{"focus"}}, {Align: tooltip.Align{Points: []string{"unknown", "tl"}}}} {
		props.Child = child
		if err := New(props).Render(t.Context(), io.Discard); err == nil {
			t.Fatal("invalid Dropdown accepted")
		}
	}
	if calls != 0 {
		t.Fatal("invalid config rendered trigger", calls)
	}
}

func TestButtonUsesTwoRealControlsAndLazyRenderSlots(t *testing.T) {
	labelCalls, iconCalls := 0, 0
	label := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		labelCalls++
		_, err := io.WriteString(w, "left-label")
		return err
	}))
	icon := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		iconCalls++
		_, err := io.WriteString(w, "right-icon")
		return err
	}))
	output, wire, err := renderDropdown(t, Button(ButtonProps{Props: Props{ID: "buttons", Child: label, Menu: &menu.Props{Items: []menu.Item{}}}, Icon: icon, Title: option.Some(""), Attrs: templ.Attributes{"id": "buttons-group"}}))
	if err != nil {
		t.Fatal(err)
	}
	if labelCalls != 1 || iconCalls != 1 || strings.Count(output, `data-antgo-component="button"`) != 2 || !strings.Contains(output, `title=""`) || wire.Placement != "bottomRight" {
		t.Fatal("Dropdown.Button must retain its two real Button controllers and one render per role", labelCalls, iconCalls)
	}
	if strings.Count(output, `id="buttons-group"`) != 1 || strings.Count(output, `id="buttons"`) != 1 {
		t.Fatal("native group ID must be distinct from the Dropdown owner")
	}
	labelCalls, iconCalls = 0, 0
	_, _, err = renderDropdown(t, Button(ButtonProps{Props: Props{Child: label}, Icon: icon, ButtonsRender: func([]templ.Component) []templ.Component { return nil }}))
	if err != nil || labelCalls != 0 || iconCalls != 0 {
		t.Fatal("discarded button slots executed content", err, labelCalls, iconCalls)
	}
}

func TestButtonTriggerKeepsTheButtonThemeHash(t *testing.T) {
	for _, test := range []struct {
		name         string
		hashed, zero bool
	}{
		{"hashed", true, false}, {"unhashed", false, false}, {"zero-runtime", true, true},
	} {
		t.Run(test.name, func(t *testing.T) {
			settings := config.Props{PrefixCls: "local", Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}, Hashed: option.Some(test.hashed), ZeroRuntime: option.Some(test.zero), CSSVar: &theme.CSSVar{Key: "local-menu", Prefix: option.Some("brand")}}}
			trigger := func(id string) templ.Component {
				return New(Props{ID: id, Child: content.Text("Menu"), RenderTrigger: ButtonTrigger(button.Props{}), Menu: &menu.Props{Items: []menu.Item{}}})
			}
			node := config.Provider(settings, button.Styles(), trigger("one"), trigger("two"), Button(ButtonProps{Props: Props{ID: "compact", Menu: &menu.Props{Items: []menu.Item{}}}}, antgo.Text("Action")))
			output, _, err := renderDropdown(t, node)
			if err != nil {
				t.Fatal(err)
			}
			buttons := regexp.MustCompile(`<button\b[^>]*>`).FindAllString(output, -1)
			if len(buttons) != 4 {
				t.Fatalf("expected two individual and two compact buttons, got %d", len(buttons))
			}
			for _, element := range buttons {
				class := regexp.MustCompile(` class="([^"]+)"`).FindStringSubmatch(element)
				hash := regexp.MustCompile(` data-antgo-structural-hash="([^"]*)"`).FindStringSubmatch(element)
				if len(class) != 2 || len(hash) != 2 {
					t.Fatal(element)
				}
				fields := strings.Fields(class[1])
				if !slices.Contains(fields, "local-btn") || (hash[1] != "") != test.hashed || slices.Contains(fields, hash[1]) != test.hashed {
					t.Fatalf("incorrect Button classes %v for theme hash %q", fields, hash[1])
				}
			}
		})
	}
}
