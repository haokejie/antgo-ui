package demos

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"strings"
)

// This adapter consumes independent input data only.
//
//go:embed tabs-audit.json
var tabsAuditJSON []byte

func tabsAuditSlots(m map[string]json.RawMessage) semantic.Slots {
	out := semantic.Slots{ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}
	for k, v := range tooltipGet[map[string]json.RawMessage](m, "classNames") {
		if k == "popup" {
			out.ClassNames["popup.root"] = tooltipGet[string](tooltipGet[map[string]json.RawMessage](map[string]json.RawMessage{"x": v}, "x"), "root")
		} else if k != "$callback" {
			out.ClassNames[k] = tooltipString(v)
		}
	}
	for k, v := range tooltipGet[map[string]json.RawMessage](m, "styles") {
		if k == "popup" {
			var m map[string]json.RawMessage
			json.Unmarshal(v, &m)
			out.Styles["popup.root"] = cardAuditStyle(m, "root")
		} else if k != "$callback" {
			var m map[string]any
			json.Unmarshal(v, &m)
			out.Styles[k] = spinStyle(m)
		}
	}
	return out
}
func tabsAuditProps(m map[string]json.RawMessage, items []map[string]json.RawMessage) tabs.Props {
	slots := tabsAuditSlots(m)
	p := tabs.Props{ID: "native-tabs-root", PrefixCls: tooltipGet[string](m, "prefixCls"), Class: tooltipGet[string](m, "className"), RootClass: tooltipGet[string](m, "rootClassName"), Style: cardAuditStyle(m, "style"), Attrs: cardAuditAttrs(m), Type: tabs.Kind(tooltipGet[string](m, "type")), Size: config.Size(tooltipGet[string](m, "size")), Placement: tabs.Placement(tooltipGet[string](m, "tabPlacement")), TabPosition: tooltipOpt[string](m, "tabPosition"), ActiveKey: tooltipOpt[string](m, "activeKey"), DefaultActiveKey: tooltipOpt[string](m, "defaultActiveKey"), Centered: tooltipGet[bool](m, "centered"), HideAdd: tooltipGet[bool](m, "hideAdd"), AddIcon: tabsAuditNode(m["addIcon"]), RemoveIcon: tabsAuditNode(m["removeIcon"]), MoreIcon: tabsAuditNode(m["moreIcon"]), PopupClass: tooltipOpt[string](m, "popupClassName"), TabBarGutter: tooltipOpt[float64](m, "tabBarGutter"), TabBarStyle: cardAuditStyle(m, "tabBarStyle"), DestroyOnHidden: tooltipOpt[bool](m, "destroyOnHidden"), DestroyInactiveTabPane: tooltipOpt[bool](m, "destroyInactiveTabPane"), ClassNames: slots.ClassNames, Styles: slots.Styles}
	if v, ok := m["animated"]; ok {
		var a any
		json.Unmarshal(v, &a)
		switch x := a.(type) {
		case bool:
			p.Animated = x
		case map[string]any:
			var a map[string]json.RawMessage
			json.Unmarshal(v, &a)
			p.Animated = tabs.Animated{InkBar: tooltipOpt[bool](a, "inkBar"), TabPane: tooltipOpt[bool](a, "tabPane")}
		}
	}
	if v, ok := m["indicatorSize"]; ok {
		var n float64
		json.Unmarshal(v, &n)
		p.IndicatorSize = n
	}
	if v, ok := m["indicator"]; ok {
		var a map[string]json.RawMessage
		json.Unmarshal(v, &a)
		p.Indicator = &tabs.Indicator{Align: tooltipGet[string](a, "align")}
		if size, ok := a["size"]; ok {
			var n any
			json.Unmarshal(size, &n)
			if x, ok := n.(map[string]any); ok {
				p.Indicator.Size = tabs.IndicatorScale{Factor: x["factor"].(float64), Offset: x["offset"].(float64)}
			} else {
				p.Indicator.Size = n
			}
		}
	}
	if len(m["tabBarExtraContent"]) > 0 {
		var a map[string]json.RawMessage
		json.Unmarshal(m["tabBarExtraContent"], &a)
		if a["left"] != nil || a["right"] != nil {
			p.Extra = tabs.Extra{Left: tabsAuditNode(a["left"]), Right: tabsAuditNode(a["right"])}
		} else {
			p.ExtraContent = tabsAuditNode(m["tabBarExtraContent"])
		}
	}
	if v, ok := m["more"]; ok {
		var a map[string]json.RawMessage
		json.Unmarshal(v, &a)
		p.More = &tabs.More{Icon: tabsAuditNode(a["icon"]), Visible: tooltipOpt[bool](a, "visible"), Trigger: tooltipGet[[]string](a, "trigger"), Class: tooltipGet[string](a, "overlayClassName"), Placement: tooltipGet[string](a, "placement")}
	}
	if len(m["renderTabBar"]) > 0 {
		p.RenderTabBar = func(info tabs.TabBarInfo) templ.Component {
			return element.HTML("div")(templ.Attributes{"class": "native-bar-wrap", "data-antgo-reset": "false"}, info.Default)
		}
	}
	for _, it := range items {
		label := tabsAuditNode(it["label"])
		p.Items = append(p.Items, tabs.Item{Key: tooltipGet[string](it, "key"), Label: label, MenuLabel: tabsAuditNode(it["label"]), Icon: tabsAuditNode(it["icon"]), Body: tabsAuditNode(it["children"]), CloseIcon: tabsAuditNode(it["closeIcon"]), Disabled: tooltipGet[bool](it, "disabled"), ForceRender: tooltipGet[bool](it, "forceRender"), Closable: tooltipOpt[bool](it, "closable"), DestroyOnHidden: tooltipOpt[bool](it, "destroyOnHidden"), DestroyInactiveTabPane: tooltipOpt[bool](it, "destroyInactiveTabPane"), Class: tooltipGet[string](it, "className"), Style: cardAuditStyle(it, "style")})
	}
	if tabsHasCallback(m) {
		p.ResolveSemantic = func(info semantic.Info) semantic.Slots { return tabsSemantic(info, "root") }
	}
	return p
}

