package demos

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

// This file adapts only independent native inputs, never expected values.
//
//go:embed card-audit.json
var cardAuditJSON []byte

func cardAuditStyle(m map[string]json.RawMessage, k string) semantic.Style {
	return spinStyle(tooltipGet[map[string]any](m, k))
}
func cardAuditSemantic(info semantic.Info, layer string, classes, styles bool) semantic.Slots {
	p := info.Props.(card.Props)
	small := p.Size == card.Small
	borderless := p.Variant == card.Borderless
	size, variant, bg, padding := "other", "bordered", "rgb(65,43,21)", "17px"
	if small {
		size = "small"
		bg = "rgb(12,34,56)"
		padding = "9px"
	}
	if borderless {
		variant = "borderless"
	}
	out := semantic.Slots{}
	if classes {
		out.ClassNames = semantic.ClassNames{"root": layer + "-" + size + "-" + variant, "body": layer + "-body"}
	}
	if styles {
		out.Styles = semantic.Styles{"root": {"background-color": bg}, "body": {"padding": padding}}
	}
	return out
}
func cardAuditDefinition() semantic.Definition {
	return semantic.Definition{Name: "go:card-audit@1", Component: "Card", Resolve: func(info semantic.Info) semantic.Slots { return cardAuditSemantic(info, "provider-card", true, true) }}
}
func cardAuditSlots(m map[string]json.RawMessage) (semantic.Slots, semantic.Resolver) {
	c := tooltipGet[map[string]json.RawMessage](m, "classNames")
	s := tooltipGet[map[string]json.RawMessage](m, "styles")
	cc := len(c["$callback"]) > 0
	sc := len(s["$callback"]) > 0
	slots := semantic.Slots{ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}
	if !cc {
		for k, v := range c {
			slots.ClassNames[k] = tooltipString(v)
		}
	}
	if !sc {
		for k, v := range s {
			var values map[string]any
			json.Unmarshal(v, &values)
			slots.Styles[k] = spinStyle(values)
		}
	}
	var resolver semantic.Resolver
	if cc || sc {
		resolver = func(info semantic.Info) semantic.Slots { return cardAuditSemantic(info, "root", cc, sc) }
	}
	return slots, resolver
}
func tooltipString(v json.RawMessage) string { var s string; json.Unmarshal(v, &s); return s }
func cardAuditAttrs(m map[string]json.RawMessage) templ.Attributes {
	a := templ.Attributes{}
	for _, k := range []string{"role", "aria-label", "data-purpose", "tabIndex"} {
		if v, ok := m[k]; ok {
			var x any
			json.Unmarshal(v, &x)
			name := k
			if name == "tabIndex" {
				name = "tabindex"
			}
			a[name] = x
		}
	}
	return a
}
func cardAuditNode(raw json.RawMessage) content.Node {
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
			nodes = append(nodes, slotContentForAudit(cardAuditNode(b)))
		}
		return content.View(antgo.Group(nodes...))
	case map[string]any:
		if _, ok := x["$undefined"]; ok {
			return content.Node{}
		}
		var m map[string]json.RawMessage
		json.Unmarshal(raw, &m)
		kind := tooltipGet[string](m, "node")
		switch kind {
		case "empty-component":
			return content.View(templ.NopComponent)
		case "fragment":
			return content.View(antgo.Group(cardAuditChildren(m["children"])...))
		case "wrapper":
			return content.View(antgo.Group(cardAuditChildren(m["child"])...))
		case "card", "grid", "meta":
			return content.View(cardAuditComponent(kind, tooltipGet[map[string]json.RawMessage](m, "props"), m["children"], ""))
		case "svg":
			return content.View(cardAuditSVG())
		case "span", "div":
			attrs := templ.Attributes{"data-antgo-reset": "false"}
			for k, v := range tooltipGet[map[string]any](m, "attrs") {
				attrs[k] = v
			}
			children := m["children"]
			if len(children) == 0 && kind == "span" {
				text := tooltipGet[string](m, "text")
				if text == "" {
					text = "Span"
				}
				children, _ = json.Marshal(text)
			}
			return content.View(element.HTML(kind)(attrs, antgo.Group(cardAuditChildren(children)...)))
		case "button":
			id, text := tooltipGet[string](m, "id"), tooltipGet[string](m, "text")
			if id == "" {
				id = "native-card-button"
			}
			if text == "" {
				text = "Action"
			}
			return content.View(element.HTML("button")(templ.Attributes{"id": id, "type": "button", "data-antgo-reset": "false"}, antgo.Text(text)))
		case "input":
			id, text, label := tooltipGet[string](m, "id"), tooltipGet[string](m, "value"), tooltipGet[string](m, "label")
			if id == "" {
				id = "native-card-input"
			}
			if text == "" {
				text = "Native draft"
			}
			if label == "" {
				label = "Card draft"
			}
			return content.View(cardAuditVoid("input", templ.Attributes{"id": id, "value": text, "aria-label": label, "data-antgo-reset": "false"}))
		case "img":
			attrs := templ.Attributes{"width": 160, "height": 72, "alt": "Native cover", "src": `data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="160" height="72"%3E%3Crect width="160" height="72" fill="%231677ff"/%3E%3C/svg%3E`, "data-antgo-reset": "false"}
			for k, v := range tooltipGet[map[string]any](m, "attrs") {
				attrs[k] = v
			}
			return content.View(cardAuditVoid("img", attrs))
		}
	}
	panic("card audit: unsupported finite content")
}

