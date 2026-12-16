package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

// Only independent inputs are embedded in the runnable audit adapter.
//
//go:embed variant-audit.json
var variantAuditJSON []byte

//go:embed input-variant-audit.json
var inputVariantAuditJSON []byte

type variantValues struct {
	Draft string `json:"draft"`
}

func variantObserved(info semantic.Info) semantic.Slots {
	return semantic.Slots{ClassNames: semantic.ClassNames{"root": "go-variant-" + string(info.Props.(card.Props).Variant)}}
}
func variantInteractiveSemantic(info semantic.Info) semantic.Slots {
	slots := variantObserved(info)
	v := info.Props.(card.Props).Variant
	if v == card.Outlined {
		slots.ClassNames["body"] = "ant-card-body"
	} else {
		slots.ClassNames["body"] = "variant-body-" + string(v)
	}
	return slots
}
func variantPreview(id string) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12, Style: semantic.Style{"width": "100%", "min-width": "0"}}, card.New(card.Props{ID: id + "-card", Title: content.Text("Variant Card"), ResolveSemantic: variantInteractiveSemantic}, antgo.Text("Card body")), input.New(input.Props{ID: id + "-input", DefaultValue: option.Some("可以继续输入，切换外观保留草稿与选区"), AllowClear: true, Prefix: antgo.Text("P")}))
}
func Variants(update event.Binding[input.Change]) []Scenario {
	ref := form.NewRef[variantValues]("variant-form", option.Value[variantValues]{})
	buttons := []templ.Component{}
	formButtons := []templ.Component{}
	for _, v := range []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined} {
		buttons = append(buttons, button.New(button.Props{ID: "variant-global-" + string(v), OnClick: event.Do[button.Click](config.SetVariant("variant-scope", v))}, antgo.Text(string(v))))
		formButtons = append(formButtons, button.New(button.Props{ID: "variant-form-" + string(v), OnClick: event.Do[button.Click](ref.SetVariant(v))}, antgo.Text(string(v))))
	}
	for _, item := range []struct {
		ID, Label string
		Algorithm theme.Algorithm
	}{{"default", "默认主题", theme.DefaultAlgorithm}, {"dark", "暗色主题", theme.DarkAlgorithm}, {"compact", "紧凑主题", theme.CompactAlgorithm}} {
		buttons = append(buttons, button.New(button.Props{ID: "variant-theme-" + item.ID, OnClick: event.Do[button.Click](config.SetTheme("variant-scope", theme.Config{Algorithm: []theme.Algorithm{item.Algorithm}}))}, antgo.Text(item.Label)))
	}
	formButtons = append(formButtons, button.New(button.Props{ID: "variant-form-clear", OnClick: event.Do[button.Click](ref.SetVariant(""))}, antgo.Text("恢复继承")))
	body := config.Provider(config.Props{ID: "variant-scope", Variant: config.Outlined}, flex.New(flex.Props{Wrap: true, Gap: 8}, buttons...), variantPreview("variant-global"), form.New(form.Props[variantValues]{Ref: ref, Variant: config.Filled}, flex.New(flex.Props{Wrap: true, Gap: 8, Style: semantic.Style{"margin-top": "24px", "margin-bottom": "12px"}}, formButtons...), variantPreview("variant-form-preview"), antgo.Region("variant-region", variantPreview("variant-region-preview")), input.New(input.Props{ID: "variant-region-refresh", DefaultValue: option.Some("替换区域"), OnChange: update})))
	uniqueRef := form.NewRef[variantValues]("variant-unique-form", option.Value[variantValues]{})
	unique := config.Provider(config.Props{ID: "variant-unique-scope", Variant: config.Borderless}, tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "variant-unique-provider"}, form.New(form.Props[variantValues]{Ref: uniqueRef, Variant: config.Filled},
		button.New(button.Props{ID: "variant-unique-change", OnClick: event.Do[button.Click](uniqueRef.SetVariant(config.Underlined))}, antgo.Text("将触发器 Form 改为 underlined")),
		antgo.Region("variant-unique-region", VariantUniqueBody()), input.New(input.Props{ID: "variant-unique-refresh", OnChange: update, DefaultValue: option.Some("替换共享浮层区域")}))))
	return []Scenario{{ID: "variant-inheritance", Title: "全局外观与 Form 原始覆盖", Description: "全局四种 variant 通过本地动作更新，Form 的覆盖优先于组件默认值。恢复继承清除本 Form 的覆盖；输入节点、草稿、焦点与选区保持。Card 的有限语义 resolver 随当前 variant 选择已生成样式。", Content: body, Wide: true}, {ID: "variant-unique", Title: "共享浮层使用 Provider 的 Form 来源", Description: "Provider 位于 Form 外，标题中的 Card/Input 继承 borderless；触发器所属 Form 的 filled/underlined 不会进入共享标题。区域替换保持这个来源。", Content: unique, Wide: true}, {ID: "variant-priority", Title: "显式参数与组件默认值", Description: "优先级：显式 Variant → Bordered=false → Form 原始 Variant → 组件默认 Variant → 全局 Variant → outlined。Bordered=true 继续继承；全局和 Form 的 filled/underlined 在 Card 上仍保留边框。", Content: config.Provider(config.Props{Variant: config.Underlined, Input: &config.InputConfig{Variant: config.Filled}, Card: &config.CardConfig{Variant: card.Borderless}}, input.New(input.Props{ID: "variant-default-input", AllowClear: true, DefaultValue: option.Some("组件默认 filled")}), input.New(input.Props{ID: "variant-explicit-input", Variant: config.Outlined, AllowClear: true, DefaultValue: option.Some("显式 outlined")}), card.New(card.Props{Title: content.Text("组件默认 borderless")}, antgo.Text("Card body")))}}
}
func VariantUniqueBody() templ.Component {
	title := config.Provider(config.Props{Theme: &theme.Config{Token: theme.Token{"fontSize": 13}}}, variantPreview("variant-unique-title"))
	return tooltip.New(tooltip.Props{ID: "variant-unique-trigger", Title: content.View(title), Trigger: []string{"click"}, Color: option.Some("var(--ant-color-bg-container)"), Styles: semantic.Styles{"container": {"color": "var(--ant-color-text)"}}}, button.New(button.Props{ID: "variant-unique-button"}, antgo.Text("打开共享浮层")))
}
func VariantRegionBody() templ.Component { return variantPreview("variant-region-preview") }