func tabsAuditProvider(m map[string]json.RawMessage) config.Props {
	p := config.Props{PrefixCls: tooltipGet[string](m, "prefixCls"), IconPrefixCls: tooltipGet[string](m, "iconPrefixCls"), ComponentSize: config.Size(tooltipGet[string](m, "componentSize")), Direction: config.Direction(tooltipGet[string](m, "direction"))}
	if m["tabs"] != nil {
		var v map[string]json.RawMessage
		json.Unmarshal(m["tabs"], &v)
		s := tabsAuditSlots(v)
		p.Tabs = &config.TabsConfig{Config: semantic.Config{Class: tooltipGet[string](v, "className"), Style: cardAuditStyle(v, "style"), ClassNames: s.ClassNames, Styles: s.Styles}}
		for _, pair := range []struct {
			name   string
			target *content.Node
		}{{"addIcon", &p.Tabs.AddIcon}, {"removeIcon", &p.Tabs.RemoveIcon}, {"moreIcon", &p.Tabs.MoreIcon}} {
			if raw, ok := v[pair.name]; ok {
				*pair.target = tabsProviderNode(raw, pair.name)
			}
		}
		if raw, ok := v["more"]; ok {
			var more map[string]json.RawMessage
			json.Unmarshal(raw, &more)
			p.Tabs.More = &config.TabsMoreConfig{Icon: tabsProviderNode(more["icon"], "more")}
		}
		if raw, ok := v["indicator"]; ok {
			var indicator map[string]json.RawMessage
			json.Unmarshal(raw, &indicator)
			p.Tabs.Indicator = &config.TabsIndicator{Size: tooltipOpt[float64](indicator, "size"), Align: tooltipGet[string](indicator, "align")}
		}
		if tabsHasCallback(v) {
			reg, e := SwitchSemanticRegistry()
			if e != nil {
				panic(e)
			}
			p.Tabs.Resolve, e = reg.Ref("go:tabs-audit@1")
			if e != nil {
				panic(e)
			}
		}
	}
	return p
}

