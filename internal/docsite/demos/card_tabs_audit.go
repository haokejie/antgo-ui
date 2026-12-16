package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

//go:embed card-tabs-audit.json
var cardTabsAuditJSON []byte

func cardTabsAuditNode(raw json.RawMessage) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	var value any
	if err := json.Unmarshal(raw, &value); err != nil {
		panic(err)
	}
	m, ok := value.(map[string]any)
	if !ok {
		return cardAuditNode(raw)
	}
	if _, ok := m["$undefined"]; ok {
		return content.Node{}
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		panic(err)
	}
	kind := tooltipGet[string](fields, "node")
	attrs := templ.Attributes{"data-antgo-reset": "false"}
	for k, v := range tooltipGet[map[string]any](fields, "attrs") {
		attrs[k] = v
	}
	switch kind {
	case "span", "button":
		if kind == "button" {
			attrs["type"] = "button"
			if id := tooltipGet[string](fields, "id"); id != "" {
				attrs["id"] = id
			}
		}
		return content.View(element.HTML(kind)(attrs, antgo.Text(tooltipGet[string](fields, "text"))))
	case "input":
		id := tooltipGet[string](fields, "id")
		attrs = templ.Attributes{"data-antgo-reset": "false", "id": id, "aria-label": id}
		if raw, ok := fields["value"]; ok {
			attrs["value"] = tooltipString(raw)
		}
		return content.View(cardAuditVoid("input", attrs))
	case "fragment":
		children := []templ.Component{}
		for _, v := range tooltipGet[[]json.RawMessage](fields, "children") {
			children = append(children, slotContentForAudit(cardTabsAuditNode(v)))
		}
		return content.View(antgo.Group(children...))
	}
	panic("card tabs audit: unsupported finite node " + kind)
}

func cardTabsAuditSemantic(info semantic.Info, layer string) semantic.Slots {
	var small bool
	switch p := info.Props.(type) {
	case card.Props:
		small = p.Size == card.Small
	case tabs.Props:
		small = p.Size == config.Small
	default:
		panic("card tabs audit: invalid semantic family")
	}
	size, bg, padding, weight := "other", "rgb(221,231,241)", "17px", "400"
	if small {
		size, bg, padding, weight = "small", "rgb(21,31,41)", "9px", "700"
	}
	s := semantic.Slots{ClassNames: semantic.ClassNames{"root": layer + "-" + size}, Styles: semantic.Styles{"root": {"background-color": bg}}}
	if layer == "card" {
		s.ClassNames["header"] = "card-header"
		s.Styles["header"] = semantic.Style{"padding-left": padding}
	} else {
		s.ClassNames["item"] = "tabs-item"
		s.Styles["item"] = semantic.Style{"font-weight": weight}
	}
	return s
}

func cardTabsAuditOption(m map[string]json.RawMessage, name string) option.Value[string] {
	if raw, ok := m[name]; ok {
		var node map[string]json.RawMessage
		if json.Unmarshal(raw, &node) == nil && node["$undefined"] != nil {
			return option.Value[string]{}
		}
	}
	return tooltipOpt[string](m, name)
}

