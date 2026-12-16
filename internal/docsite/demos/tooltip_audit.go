package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"maps"
)

//go:embed tooltip-audit.json
var tooltipAuditJSON []byte

func tooltipOpt[T any](m map[string]json.RawMessage, k string) option.Value[T] {
	v, ok := m[k]
	if !ok {
		return option.Value[T]{}
	}
	if string(v) == "null" {
		return option.Null[T]()
	}
	var x T
	if e := json.Unmarshal(v, &x); e != nil {
		panic(e)
	}
	return option.Some(x)
}
func tooltipGet[T any](m map[string]json.RawMessage, k string) T {
	var v T
	if x, ok := m[k]; ok {
		if e := json.Unmarshal(x, &v); e != nil {
			panic(e)
		}
	}
	return v
}
func tooltipNode(raw json.RawMessage) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	var s struct {
		Kind      string
		Value     json.RawMessage
		Tag, Text string
		Style     map[string]any
		Children  []json.RawMessage
	}
	if e := json.Unmarshal(raw, &s); e != nil {
		panic(e)
	}
	switch s.Kind {
	case "", "undefined":
		return content.Node{}
	case "null":
		return content.Null()
	case "text":
		var v string
		json.Unmarshal(s.Value, &v)
		return content.Text(v)
	case "number":
		var v float64
		json.Unmarshal(s.Value, &v)
		return content.Number(v)
	case "bool":
		var v bool
		json.Unmarshal(s.Value, &v)
		return content.Bool(v)
	case "function":
		return content.View(tooltipContent(tooltipNode(s.Value)))
	case "fragment":
		var out []templ.Component
		for _, c := range s.Children {
			n := tooltipNode(c)
			out = append(out, tooltipContent(n))
		}
		return content.View(render.Group(out...))
	case "element":
		tag := s.Tag
		if tag == "" {
			tag = "em"
		}
		text := s.Text
		if text == "" {
			text = "Tooltip content"
		}
		return content.View(tooltipAuditStyled("native-title-element", spinStyle(s.Style), element.HTML(tag), templ.Attributes{"class": "original-content", "data-native-content": "title"}, antgo.Text(text)))
	case "input":
		return content.View(tooltipAuditVoid(templ.Attributes{"id": "native-content-input", "data-native-content": "input", "value": "content draft"}))
	}
	panic("tooltip audit node: " + s.Kind)
}
func tooltipContent(n content.Node) templ.Component {
	switch n.Kind() {
	case "view":
		return n.Component()
	case "text":
		return antgo.Text(n.TextValue())
	case "number":
		return antgo.Text(fmt.Sprint(n.NumberValue()))
	default:
		return templ.NopComponent
	}
}
func tooltipAuditVoid(attrs templ.Attributes) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, e := io.WriteString(w, "<input"); e != nil {
			return e
		}
		if e := templ.RenderAttributes(ctx, w, attrs); e != nil {
			return e
		}
		_, e := io.WriteString(w, ">")
		return e
	})
}
func tooltipAuditStyled(id string, style semantic.Style, renderer element.Renderer, attrs templ.Attributes, body templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		attrs = maps.Clone(attrs)
		attrs["data-antgo-reset"] = "false"
		attrs["data-antgo-semantic-owner"] = id
		attrs["data-antgo-semantic-state"] = "static"
		css, e := semanticstyles.OwnedCSS(id, []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": style})}})
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id), id, css); e != nil {
			return e
		}
		return renderer(attrs, body).Render(ctx, w)
	})
}
func tooltipAlign(raw json.RawMessage) tooltip.Align {
	m := map[string]json.RawMessage{}
	if len(raw) > 0 {
		if e := json.Unmarshal(raw, &m); e != nil {
			panic(e)
		}
	}
	overflow := tooltipGet[map[string]json.RawMessage](m, "overflow")
	a := tooltip.Align{Points: tooltipGet[[]string](m, "points"), Offset: tooltipGet[[]any](m, "offset"), TargetOffset: tooltipGet[[]any](m, "targetOffset"), DynamicInset: tooltipOpt[bool](m, "dynamicInset"), AutoArrow: tooltipOpt[bool](m, "autoArrow"), HTMLRegion: tooltipGet[string](m, "htmlRegion")}
	if _, ok := m["overflow"]; ok {
		a.Overflow = &tooltip.Overflow{}
	}
	if a.Overflow != nil {
		a.Overflow.AdjustX = tooltipGet[any](overflow, "adjustX")
		a.Overflow.AdjustY = tooltipGet[any](overflow, "adjustY")
		a.Overflow.ShiftX = tooltipGet[any](overflow, "shiftX")
		a.Overflow.ShiftY = tooltipGet[any](overflow, "shiftY")
	}
	return a
}
func tooltipSem(m map[string]json.RawMessage) semantic.Slots {
	cn := tooltipGet[map[string]string](m, "classNames")
	st := spinStyles(tooltipGet[map[string]map[string]any](m, "styles"))
	if tooltipGet[bool](m, "semanticFn") {
		if cn == nil {
			cn = map[string]string{"root": "fn-root", "container": "fn-container", "arrow": "fn-arrow"}
		}
		if len(st) == 0 {
			st = semantic.Styles{"container": {"font-weight": "700"}}
		}
	}
	return semantic.Slots{ClassNames: cn, Styles: st}
}
func tooltipArrow(m map[string]json.RawMessage) (option.Value[bool], option.Value[bool]) {
	if raw, ok := m["arrow"]; ok {
		if string(raw) == "null" {
			return option.Null[bool](), option.Value[bool]{}
		}
		if string(raw) == "true" || string(raw) == "false" {
			return tooltipOpt[bool](m, "arrow"), option.Value[bool]{}
		}
		var a map[string]json.RawMessage
		json.Unmarshal(raw, &a)
		return option.Value[bool]{}, tooltipOpt[bool](a, "pointAtCenter")
	}
	return option.Value[bool]{}, option.Value[bool]{}
}
func TooltipAuditComponent(raw []byte) (templ.Component, error) {
	var in struct {
		ID, Direction, AntPrefix, Container string
		Props                               map[string]json.RawMessage
		Child                               map[string]json.RawMessage
		Providers                           []map[string]json.RawMessage
		Theme                               json.RawMessage
		Host                                map[string]any
	}
	if e := json.Unmarshal(raw, &in); e != nil {
		return nil, e
	}
	m := in.Props
	s := tooltipSem(m)
	arrow, center := tooltipArrow(m)
	p := tooltip.Props{ID: "native-owner", TriggerID: "native-trigger", ContentID: "native-tooltip", Title: tooltipNode(m["title"]), Overlay: tooltipNode(m["overlay"]), Open: tooltipOpt[bool](m, "open"), DefaultOpen: tooltipOpt[bool](m, "defaultOpen"), Disabled: tooltipOpt[bool](m, "disabled"), Arrow: arrow, PointAtCenter: center, Placement: tooltip.Placement(tooltipGet[string](m, "placement")), DestroyOnHidden: tooltipOpt[bool](m, "destroyOnHidden"), DestroyTooltipOnHide: tooltipOpt[bool](m, "destroyTooltipOnHide"), Fresh: tooltipOpt[bool](m, "fresh"), ForceRender: tooltipOpt[bool](m, "forceRender"), Color: tooltipOpt[string](m, "color"), ZIndex: tooltipOpt[float64](m, "zIndex"), PrefixCls: tooltipGet[string](m, "prefixCls"), RootClass: tooltipGet[string](m, "rootClassName"), Class: tooltipGet[string](m, "className"), Style: spinStyle(tooltipGet[map[string]any](m, "style")), ClassNames: s.ClassNames, Styles: s.Styles, OpenClass: tooltipGet[string](m, "openClassName"), OverlayStyle: spinStyle(tooltipGet[map[string]any](m, "overlayStyle")), OverlayInnerStyle: spinStyle(tooltipGet[map[string]any](m, "overlayInnerStyle")), MouseEnterDelay: tooltipOpt[float64](m, "mouseEnterDelay"), MouseLeaveDelay: tooltipOpt[float64](m, "mouseLeaveDelay"), Align: tooltipAlign(m["align"])}
	if raw, ok := m["autoAdjustOverflow"]; ok {
		if len(raw) > 0 && raw[0] == '{' {
			wrapped := append([]byte(`{"overflow":`), raw...)
			wrapped = append(wrapped, '}')
			p.Overflow = tooltipAlign(wrapped).Overflow
		} else {
			p.AutoAdjustOverflow = tooltipOpt[bool](m, "autoAdjustOverflow")
		}
	}

	if raw, ok := m["builtinPlacements"]; ok {
		var v map[string]json.RawMessage
		json.Unmarshal(raw, &v)
		p.BuiltinPlacements = map[tooltip.Placement]tooltip.Align{}
		for k, a := range v {
			p.BuiltinPlacements[tooltip.Placement(k)] = tooltipAlign(a)
		}
	}
	kind := tooltipGet[string](in.Child, "kind")
	if kind == "" {
		kind = "span"
	}
	attrs := tooltipGet[map[string]any](in.Child, "attrs")
	p.TriggerAttrs = templ.Attributes{}
	p.TriggerClass = "original-trigger"
	for k, v := range attrs {
		if k == "className" {
			p.TriggerClass = v.(string)
		} else {
			p.TriggerAttrs[k] = v
		}
	}
	body := antgo.Text("Trigger")
	if _, ok := in.Child["text"]; ok {
		body = antgo.Text(tooltipGet[string](in.Child, "text"))
	}
	if kind == "span" || kind == "button" || kind == "input" {
		p.TriggerStyle = semanticstyles.MergeStyle(semantic.Style{"display": "inline-block", "position": "absolute", "left": "100px", "top": "100px", "width": "100px", "height": "32px"}, spinStyle(tooltipGet[map[string]any](in.Child, "style")))
		if kind == "button" {
			p.TriggerAttrs["type"] = "button"
			p.TriggerStyle["font"] = "inherit"
		}
		if kind == "input" {
			p.TriggerAttrs["type"] = "text"
			p.TriggerAttrs["value"] = "trigger draft"
			p.RenderTrigger = func(a templ.Attributes, _ templ.Component) templ.Component { return tooltipAuditVoid(a) }
		} else {
			p.RenderTrigger = element.HTML(kind)
		}
		if tooltipGet[bool](in.Child, "disabled") {
			p.TriggerAttrs["disabled"] = true
		}
	} else {
		p.TriggerClass = ""
		data, _ := json.Marshal(in.Child)
		body = tooltipContent(tooltipNode(data))
	}
	if in.Container == "host" {
		p.PopupContainer = "native-host"
	}
	if in.Container == "custom" {
		p.PopupContainer = "native-custom-container"
	}
	if in.Container == "inline" {
		p.PopupContainer = "inline"
	}
	var node templ.Component = tooltip.New(p, body)
	for i := len(in.Providers) - 1; i >= 0; i-- {
		d := in.Providers[i]
		cp := config.Props{}
		if tooltipGet[string](d, "container") == "host" {
			cp.PopupContainer = "native-host"
		}
		if v, ok := d["tooltip"]; ok {
			var m map[string]json.RawMessage
			json.Unmarshal(v, &m)
			s := tooltipSem(m)
			arrow, center := tooltipArrow(m)
			tc := &config.TooltipConfig{Config: semantic.Config{Class: tooltipGet[string](m, "className"), Style: spinStyle(tooltipGet[map[string]any](m, "style")), ClassNames: s.ClassNames, Styles: s.Styles}, Arrow: arrow, PointAtCenter: center, MouseEnterDelay: tooltipOpt[float64](m, "mouseEnterDelay"), MouseLeaveDelay: tooltipOpt[float64](m, "mouseLeaveDelay")}
			if raw, ok := m["trigger"]; ok {
				var v any
				json.Unmarshal(raw, &v)
				switch x := v.(type) {
				case string:
					tc.Trigger = []string{x}
				case []any:
					tc.Trigger = []string{}
					for _, v := range x {
						tc.Trigger = append(tc.Trigger, v.(string))
					}
				}
			}
			cp.Tooltip = tc
		}
		node = config.Provider(cp, node)
	}
	var ts theme.Config
	if len(in.Theme) > 0 {
		var spec map[string]any
		json.Unmarshal(in.Theme, &spec)
		if spec["token"] == nil {
			spec["token"] = map[string]any{}
		}
		if spec["components"] == nil {
			spec["components"] = map[string]any{}
		}
		v, _ := json.Marshal(spec)
		if e := json.Unmarshal(v, &ts); e != nil {
			return nil, e
		}
	}
	ts.Hashed = option.Some(false)
	ts.CSSVar = &theme.CSSVar{Key: "native-tooltip"}
	node = config.Provider(config.Props{Theme: &ts, Direction: config.Direction(in.Direction), PrefixCls: in.AntPrefix}, node)
	host := semanticstyles.MergeStyle(semantic.Style{"width": "600px", "height": "400px", "position": "absolute", "left": "300px", "top": "200px", "font-family": "Courier New", "font-size": "27px", "line-height": "2", "color": "rgb(1, 2, 3)"}, spinStyle(in.Host))
	hostNode := tooltipAuditStyled("tooltip-native-host-style", host, element.HTML("div"), templ.Attributes{"id": "native-host"}, node)
	if in.Container == "custom" {
		return antgo.Group(hostNode, tooltipAuditStyled("tooltip-custom-holder-style", semantic.Style{"position": "absolute", "left": "100px", "top": "80px", "width": "1000px", "height": "600px", "pointer-events": "none"}, element.HTML("div"), templ.Attributes{"id": "native-custom-container"}, nil)), nil
	}
	return hostNode, nil
}
func TooltipNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		var inputs map[string]json.RawMessage
		if e := json.Unmarshal(tooltipAuditJSON, &inputs); e != nil {
			return e
		}
		raw, ok := inputs[id]
		if !ok {
			return fmt.Errorf("tooltip audit: unknown %s", id)
		}
		node, e := TooltipAuditComponent(raw)
		if e != nil {
			return e
		}
		return node.Render(ctx, w)
	})
}