func TabsAuditComponent(raw []byte) (templ.Component, error) {
	var in struct {
		Props, Provider, LocalProvider map[string]json.RawMessage
		Items                          []map[string]json.RawMessage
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
	p := tabsAuditProps(in.Props, in.Items)
	var node templ.Component = tabs.New(p)
	if in.LocalProvider != nil {
		node = config.Provider(tabsAuditProvider(in.LocalProvider), node)
	}
	cfg := tabsAuditProvider(in.Provider)
	cfg.Theme = progressAuditTheme(in.ThemeConfig, in.Theme)
	cfg.Theme.CSSVar = &theme.CSSVar{Key: "native-tabs-scope"}
	if in.Direction != "" {
		cfg.Direction = config.Direction(in.Direction)
	}
	width := in.Host.Width
	if width == 0 {
		width = 600
	}
	style := semantic.Style{"width": fmt.Sprint(width) + "px", "font-family": "Courier", "font-size": "27px", "line-height": "2", "color": "rgb(1,2,3)", "margin": "8px"}
	for k, v := range spinStyle(in.Host.Style) {
		style[k] = v
	}
	node = tooltipAuditStyled("tabs-host-style", style, element.HTML("div"), templ.Attributes{"id": "native-tabs-host", "data-antgo-reset": "false"}, node)
	return config.Provider(cfg, node), nil
}
func TabsNativeAudit(id string) templ.Component {
	var cases []struct {
		ID    string
		Input json.RawMessage
	}
	if e := json.Unmarshal(tabsAuditJSON, &cases); e != nil {
		panic(e)
	}
	for _, c := range cases {
		if c.ID == id {
			node, e := TabsAuditComponent(c.Input)
			if e != nil {
				panic(e)
			}
			return node
		}
	}
	return antgo.Text("Unknown Tabs audit case")
}

func tabsHasCallback(m map[string]json.RawMessage) bool {
	for _, key := range []string{"classNames", "styles"} {
		var v map[string]json.RawMessage
		json.Unmarshal(m[key], &v)
		if v["$callback"] != nil {
			return true
		}
	}
	return false
}
func tabsSemantic(info semantic.Info, layer string) semantic.Slots {
	p := info.Props.(tabs.Props)
	small := p.Size == config.Small
	vertical := p.Placement == "left" || p.Placement == "right"
	size, direction, bg, padding, weight := "other", "horizontal", "rgb(65,43,21)", "17px", "400"
	if small {
		size = "small"
		bg = "rgb(12,34,56)"
		padding = "9px"
	}
	if vertical {
		direction = "vertical"
		weight = "700"
	}
	return semantic.Slots{ClassNames: semantic.ClassNames{"root": layer + "-" + size + "-" + direction, "item": layer + "-item", "content": layer + "-content", "popup.root": layer + "-popup"}, Styles: semantic.Styles{"root": {"background-color": bg}, "item": {"font-weight": weight}, "content": {"padding": padding}, "popup.root": {"border": "3px solid rgb(25,35,45)"}}}
}
func tabsAuditDefinition() semantic.Definition {
	return semantic.Definition{Name: "go:tabs-audit@1", Component: "Tabs", Resolve: func(info semantic.Info) semantic.Slots { return tabsSemantic(info, "provider") }}
}
func tabsProviderNode(raw json.RawMessage, slot string) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	n := tabsAuditNode(raw)
	if n.Kind() != "view" {
		return n
	}
	registry, e := DocContentRegistry()
	if e != nil {
		panic(e)
	}
	ref, e := registry.Ref("go:tabs-provider-" + strings.ToLower(slot) + "@1")
	if e != nil {
		panic(e)
	}
	return content.Use(ref)
}
func tabsProviderDefinition(slot, text string) content.Definition {
	return content.Definition{Name: "go:tabs-provider-" + strings.ToLower(slot) + "@1", Content: element.HTML("span")(templ.Attributes{"data-antgo-reset": "false"}, antgo.Text(text))}
}

func tabsAuditNode(raw json.RawMessage) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	var value any
	if e := json.Unmarshal(raw, &value); e != nil {
		panic(e)
	}
	var normalize func(any) any
	normalize = func(v any) any {
		switch n := v.(type) {
		case []any:
			for i := range n {
				n[i] = normalize(n[i])
			}
		case map[string]any:
			if n["node"] == "button" {
				if _, ok := n["id"]; !ok {
					n["id"] = "native-tabs-button"
				}
			}
			if n["node"] == "input" {
				if _, ok := n["id"]; !ok {
					n["id"] = "native-tabs-input"
				}
				if _, ok := n["label"]; !ok {
					n["label"] = "Tabs draft"
				}
			}
			for k, v := range n {
				n[k] = normalize(v)
			}
		}
		return v
	}
	data, e := json.Marshal(normalize(value))
	if e != nil {
		panic(e)
	}
	return cardAuditNode(data)
}