// Arrays and explicit fragments are logical children, while an opaque component
// remains one item. Neither path inspects rendered HTML for a Grid class.
func cardAuditChildren(raw json.RawMessage) []templ.Component {
	if len(raw) == 0 {
		return nil
	}
	if raw[0] == '[' {
		var a []json.RawMessage
		json.Unmarshal(raw, &a)
		nodes := []templ.Component{}
		for _, v := range a {
			nodes = append(nodes, cardAuditChildren(v)...)
		}
		return nodes
	}
	var m map[string]json.RawMessage
	if raw[0] == '{' {
		json.Unmarshal(raw, &m)
		kind := tooltipGet[string](m, "node")
		if kind == "fragment" {
			return []templ.Component{card.Fragment(cardAuditChildren(m["children"])...)}
		}
		if kind == "card" || kind == "grid" || kind == "meta" {
			return []templ.Component{cardAuditComponent(kind, tooltipGet[map[string]json.RawMessage](m, "props"), m["children"], "")}
		}
	}
	return []templ.Component{card.Value(cardAuditNode(raw))}
}
func cardAuditComponent(kind string, m map[string]json.RawMessage, children json.RawMessage, id string) templ.Component {
	if v := tooltipGet[string](m, "id"); v != "" {
		id = v
	}
	slots, resolver := cardAuditSlots(m)
	switch kind {
	case "grid":
		return card.Grid(card.GridProps{ID: id, PrefixCls: tooltipGet[string](m, "prefixCls"), Class: tooltipGet[string](m, "className"), Style: cardAuditStyle(m, "style"), Hoverable: tooltipOpt[bool](m, "hoverable"), Attrs: cardAuditAttrs(m)}, cardAuditChildren(children)...)
	case "meta":
		return card.Meta(card.MetaProps{ID: id, PrefixCls: tooltipGet[string](m, "prefixCls"), Class: tooltipGet[string](m, "className"), Style: cardAuditStyle(m, "style"), Attrs: cardAuditAttrs(m), Title: cardAuditNode(m["title"]), Description: cardAuditNode(m["description"]), Avatar: cardAuditNode(m["avatar"]), ClassNames: slots.ClassNames, Styles: slots.Styles, ResolveSemantic: resolver})
	}
	return card.New(cardAuditProps(m, id), cardAuditChildren(children)...)
}
func cardAuditProps(m map[string]json.RawMessage, id string) card.Props {
	slots, resolver := cardAuditSlots(m)
	actions := []content.Node{}
	for _, v := range tooltipGet[[]json.RawMessage](m, "actions") {
		actions = append(actions, cardAuditNode(v))
	}
	return card.Props{ID: id, PrefixCls: tooltipGet[string](m, "prefixCls"), Class: tooltipGet[string](m, "className"), RootClass: tooltipGet[string](m, "rootClassName"), Style: cardAuditStyle(m, "style"), Attrs: cardAuditAttrs(m), Title: cardAuditNode(m["title"]), Extra: cardAuditNode(m["extra"]), Cover: cardAuditNode(m["cover"]), Actions: actions, Loading: tooltipGet[bool](m, "loading"), Hoverable: tooltipGet[bool](m, "hoverable"), Size: card.Size(tooltipGet[string](m, "size")), Type: card.Type(tooltipGet[string](m, "type")), Variant: card.Variant(tooltipGet[string](m, "variant")), Bordered: tooltipOpt[bool](m, "bordered"), HeadStyle: cardAuditStyle(m, "headStyle"), BodyStyle: cardAuditStyle(m, "bodyStyle"), ClassNames: slots.ClassNames, Styles: slots.Styles, ResolveSemantic: resolver}
}

