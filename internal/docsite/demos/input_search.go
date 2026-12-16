package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"

	"github.com/a-h/templ"
)

func InputSearches(searched event.Binding[input.SearchEvent], changed event.Binding[input.Change], cleared event.Binding[input.Clear], entered event.Binding[input.PressEnter], refresh event.Binding[button.Click]) Scenario {
	search := func(id string, label any, loading bool) templ.Component {
		return input.Search(input.SearchProps{Props: input.Props{ID: id, Placeholder: "输入关键词后搜索", AllowClear: true, OnChange: changed, OnClear: cleared, OnPressEnter: entered, Attrs: templ.Attributes{"aria-label": id}}, EnterButton: label, Loading: loading, OnSearch: searched})
	}
	variants := []templ.Component{}
	for _, v := range []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined} {
		variants = append(variants, button.New(button.Props{ID: "search-variant-" + string(v), OnClick: event.Do[button.Click](config.SetVariant("search-variant-scope", v))}, antgo.Text(string(v))))
	}
	return Scenario{ID: "input-search-demo", Title: "Search 搜索输入", Description: "按钮与 Enter 搜索当前值；清除先触发 source=clear 的搜索，再通知 Change 和 Clear。IME 期间及 Search loading 时忽略 Enter，loading 时清除仍可用。标准按钮复用 Button / Compact；独立 Provider 与声明式按钮克隆见后续演示。", Wide: true, Content: flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12, Style: semantic.Style{"width": "100%"}},
		inputSearchTempl(), search("search-icon", false, false), search("search-label", content.Text("搜索"), false), search("search-loading", true, true),
		config.Provider(config.Props{ID: "search-variant-scope"}, flex.New(flex.Props{Orientation: flex.Vertical, Gap: 8}, flex.New(flex.Props{Wrap: true, Gap: 8}, variants...), search("search-variant-value", content.Text("Search"), false))),
		antgo.Region("input-search-region", InputSearchTarget(false, searched)),
		button.New(button.Props{ID: "search-refresh", OnClick: refresh}, antgo.Text("HTTP 更新搜索外观")),
		input.New(input.Props{ID: "search-report", Bind: state.Bind(state.New("search-report", "尚未搜索")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "搜索回调结果"}}),
	)}
}

func InputSearchTarget(updated bool, searched event.Binding[input.SearchEvent]) templ.Component {
	p := input.SearchProps{Props: input.Props{Ref: input.NewRef("search-region-value"), DefaultValue: option.Some("HTTP 更新保留草稿"), AllowClear: true, Attrs: templ.Attributes{"aria-label": "区域搜索"}}, OnSearch: searched}
	if updated {
		p.EnterButton, p.Variant = content.Text("Search"), config.Filled
	}
	return input.Search(p)
}

//go:embed input-search-audit.json
var inputSearchAudit []byte