// CardTabsAuditComponent maps only independently authored native inputs.
// It never reads the independent expected SSR, CSS, geometry or event results.
func CardTabsAuditComponent(raw []byte) (templ.Component, error) {
	var in struct {
		Props, Provider, LocalProvider map[string]json.RawMessage
		Body                           json.RawMessage
		Theme                          json.RawMessage
		ThemeConfig                    json.RawMessage
		Host                           struct {
			Width float64
			Style map[string]any
		}
	}
	if err := json.Unmarshal(raw, &in); err != nil {
		return nil, err
	}
	m := in.Props
	p := cardAuditProps(m, "native-card-root")
	p.Title, p.Extra, p.Cover = cardTabsAuditNode(m["title"]), cardTabsAuditNode(m["extra"]), cardTabsAuditNode(m["cover"])
	if tabsHasCallback(m) {
		p.ResolveSemantic = func(info semantic.Info) semantic.Slots { return cardTabsAuditSemantic(info, "card") }
	}
	p.ActiveTabKey = cardTabsAuditOption(m, "activeTabKey")
	p.DefaultActiveTabKey = cardTabsAuditOption(m, "defaultActiveTabKey")
	if raw, ok := m["tabList"]; ok && string(raw) != "null" {
		var items []map[string]json.RawMessage
		if err := json.Unmarshal(raw, &items); err != nil {
			return nil, err
		}
		p.TabList = make([]card.TabItem, len(items))
		for i, it := range items {
			_, present := it["label"]
			p.TabList[i] = card.TabItem{Key: tooltipGet[string](it, "key"), Label: cardTabsAuditNode(it["label"]), HasLabel: present, Tab: cardTabsAuditNode(it["tab"]), MenuLabel: cardTabsAuditNode(it["label"]), Icon: cardTabsAuditNode(it["icon"]), Body: cardTabsAuditNode(it["children"]), CloseIcon: cardTabsAuditNode(it["closeIcon"]), Disabled: tooltipGet[bool](it, "disabled"), ForceRender: tooltipGet[bool](it, "forceRender"), Closable: tooltipOpt[bool](it, "closable"), DestroyOnHidden: tooltipOpt[bool](it, "destroyOnHidden"), DestroyInactiveTabPane: tooltipOpt[bool](it, "destroyInactiveTabPane"), Class: tooltipGet[string](it, "className"), Style: cardAuditStyle(it, "style")}
		}
	}
	if raw, ok := m["tabProps"]; ok && string(raw) != "null" {
		var child map[string]json.RawMessage
		if err := json.Unmarshal(raw, &child); err != nil {
			return nil, err
		}
		v := tabsAuditProps(child, nil)
		v.ID = tooltipGet[string](child, "id")
		if tabsHasCallback(child) {
			v.ResolveSemantic = func(info semantic.Info) semantic.Slots { return cardTabsAuditSemantic(info, "tabs") }
		}
		p.TabProps = &v
	}
	if raw, ok := m["tabBarExtraContent"]; ok {
		var extra map[string]json.RawMessage
		json.Unmarshal(raw, &extra)
		if extra["left"] != nil || extra["right"] != nil {
			p.TabBarExtraContent = tabs.Extra{Left: cardTabsAuditNode(extra["left"]), Right: cardTabsAuditNode(extra["right"])}
		} else {
			p.TabBarExtraContent = cardTabsAuditNode(raw)
		}
	}
	provider := func(m map[string]json.RawMessage) config.Props {
		p := cardAuditProvider(m)
		p.Tabs = tabsAuditProvider(m).Tabs
		return p
	}
	var children []templ.Component
	if len(in.Body) > 0 {
		children = []templ.Component{card.Value(cardTabsAuditNode(in.Body))}
	}
	var node templ.Component = card.New(p, children...)
	if in.LocalProvider != nil {
		node = config.Provider(provider(in.LocalProvider), node)
	}
	cfg := provider(in.Provider)
	cfg.Theme = progressAuditTheme(in.ThemeConfig, "")
	if len(in.Theme) > 0 {
		var names []string
		if in.Theme[0] == '[' {
			if err := json.Unmarshal(in.Theme, &names); err != nil {
				return nil, err
			}
		} else {
			var name string
			if err := json.Unmarshal(in.Theme, &name); err != nil {
				return nil, err
			}
			names = []string{name}
		}
		for _, name := range names {
			switch name {
			case "default":
				cfg.Theme.Algorithm = append(cfg.Theme.Algorithm, theme.DefaultAlgorithm)
			case "dark":
				cfg.Theme.Algorithm = append(cfg.Theme.Algorithm, theme.DarkAlgorithm)
			case "compact":
				cfg.Theme.Algorithm = append(cfg.Theme.Algorithm, theme.CompactAlgorithm)
			default:
				return nil, fmt.Errorf("unknown Card Tabs audit theme %q", name)
			}
		}
	}
	// The native Card fixtures use unhashed classes, including nested Skeleton.
	cfg.Theme.Hashed = option.Some(false)
	cfg.Theme.CSSVar = &theme.CSSVar{Key: "native-card-tabs"}
	width := in.Host.Width
	if width == 0 {
		width = 600
	}
	style := semantic.Style{"width": fmt.Sprint(width) + "px", "font-family": "Courier", "font-size": "27px", "line-height": "2", "color": "rgb(1,2,3)", "margin": "8px"}
	for k, v := range spinStyle(in.Host.Style) {
		style[k] = v
	}
	node = tooltipAuditStyled("card-tabs-host-style", style, element.HTML("div"), templ.Attributes{"id": "native-card-tabs-host", "data-antgo-reset": "false"}, node)
	return config.Provider(cfg, node), nil
}

func CardTabsNativeAudit(id string) templ.Component {
	var cases []struct {
		ID    string
		Input json.RawMessage
	}
	if err := json.Unmarshal(cardTabsAuditJSON, &cases); err != nil {
		panic(err)
	}
	for _, c := range cases {
		if c.ID == id {
			node, err := CardTabsAuditComponent(c.Input)
			if err != nil {
				panic(err)
			}
			return node
		}
	}
	return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("unknown Card Tabs audit %q", id) })
}