func cardAuditProvider(m map[string]json.RawMessage) config.Props {
	p := config.Props{PrefixCls: tooltipGet[string](m, "prefixCls"), IconPrefixCls: tooltipGet[string](m, "iconPrefixCls"), ComponentSize: config.Size(tooltipGet[string](m, "componentSize")), Direction: config.Direction(tooltipGet[string](m, "direction"))}
	for _, name := range []string{"card", "cardMeta"} {
		if raw, ok := m[name]; ok {
			var v map[string]json.RawMessage
			json.Unmarshal(raw, &v)
			slots, resolver := cardAuditSlots(v)
			c := semantic.Config{Class: tooltipGet[string](v, "className"), Style: cardAuditStyle(v, "style"), ClassNames: slots.ClassNames, Styles: slots.Styles}
			if resolver != nil {
				r, e := SwitchSemanticRegistry()
				if e != nil {
					panic(e)
				}
				c.Resolve, e = r.Ref("go:card-audit@1")
				if e != nil {
					panic(e)
				}
			}
			if name == "card" {
				p.Card = &config.CardConfig{Config: c, Variant: config.CardVariant(tooltipGet[string](v, "variant"))}
			} else {
				p.CardMeta = &c
			}
		}
	}
	return p
}
func CardAuditComponent(raw []byte) (templ.Component, error) {
	var in struct {
		Kind                           string
		Props, Provider, LocalProvider map[string]json.RawMessage
		Children                       json.RawMessage
		Theme, Direction               string
		ThemeConfig                    json.RawMessage
		Host                           struct {
			Width float64
			Style map[string]any
		}
	}
	if e := json.Unmarshal(raw, &in); e != nil {
		return nil, e
	}
	if in.Kind == "" {
		in.Kind = "card"
	}
	node := cardAuditComponent(in.Kind, in.Props, in.Children, "native-card-root")
	if in.LocalProvider != nil {
		node = config.Provider(cardAuditProvider(in.LocalProvider), node)
	}
	p := cardAuditProvider(in.Provider)
	if in.Direction != "" {
		p.Direction = config.Direction(in.Direction)
	}
	p.Theme = progressAuditTheme(in.ThemeConfig, in.Theme)
	// The native Card fixtures use unhashed classes, including nested Skeleton.
	p.Theme.Hashed = option.Some(false)
	p.Theme.CSSVar = &theme.CSSVar{Key: "native-card-scope"}
	width := in.Host.Width
	if width == 0 {
		width = 600
	}
	style := semantic.Style{"width": fmt.Sprint(width) + "px", "font-family": "Courier", "font-size": "27px", "line-height": "2", "color": "rgb(1,2,3)", "margin": "8px"}
	for k, v := range spinStyle(in.Host.Style) {
		style[k] = v
	}
	node = tooltipAuditStyled("card-host-style", style, element.HTML("div"), templ.Attributes{"id": "native-card-host", "data-antgo-reset": "false"}, node)
	return config.Provider(p, node), nil
}
func CardNativeAudit(id string) templ.Component {
	var cases []struct {
		ID    string
		Input json.RawMessage
	}
	if e := json.Unmarshal(cardAuditJSON, &cases); e != nil {
		panic(e)
	}
	for _, c := range cases {
		if c.ID == id {
			node, e := CardAuditComponent(c.Input)
			if e != nil {
				panic(e)
			}
			return node
		}
	}
	return antgo.Text("Unknown Card audit case")
}