// Only native input descriptions are embedded; expected DOM/events stay in tests.
func InputSearchAudit(id string, searched event.Binding[input.SearchEvent], changed event.Binding[input.Change], cleared event.Binding[input.Clear], entered event.Binding[input.PressEnter], values event.Binding[form.ValuesChange]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if id == "normalized" {
			ref := form.NewRef("search-normalized", option.Some(inputDemoValues{Draft: "before"}))
			body := form.New(form.Props[inputDemoValues]{Ref: ref, OnValuesChange: values}, form.Item(form.ItemProps{Name: form.Path("draft"), NormalizeExpr: expr.If(expr.Call("equal", expr.Value(), expr.Literal("")), expr.Literal("normalized"), expr.Value())}, input.Search(input.SearchProps{Props: input.Props{ID: "native-input", AllowClear: true, OnChange: changed, OnClear: cleared}, OnSearch: searched})))
			return inputSearchAuditTemplate(body).Render(ctx, w)
		}
		var profiles []struct {
			ID      string
			Control string
			Search  struct {
				EnterButton                                        json.RawMessage
				Size, Variant, PrefixCls, InputPrefixCls           string
				Disabled, Loading, ReadOnly, AllowClear, ShowCount bool
				Prefix, Suffix, SearchIcon                         json.RawMessage
			}
			Provider struct {
				ComponentDisabled    bool
				Direction, PrefixCls string
				Input                struct{ Variant string }
			}
			Theme []string
		}
		if err := json.Unmarshal(inputSearchAudit, &profiles); err != nil {
			return err
		}
		for _, profile := range profiles {
			if profile.ID != id {
				continue
			}
			if id == "custom-antd" || id == "custom-native" || id == "custom-native-loading" || id == "provider-search" {
				return fmt.Errorf("Search audit: legacy clone/provider profile uses the clone audit route")
			}
			raw := profile.Search
			p := input.SearchProps{Props: input.Props{ID: "native-input", DefaultValue: option.Some("Search me"), Size: raw.Size, Variant: config.Variant(raw.Variant), PrefixCls: raw.PrefixCls, Disabled: option.Some(raw.Disabled || profile.Provider.ComponentDisabled), ReadOnly: raw.ReadOnly, AllowClear: raw.AllowClear, ShowCount: raw.ShowCount, OnChange: changed, OnClear: cleared, OnPressEnter: entered}, InputPrefixCls: raw.InputPrefixCls, OnSearch: searched, Loading: raw.Loading}
			if profile.Control == "fixed" {
				p.Value, p.DefaultValue = option.Some("fixed"), option.Value[string]{}
			}
			if len(raw.EnterButton) != 0 {
				var value any
				if err := json.Unmarshal(raw.EnterButton, &value); err != nil {
					return err
				}
				switch v := value.(type) {
				case nil:
					p.EnterButton = content.Null()
				case bool:
					p.EnterButton = v
				case string:
					p.EnterButton = content.Text(v)
				case float64:
					p.EnterButton = content.Number(v)
				default:
					return fmt.Errorf("Search audit: unsupported label")
				}
			}
			node := func(raw json.RawMessage) (content.Node, error) {
				if len(raw) == 0 {
					return content.Node{}, nil
				}
				var n struct {
					Element  string
					Children []string
				}
				if err := json.Unmarshal(raw, &n); err != nil {
					return content.Node{}, err
				}
				return content.View(element.HTML(n.Element)(nil, antgo.Text(joinSearchText(n.Children)))), nil
			}
			var err error
			if p.Prefix, err = node(raw.Prefix); err != nil {
				return err
			}
			if p.Suffix, err = node(raw.Suffix); err != nil {
				return err
			}
			if len(raw.SearchIcon) != 0 {
				if p.SearchIcon, err = node(raw.SearchIcon); err != nil {
					return err
				}
			}
			provider := config.Props{PrefixCls: profile.Provider.PrefixCls, Direction: config.Direction(profile.Provider.Direction)}
			if profile.Provider.Input.Variant != "" {
				provider.Input = &config.InputConfig{Variant: config.Variant(profile.Provider.Input.Variant)}
			}
			if len(profile.Theme) != 0 {
				provider.Theme = &theme.Config{}
				for _, name := range profile.Theme {
					switch name {
					case "dark":
						provider.Theme.Algorithm = append(provider.Theme.Algorithm, theme.DarkAlgorithm)
					case "compact":
						provider.Theme.Algorithm = append(provider.Theme.Algorithm, theme.CompactAlgorithm)
					default:
						return fmt.Errorf("Search audit: unknown theme")
					}
				}
			}
			return inputSearchAuditTemplate(config.Provider(provider, input.Search(p))).Render(ctx, w)
		}
		return fmt.Errorf("Search audit: unknown profile")
	})
}

func joinSearchText(values []string) string {
	result := ""
	for _, value := range values {
		result += value
	}
	return result
}