func variantRawString(m map[string]json.RawMessage, k string) string {
	if len(m[k]) == 0 || string(m[k]) == "null" || m[k][0] == '{' {
		return ""
	}
	return tooltipGet[string](m, k)
}
func variantAuditConfig(m map[string]json.RawMessage) config.Props {
	p := config.Props{Variant: config.Variant(variantRawString(m, "variant")), PrefixCls: variantRawString(m, "prefixCls"), Direction: config.Direction(variantRawString(m, "direction")), ComponentSize: config.Size(variantRawString(m, "componentSize")), ComponentDisabled: tooltipOpt[bool](m, "componentDisabled")}
	for _, name := range []string{"card", "input"} {
		raw := m[name]
		if len(raw) == 0 || string(raw) == "null" {
			continue
		}
		var c map[string]json.RawMessage
		if err := json.Unmarshal(raw, &c); err != nil {
			panic(err)
		}
		if len(c["$undefined"]) > 0 {
			continue
		}
		if name == "card" {
			p.Card = &config.CardConfig{Variant: card.Variant(variantRawString(c, "variant"))}
			slots := variantAuditSlots(c)
			p.Card.ClassNames = slots.ClassNames
			p.Card.Styles = slots.Styles
		} else {
			p.Input = &config.InputConfig{Variant: config.Variant(variantRawString(c, "variant"))}
		}
	}
	return p
}
func variantAuditSlots(m map[string]json.RawMessage) semantic.Slots {
	result := semantic.Slots{ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}
	classes := tooltipGet[map[string]json.RawMessage](m, "classNames")
	if len(classes["$callback"]) == 0 {
		for k, v := range classes {
			result.ClassNames[k] = tooltipString(v)
		}
	}
	styles := tooltipGet[map[string]json.RawMessage](m, "styles")
	if len(styles["$callback"]) == 0 {
		for k, v := range styles {
			var x map[string]any
			if err := json.Unmarshal(v, &x); err != nil {
				panic(err)
			}
			result.Styles[k] = spinStyle(x)
		}
	}
	return result
}
func variantAuditComponent(raw json.RawMessage) (templ.Component, error) {
	var in struct {
		Card, Input map[string]json.RawMessage
		Layers      []struct {
			Kind  string
			Props map[string]json.RawMessage
		}
		Theme       string
		ThemeConfig json.RawMessage
		Width       int
		NoStyle     bool
		Affix       *bool
	}
	if err := json.Unmarshal(raw, &in); err != nil {
		return nil, err
	}
	c := in.Card
	i := in.Input
	slots := variantAuditSlots(c)
	cp := card.Props{ID: "native-card", Title: content.Text("Variant Card"), Variant: card.Variant(variantRawString(c, "variant")), Bordered: tooltipOpt[bool](c, "bordered"), Size: card.Size(variantRawString(c, "size")), PrefixCls: variantRawString(c, "prefixCls"), Class: variantRawString(c, "className"), ClassNames: slots.ClassNames, Styles: slots.Styles, Style: cardAuditStyle(c, "style"), ResolveSemantic: variantObserved}
	ip := input.Props{ID: "native-input", DefaultValue: option.Some("native draft"), Variant: config.Variant(variantRawString(i, "variant")), Bordered: tooltipOpt[bool](i, "bordered"), Disabled: tooltipOpt[bool](i, "disabled"), Size: variantRawString(i, "size"), Status: variantRawString(i, "status"), PrefixCls: variantRawString(i, "prefixCls"), Prefix: element.HTML("span")(templ.Attributes{"data-native-prefix": "true", "data-antgo-reset": "false"}, antgo.Text("P")), AllowClear: true}
	if in.Affix != nil && !*in.Affix {
		ip.Prefix, ip.AllowClear = nil, nil
	}
	ip.Style = cardAuditStyle(i, "style")
	if static := tooltipGet[map[string]map[string]any](i, "styles"); static != nil {
		ip.Styles = spinStyles(static)
	}
	node := antgo.Group(card.New(cp, antgo.Text("Card body")), tooltipAuditStyled("variant-input-holder", semantic.Style{"margin-top": "16px"}, element.HTML("div"), templ.Attributes{"data-native-input-holder": "true", "data-antgo-reset": "false"}, input.New(ip)))
	if in.NoStyle {
		node = form.Item(form.ItemProps{NoStyle: true}, node)
	}
	forms := 0
	for j := len(in.Layers) - 1; j >= 0; j-- {
		l := in.Layers[j]
		switch l.Kind {
		case "provider":
			p := variantAuditConfig(l.Props)
			p.ID = fmt.Sprintf("variant-layer-%d", j)
			node = config.Provider(p, node)
		case "form":
			forms++
			if forms > 1 {
				return nil, fmt.Errorf("variant audit: nested Form is reference only")
			}
			node = form.New(form.Props[variantValues]{ID: fmt.Sprintf("variant-audit-form-%d", j), Variant: config.Variant(variantRawString(l.Props, "variant")), Size: config.Size(variantRawString(l.Props, "size")), Disabled: tooltipOpt[bool](l.Props, "disabled")}, node)
		default:
			return nil, fmt.Errorf("variant audit: unsupported layer %q", l.Kind)
		}
	}
	th := progressAuditTheme(in.ThemeConfig, in.Theme)
	// The pinned React factory uses a named CSS variable scope with hashing disabled.
	th.Hashed = option.Some(false)
	th.CSSVar = &theme.CSSVar{Key: "native-variants"}
	width := in.Width
	if width == 0 {
		width = 600
	}
	node = tooltipAuditStyled("variant-audit-host-style", semantic.Style{"width": fmt.Sprint(width) + "px", "font-family": "Courier", "font-size": "27px", "line-height": "2", "color": "rgb(1,2,3)", "margin": "8px"}, element.HTML("div"), templ.Attributes{"id": "variant-audit-host", "data-antgo-reset": "false"}, node)
	return config.Provider(config.Props{ID: "variant-audit-scope", Theme: th}, node), nil
}
func VariantNativeAudit(id, profile string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		var raw json.RawMessage
		if profile != "" {
			var d struct {
				Profiles []struct {
					ID           string
					FactoryInput json.RawMessage
				}
			}
			if err := json.Unmarshal(inputVariantAuditJSON, &d); err != nil {
				return err
			}
			for _, r := range d.Profiles {
				if r.ID == profile {
					raw = r.FactoryInput
					break
				}
			}
		} else {
			var d struct {
				Cases []struct {
					ID    string
					Input json.RawMessage
				}
			}
			if err := json.Unmarshal(variantAuditJSON, &d); err != nil {
				return err
			}
			for _, r := range d.Cases {
				if r.ID == id {
					raw = r.Input
					break
				}
			}
		}
		if len(raw) == 0 {
			return fmt.Errorf("variant audit: unknown input")
		}
		node, err := variantAuditComponent(raw)
		if err != nil {
			return err
		}
		return node.Render(ctx, w)
	})
}
