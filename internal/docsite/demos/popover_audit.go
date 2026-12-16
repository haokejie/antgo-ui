package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

// Only independent input descriptors are embedded; expected native results live
// separately in tests/conformance/popover.json.
//
//go:embed popover-audit.json
var popoverAuditJSON []byte

func popoverAuditNode(raw json.RawMessage, slot string) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	var v any
	if e := json.Unmarshal(raw, &v); e != nil {
		panic(e)
	}
	switch x := v.(type) {
	case nil:
		return content.Null()
	case bool:
		return content.Bool(x)
	case string:
		return content.Text(x)
	case float64:
		return content.Number(x)
	case []any:
		nodes := []templ.Component{}
		for _, n := range x {
			b, _ := json.Marshal(n)
			nodes = append(nodes, slotContentForAudit(popoverAuditNode(b, slot)))
		}
		return content.View(antgo.Group(nodes...))
	case map[string]any:
		if _, ok := x["$undefined"]; ok {
			return content.Node{}
		}
		if r, ok := x["render"]; ok {
			b, _ := json.Marshal(r)
			return popoverAuditNode(b, slot)
		}
		get := func(k, d string) string {
			if s, ok := x[k].(string); ok {
				return s
			}
			return d
		}
		switch get("node", "") {
		case "fragment":
			b, _ := json.Marshal(x["children"])
			if x["children"] == nil {
				b = []byte(`[]`)
			}
			return popoverAuditNode(b, slot)
		case "empty-component":
			return content.View(templ.NopComponent)
		case "button":
			style := map[string]any{}
			if m, ok := x["style"].(map[string]any); ok {
				style = m
			}
			id := get("id", "native-content-button")
			return content.View(tooltipAuditStyled(id+"-style", spinStyle(style), element.HTML("button"), templ.Attributes{"id": id, "type": "button"}, antgo.Text(get("text", "操作"))))
		case "input":
			return content.View(tooltipAuditVoid(templ.Attributes{"id": get("id", "native-content-input"), "value": get("value", "native draft"), "aria-label": get("label", "内容草稿")}))
		case "span":
			attrs := templ.Attributes{}
			if m, ok := x["attrs"].(map[string]any); ok {
				for k, v := range m {
					attrs[k] = v
				}
			}
			return content.View(element.HTML("span")(attrs, antgo.Text(get("text", "文本"))))
		case "svg":
			return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
				_, e := io.WriteString(w, `<svg width="16" height="16" viewBox="0 0 16 16" data-native-svg="`+slot+`"><path d="M2 8h12" stroke="currentColor"></path></svg>`)
				return e
			}))
		}
	}
	panic("popover audit: unsupported node " + string(raw))
}
func slotContentForAudit(n content.Node) templ.Component {
	// Use the same public content rendering as production rather than HTML output
	// heuristics: opaque empty fragments remain logically present.
	return popoverAuditSlot(n)
}
func popoverAuditSlot(n content.Node) templ.Component { return tooltipContent(n) }
func popoverAuditTriggers(m map[string]json.RawMessage) []string {
	raw, ok := m["trigger"]
	if !ok {
		return nil
	}
	var v any
	json.Unmarshal(raw, &v)
	if s, ok := v.(string); ok {
		return []string{s}
	}
	out := []string{}
	if list, ok := v.([]any); ok {
		for _, n := range list {
			out = append(out, n.(string))
		}
	}
	return out
}
func popoverAuditProvider(m map[string]json.RawMessage) config.Props {
	p := config.Props{PrefixCls: tooltipGet[string](m, "prefixCls"), Direction: config.Direction(tooltipGet[string](m, "direction"))}
	if raw, ok := m["theme"]; ok {
		p.Theme = progressAuditTheme(raw, "")
	}
	for _, name := range []string{"popover", "tooltip"} {
		raw, ok := m[name]
		if !ok {
			continue
		}
		var d map[string]json.RawMessage
		json.Unmarshal(raw, &d)
		s := tooltipSem(d)
		a, c := tooltipArrow(d)
		base := semantic.Config{Class: tooltipGet[string](d, "className"), Style: spinStyle(tooltipGet[map[string]any](d, "style")), ClassNames: s.ClassNames, Styles: s.Styles}
		if name == "popover" {
			p.Popover = &config.PopoverConfig{Config: base, Arrow: a, PointAtCenter: c, Trigger: popoverAuditTriggers(d), MouseEnterDelay: tooltipOpt[float64](d, "mouseEnterDelay"), MouseLeaveDelay: tooltipOpt[float64](d, "mouseLeaveDelay")}
		} else {
			p.Tooltip = &config.TooltipConfig{Config: base, Arrow: a, PointAtCenter: c, Trigger: popoverAuditTriggers(d), MouseEnterDelay: tooltipOpt[float64](d, "mouseEnterDelay"), MouseLeaveDelay: tooltipOpt[float64](d, "mouseLeaveDelay")}
		}
	}
	return p
}
func PopoverAuditComponent(raw []byte) (templ.Component, error) {
	var in struct {
		Title, Content, PanelChildren                                             json.RawMessage
		Props, Child, Provider, LocalProvider                                     map[string]json.RawMessage
		Theme, Direction, PopupContainer, LegacyContainer, ProviderPopupContainer string
		ThemeConfig                                                               json.RawMessage
		Panel, UniqueProvider, SemanticCallback                                   bool
		Host                                                                      struct {
			Width, Height float64
			Style         map[string]any
		}
		Anchor struct {
			X, Y  *float64
			Fixed bool
		}
	}
	if e := json.Unmarshal(raw, &in); e != nil {
		return nil, e
	}
	m := in.Props
	// JSON undefined remains omitted in the Go option mapping.
	for k, v := range m {
		var marker map[string]bool
		if json.Unmarshal(v, &marker) == nil && marker["$undefined"] {
			delete(m, k)
		}
	}
	s := tooltipSem(m)
	a, c := tooltipArrow(m)
	p := popover.Props{ID: "native-popover-owner", TriggerID: "native-trigger", ContentID: "native-popover", Title: popoverAuditNode(in.Title, "title"), Content: popoverAuditNode(in.Content, "content"), Open: tooltipOpt[bool](m, "open"), DefaultOpen: tooltipOpt[bool](m, "defaultOpen"), Arrow: a, PointAtCenter: c, Placement: popover.Placement(tooltipGet[string](m, "placement")), Unique: tooltipOpt[bool](m, "unique"), Trigger: popoverAuditTriggers(m), DestroyOnHidden: tooltipOpt[bool](m, "destroyOnHidden"), DestroyTooltipOnHide: tooltipOpt[bool](m, "destroyTooltipOnHide"), Fresh: tooltipOpt[bool](m, "fresh"), ForceRender: tooltipOpt[bool](m, "forceRender"), Color: tooltipOpt[string](m, "color"), ZIndex: tooltipOpt[float64](m, "zIndex"), PrefixCls: tooltipGet[string](m, "prefixCls"), RootClass: tooltipGet[string](m, "rootClassName"), Class: tooltipGet[string](m, "className"), Style: spinStyle(tooltipGet[map[string]any](m, "style")), ClassNames: s.ClassNames, Styles: s.Styles, OpenClass: tooltipGet[string](m, "openClassName"), OverlayClass: tooltipGet[string](m, "overlayClassName"), OverlayStyle: spinStyle(tooltipGet[map[string]any](m, "overlayStyle")), OverlayInnerStyle: spinStyle(tooltipGet[map[string]any](m, "overlayInnerStyle")), MouseEnterDelay: tooltipOpt[float64](m, "mouseEnterDelay"), MouseLeaveDelay: tooltipOpt[float64](m, "mouseLeaveDelay"), Align: tooltipAlign(m["align"])}
	if in.SemanticCallback {
		p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			props := info.Props.(popover.Props)
			bg := "rgb(4, 5, 6)"
			if props.Open.Or(false) {
				bg = "rgb(1, 2, 3)"
			}
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": "callback-root", "container": "callback-container", "arrow": "callback-arrow", "title": "callback-title", "content": "callback-content"}, Styles: semantic.Styles{"root": {"background-color": bg}, "container": {"padding": "17px"}, "title": {"color": "#123456"}, "content": {"font-weight": "600"}}}
		}
	}
	for slot, r := range map[string]json.RawMessage{"title": in.Title, "content": in.Content} {
		var n map[string]json.RawMessage
		if json.Unmarshal(r, &n) == nil {
			if v, ok := n["render"]; ok {
				value := popoverAuditNode(v, slot)
				if slot == "title" {
					p.Title = content.Node{}
					p.RenderTitle = func() content.Node { return value }
				} else {
					p.Content = content.Node{}
					p.RenderContent = func() content.Node { return value }
				}
			}
		}
	}
	if r, ok := m["autoAdjustOverflow"]; ok {
		if len(r) > 0 && r[0] == '{' {
			b := append([]byte(`{"overflow":`), r...)
			b = append(b, '}')
			p.Overflow = tooltipAlign(b).Overflow
		} else {
			p.AutoAdjustOverflow = tooltipOpt[bool](m, "autoAdjustOverflow")
		}
	}
	if r, ok := m["builtinPlacements"]; ok {
		var v map[string]json.RawMessage
		json.Unmarshal(r, &v)
		p.BuiltinPlacements = map[popover.Placement]popover.Align{}
		for k, a := range v {
			p.BuiltinPlacements[popover.Placement(k)] = tooltipAlign(a)
		}
	}
	if r, ok := m["motion"]; ok {
		var v map[string]json.RawMessage
		json.Unmarshal(r, &v)
		p.MotionName = tooltipGet[string](v, "motionName")
	}
	target := in.PopupContainer
	if target == "" {
		target = in.LegacyContainer
	}
	switch target {
	case "host":
		p.PopupContainer = "native-container"
	case "parent":
		p.PopupContainer = "native-anchor"
	}
	child := in.Child
	if child == nil {
		child = map[string]json.RawMessage{}
	}
	tag := "button"
	if tooltipGet[string](child, "node") == "fragment" {
		tag = "span"
	}
	p.RenderTrigger = element.HTML(tag)
	p.TriggerAttrs = templ.Attributes{}
	p.TriggerClass = tooltipGet[string](child, "className")
	if p.TriggerClass == "" {
		p.TriggerClass = "child-original"
	}
	if tag == "button" {
		p.TriggerAttrs["type"] = "button"
		p.TriggerStyle = semantic.Style{"width": "120px", "height": "32px", "font-size": "14px", "font-family": "Courier"}
	} else {
		p.TriggerClass = ""
	}
	for k, v := range spinStyle(tooltipGet[map[string]any](child, "style")) {
		p.TriggerStyle[k] = v
	}
	if tooltipGet[bool](child, "disabled") {
		p.TriggerAttrs["disabled"] = true
	}
	label := tooltipGet[string](child, "text")
	if label == "" {
		label = "Trigger"
	}
	if tag == "span" && label == "Trigger" {
		label = "Fragment"
	}
	var node templ.Component = popover.New(p, antgo.Text(label))
	if in.Panel {
		node = popover.Panel(popover.PanelProps{Props: p, Children: popoverAuditNode(in.PanelChildren, "panelChildren")})
	}
	if in.UniqueProvider {
		node = tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "native-unique"}, node)
	}
	if in.LocalProvider != nil {
		node = config.Provider(popoverAuditProvider(in.LocalProvider), node)
	}
	provider := popoverAuditProvider(in.Provider)
	provider.Direction = config.Direction(in.Direction)
	provider.Theme = progressAuditTheme(in.ThemeConfig, in.Theme)
	provider.Theme.CSSVar = &theme.CSSVar{Key: "native-popover-scope"}
	if in.ProviderPopupContainer == "host" {
		provider.PopupContainer = "native-container"
	}
	anchor := semantic.Style{}
	if !in.Panel {
		anchor = semantic.Style{"position": "absolute", "left": "280px", "top": "240px"}
		if in.Anchor.Fixed {
			anchor["position"] = "fixed"
		}
		if in.Anchor.X != nil {
			anchor["left"] = fmt.Sprint(*in.Anchor.X) + "px"
		}
		if in.Anchor.Y != nil {
			anchor["top"] = fmt.Sprint(*in.Anchor.Y) + "px"
		}
	}
	node = tooltipAuditStyled("popover-anchor-style", anchor, element.HTML("div"), templ.Attributes{"id": "native-anchor"}, node)
	host := semantic.Style{"position": "fixed", "left": "8px", "top": "8px", "width": "600px", "height": "480px", "max-width": "none", "font-family": "Courier", "font-size": "27px", "line-height": "2", "color": "rgb(1, 2, 3)", "z-index": "3"}
	if in.Host.Width != 0 {
		host["width"] = fmt.Sprint(in.Host.Width) + "px"
	}
	if in.Host.Height != 0 {
		host["height"] = fmt.Sprint(in.Host.Height) + "px"
	}
	for k, v := range spinStyle(in.Host.Style) {
		host[k] = v
	}
	node = tooltipAuditStyled("popover-host-style", host, element.HTML("div"), templ.Attributes{"id": "native-host", "lang": "en"}, node)
	if target == "host" || in.ProviderPopupContainer == "host" {
		node = tooltipAuditStyled("popover-container-style", semantic.Style{"position": "fixed", "left": "8px", "top": "8px", "width": "calc(100vw - 16px)", "height": "480px"}, element.HTML("div"), templ.Attributes{"id": "native-container"}, node)
	}
	component := config.Provider(provider, node)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		if e = scope.RegisterSharedStyle("popover-audit-root-var", `:root{--native-color:#246810}`); e != nil {
			return e
		}
		return component.Render(ctx, w)
	}), nil
}
func PopoverNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		var cases map[string]json.RawMessage
		if e := json.Unmarshal(popoverAuditJSON, &cases); e != nil {
			return e
		}
		raw, ok := cases[id]
		if !ok {
			return fmt.Errorf("popover audit: unknown %s", id)
		}
		node, e := PopoverAuditComponent(raw)
		if e != nil {
			return e
		}
		return node.Render(ctx, w)
	})
}
