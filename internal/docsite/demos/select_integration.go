package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/wave"
	"io"
)

// SelectIntegrationDefinition is registered in the docsite's existing registry.
// Callback props intentionally distinguish a raw omitted prop from a Provider default.
func SelectIntegrationDefinition() semantic.Definition {
	return semantic.Definition{Name: "go:select-integration@1", Component: "Select", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(selectbox.Props[*string])
		search := "unset"
		if show, ok := p.ShowSearch.(option.Value[bool]); ok && show.IsSet() {
			search = fmt.Sprint(show.Or(false))
		}
		clear := "unset"
		if p.AllowClear != nil {
			clear = fmt.Sprint(p.AllowClear)
		}
		size := string(p.Size)
		if size == "" {
			size = "unset"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": fmt.Sprintf("select86-provider-%s-%s-%t-%s raw-search-%s raw-clear-%s", p.Variant, p.Status, p.Disabled.Or(false), size, search, clear), "suffix": "select86-provider-suffix"}, Styles: semantic.Styles{"root": {"font-weight": "500", "letter-spacing": "0.3px"}, "suffix": {"opacity": "0.8"}}}
	}}
}

func select86Options() []selectbox.Option {
	return []selectbox.Option{{Value: "a", Label: content.Text("Alpha")}, {Value: "b", Label: content.Text("Beta")}, {Value: "d", Label: content.Text("Disabled"), Disabled: true}}
}
func select86Single(id string) selectbox.Props[*string] {
	a := "a"
	return selectbox.Props[*string]{ID: id, Options: select86Options(), DefaultValue: option.Some(&a), Style: semantic.Style{"width": "320px", "max-width": "100%"}}
}
func select86Action(id, label string, actions ...event.Action) templ.Component {
	return button.New(button.Props{ID: "select86-" + id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
}
func select86Controls(children ...templ.Component) templ.Component {
	return space.New(space.Props{Wrap: true, Size: 8, Style: semantic.Style{"margin-top": "12px"}}, children...)
}
func select86Defaults() *config.SelectConfig {
	return &config.SelectConfig{ShowSearch: option.Some(true), AllowClear: true, ClearIcon: content.Text("CLR"), LoadingIcon: content.Text("LOAD"), MenuItemSelectedIcon: content.Text("YES"), RemoveIcon: content.Text("REMOVE"), SuffixIcon: content.Text("DOWN"), SearchIcon: content.Text("FIND")}
}
func select86Provider(profile string, audit bool) templ.Component {
	p := select86Single("select86-" + profile)
	if profile == "global-virtual" || profile == "global-width" || profile == "local-virtual" {
		for i := 0; i < 64; i++ {
			p.Options = append(p.Options, selectbox.Option{Value: fmt.Sprintf("extra-%d", i), Label: content.Text(fmt.Sprintf("Extra %d", i))})
		}
	}
	defaults := select86Defaults()
	if !audit {
		// Ordinary examples use glyphs that fit the native icon slots. The
		// full text markers remain in audit inputs to verify slot identity.
		defaults.SuffixIcon, defaults.ClearIcon = providerIcon("down"), providerIcon("close")
		defaults.LoadingIcon, defaults.SearchIcon = providerIcon("loading"), providerIcon("search")
		defaults.MenuItemSelectedIcon, defaults.RemoveIcon = providerIcon("check"), providerIcon("close")
	}
	settings := config.Props{ID: "select86-provider-scope", Select: defaults}
	var child templ.Component
	switch profile {
	case "provider-multiple":
		child = selectbox.New(selectbox.Props[[]string]{ID: p.ID, Mode: selectbox.Multiple, Options: p.Options, DefaultValue: option.Some([]string{"a", "b"}), Style: p.Style})
	case "provider-inherit":
		child = config.Provider(config.Props{ID: "select86-inner"}, selectbox.New(p))
	case "provider-empty":
		child = config.Provider(config.Props{ID: "select86-inner", Select: &config.SelectConfig{}}, selectbox.New(p))
	case "provider-local":
		p.ShowSearch = option.Some(true)
		p.SuffixIcon = content.Text("LOCAL")
		p.ClearIcon = content.Text("LCLR")
		p.RemoveIcon = content.Text("LREMOVE")
		p.MenuItemSelectedIcon = content.Text("LYES")
	case "provider-false":
		p.ShowSearch = option.Some(false)
		p.AllowClear = false
	case "provider-null":
		p.SuffixIcon = content.Null()
		p.ClearIcon = content.Null()
		p.LoadingIcon = content.Null()
		p.SearchIcon = content.Null()
		p.MenuItemSelectedIcon = content.Null()
		p.RemoveIcon = content.Null()
	case "provider-loading":
		p.Loading = true
	case "provider-suffix-null":
		p.SuffixIcon = content.Null()
		p.ShowArrow = option.Some(true)
	case "provider-clear-object":
		p.AllowClear = selectbox.ClearOptions{}
	case "provider-clear-label":
		p.AllowClear = selectbox.ClearOptions{ClearIcon: content.Text("OBJECT"), Label: option.Some("清空集成选项")}
	case "global-virtual":
		settings.Virtual = option.Some(false)
	case "global-width":
		settings.PopupMatchSelectWidth = false
	case "local-virtual":
		settings.Virtual = option.Some(false)
		settings.PopupMatchSelectWidth = false
		p.Virtual = option.Some(true)
		p.PopupMatchSelectWidth = true
	}
	if child == nil {
		child = selectbox.New(p)
	}
	return config.Provider(settings, child)
}

type select86Values struct {
	City     *string  `json:"city"`
	Cities   []string `json:"cities"`
	Override *string  `json:"override"`
}

func select86Form(audit bool) templ.Component {
	a := "a"
	ref := form.NewRef("select86-form-owner", option.Some(select86Values{City: &a, Cities: []string{"a"}, Override: &a}))
	single := select86Single("select86-form")
	single.DefaultValue = option.Value[*string]{}
	single.AllowClear = true
	multiple := selectbox.Props[[]string]{ID: "select86-form-multiple", Mode: selectbox.Multiple, Options: select86Options(), AllowClear: true, Style: semantic.Style{"width": "320px", "max-width": "100%"}}
	override := select86Single("select86-form-override")
	override.DefaultValue = option.Value[*string]{}
	override.Variant = config.Outlined
	override.Status = "warning"
	override.SuffixIcon = content.Null()
	override.ShowArrow = option.Some(false)
	controls := []templ.Component{
		select86Action("form-set", "外部设值", ref.SetFieldsValue(select86Values{City: func() *string { b := "b"; return &b }(), Cities: []string{"a", "b"}, Override: &a})),
		select86Action("form-error", "错误", ref.SetFields(form.FieldData{Name: form.Path("city"), Errors: []string{"服务器错误"}, Touched: option.Some(true)}, form.FieldData{Name: form.Path("override"), Errors: []string{"服务器错误"}, Touched: option.Some(true)})),
	}
	if audit {
		controls = append(controls,
			select86Action("form-warning", "警告", ref.SetFields(form.FieldData{Name: form.Path("city"), Errors: []string{}, Warnings: []string{"服务器警告"}, Touched: option.Some(true)})),
			select86Action("form-validating", "校验中", ref.SetFields(form.FieldData{Name: form.Path("city"), Errors: []string{}, Warnings: []string{}, Validating: option.Some(true)})),
			select86Action("form-success", "成功", ref.SetFields(form.FieldData{Name: form.Path("city"), Errors: []string{}, Warnings: []string{}, Validating: option.Some(false), Touched: option.Some(true)})),
			select86Action("form-variant", "Form 下划线", ref.SetVariant(config.Underlined)), select86Action("form-inherit", "Form 恢复继承", ref.SetVariant("")),
		)
	}
	controls = append(controls, select86Action("form-reset", "重置", ref.Reset()))
	return config.Provider(config.Props{ID: "select86-form-scope", Variant: config.Underlined, Select: &config.SelectConfig{Variant: config.Filled}}, form.New(form.Props[select86Values]{Ref: ref, Layout: "vertical", Variant: config.Borderless},
		form.Item(form.ItemProps{Name: form.Path("city"), Label: "城市", HasFeedback: option.Some(true), Rules: []form.Rule{form.Required("请选择城市")}}, selectbox.New(single)),
		form.Item(form.ItemProps{Name: form.Path("cities"), Label: "多个城市", HasFeedback: option.Some(true)}, selectbox.New(multiple)),
		form.Item(form.ItemProps{Name: form.Path("override"), Label: "局部外观与状态", HasFeedback: option.Some(true)}, selectbox.New(override)),
		select86Controls(controls...),
	))
}
func select86Semantics() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		registry, err := SwitchSemanticRegistry()
		if err != nil {
			return err
		}
		resolver, err := registry.Ref("go:select-integration@1")
		if err != nil {
			return err
		}
		disabled := state.New("select86-semantic-disabled", false)
		ref := form.NewRef[select86Values]("select86-semantic-form", option.Value[select86Values]{})
		p := select86Single("select86-semantics")
		p.DisabledWhen = state.Truth(disabled)
		p.Style["font-weight"] = "700"
		p.ClassNames = semantic.ClassNames{"root": "select86-local-root"}
		p.Styles = semantic.Styles{"root": {"font-weight": "650", "padding-left": ""}, "suffix": {"opacity": "0.9"}}
		p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			props := info.Props.(selectbox.Props[*string])
			offset := "2px"
			if props.Variant == config.Underlined {
				offset = "4px"
			}
			if props.Disabled.Or(false) {
				offset = "8px"
			}
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": fmt.Sprintf("select86-local-%s-%s-%t", props.Variant, props.Status, props.Disabled.Or(false)), "popup.root": fmt.Sprintf("select86-popup-%s-%t", props.Variant, props.Disabled.Or(false))}, Styles: semantic.Styles{"root": {"outline-offset": "2px"}, "popup.root": {"outline-offset": offset}}}
		}
		defaults := select86Defaults()
		defaults.Variant = config.Filled
		defaults.Config = semantic.Config{Resolve: resolver, Class: "select86-provider-class", Style: semantic.Style{"font-weight": "600", "padding": "4px 12px"}, ClassNames: semantic.ClassNames{"root": "select86-provider-root"}, Styles: semantic.Styles{"root": {"font-weight": "400", "letter-spacing": "0.2px"}}}
		return config.Provider(config.Props{ID: "select86-semantics-scope", Select: defaults}, form.New(form.Props[select86Values]{Ref: ref}, form.Item(form.ItemProps{ID: "select86-semantics-item", HasFeedback: option.Some(true)}, selectbox.New(p))), select86Controls(select86Action("semantics-disable", "禁用切换", state.Toggle(disabled)), select86Action("semantics-variant", "Form 下划线", ref.SetVariant(config.Underlined)), select86Action("semantics-inherit", "恢复继承", ref.SetVariant("")))).Render(ctx, w)
	})
}
func select86Compact() templ.Component {
	item := func(id string, size config.Size) templ.Component {
		p := select86Single("select86-compact-" + id)
		p.Size = size
		p.Style = semantic.Style{"width": "100px"}
		return selectbox.New(p)
	}
	return config.Provider(config.Props{ComponentSize: config.Small, Direction: config.RTL}, element.New("div", element.Props{ID: "select86-compact-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px"}}, space.Compact(space.CompactProps{ID: "select86-compact", Size: config.Large}, space.Child(item("first", "")), space.Child(item("middle", config.Small)), space.Child(item("last", ""))), space.Compact(space.CompactProps{ID: "select86-compact-inner-group", Size: config.Large}, space.Child(item("outer", "")), space.Child(space.Compact(space.CompactProps{}, space.Child(item("nested", ""))))), space.Compact(space.CompactProps{Size: config.Large}, space.Child(space.NoCompactStyle(item("no-style", ""))))))
}
func select86RefTarget() templ.Component {
	ref := selectbox.NewRef("select86-ref")
	choices := make([]selectbox.Option, 10000)
	for i := range choices {
		choices[i] = selectbox.Option{Value: fmt.Sprintf("option-%d", i), Label: content.Text(fmt.Sprintf("选项 %d", i))}
	}
	return selectbox.New(selectbox.Props[*string]{Ref: ref, Options: choices, ShowSearch: option.Some(true), Style: semantic.Style{"width": "320px", "max-width": "100%"}})
}

// SelectIntegrationRefEndpoint refreshes the existing public Region identity.
func SelectIntegrationRefEndpoint() (*event.Endpoint[button.Click], error) {
	return event.NewEndpoint[button.Click]("/actions/select-integration-ref", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("select86-ref-region", select86RefTarget())}}, nil
	}, event.WithRegions("select86-ref-region"))
}
func select86Ref(audit bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		endpoint, err := SelectIntegrationRefEndpoint()
		if err != nil {
			return err
		}
		ref := selectbox.NewRef("select86-ref")
		held := state.New("select86-ref-driver", false)
		scroll := func(id, label string, actions ...event.Action) templ.Component {
			return button.New(button.Props{ID: "select86-" + id, OnClick: event.Do[button.Click](actions...), Events: event.DOMEvents{{Type: event.MouseDown, PreventDefault: true, StopPropagation: true, Binding: event.Do[event.DOMEvent](state.Set(held, false))}}}, antgo.Text(label))
		}
		prevent := button.Props{ID: "select86-ref-prevent", OnClick: event.Do[button.Click](ref.Focus(selectbox.FocusOptions{PreventScroll: true}))}
		if audit {
			prevent.Style = semantic.Style{"position": "fixed", "bottom": "16px", "right": "16px", "z-index": "10"}
		}
		var tail templ.Component
		if audit {
			tail = element.New("div", element.Props{Style: semantic.Style{"height": "1200px"}}, antgo.Text("Ref preventScroll 的真实滚动距离"))
		}
		var controls templ.Component
		if audit {
			controls = select86Controls(select86Action("ref-focus", "聚焦", ref.Focus()), select86Action("ref-visible-false", "聚焦且不显示焦点", ref.Focus(selectbox.FocusOptions{FocusVisible: option.Some(false)})), select86Action("ref-visible-true", "聚焦并显示焦点", ref.Focus(selectbox.FocusOptions{FocusVisible: option.Some(true)})), button.New(prevent, antgo.Text("聚焦且不滚动")), select86Action("ref-blur", "移焦", ref.Blur()), scroll("ref-index", "滚至第 5000 项", ref.ScrollTo(5000)), scroll("ref-key", "按 key 滚动", ref.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any]("option-9990"), Align: selectbox.ScrollBottom, Offset: option.Some(7.0)})), scroll("ref-top", "像素滚动", ref.ScrollTo(selectbox.ScrollConfig{Top: option.Some(64.0)})), scroll("ref-bottom", "滚至末项", ref.ScrollTo(selectbox.ScrollConfig{Index: option.Some(9999.0), Align: selectbox.ScrollBottom})), scroll("ref-closed", "关闭时滚动", ref.ScrollTo(100)), scroll("ref-rollback", "滚动并聚焦", ref.ScrollTo(selectbox.ScrollConfig{Top: option.Some(64.0)}), ref.ScrollTo(5000), ref.Focus()), button.New(button.Props{ID: "select86-ref-refresh", OnClick: endpoint.Binding()}, antgo.Text("刷新同一 Region")))
			// The native observer uses a plain driver button. Disable only the
			// independent driver Wave so whole-head rollback equality is meaningful.
			controls = config.Provider(config.Props{Wave: &wave.Config{Disabled: true}}, controls)
		} else {
			// Parameter boundaries and fault-injection drivers stay in the audit.
			controls = select86Controls(select86Action("ref-focus", "聚焦", ref.Focus()), select86Action("ref-blur", "移焦", ref.Blur()), scroll("ref-index", "滚至第 5000 项", ref.ScrollTo(5000)), button.New(button.Props{ID: "select86-ref-refresh", OnClick: endpoint.Binding()}, antgo.Text("刷新同一 Region")))
		}

		return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%"}}, controls, antgo.Region("select86-ref-region", select86RefTarget()), tail).Render(ctx, w)
	})
}

// SelectIntegration exposes one audit input at a time and four ordinary examples.
// It uses public Go components/actions; no browser-only driver or second value store.
func SelectIntegration(profile string, audit bool) []Scenario {
	scenario := func(name, title, description string, body templ.Component) Scenario {
		return Scenario{ID: "select-integration-" + name, Title: title, Description: description, Content: body}
	}
	if !audit {
		return []Scenario{scenario("provider", "Provider 默认图标与搜索", "组件参数覆盖 Provider；打开搜索和加载状态分别使用对应图标。", select86Provider("provider-default", false)), scenario("form", "Form 值、状态与外观", "字段值由 Form 管理，演示设值、校验反馈、重置及局部外观优先级。", select86Form(false)), scenario("compact", "Compact 尺寸与 RTL", "局部尺寸优先于 Compact，内层 Compact 使用自己的配置来源。", select86Compact()), scenario("ref", "Ref 聚焦与虚拟滚动", "Go 动作委托真实输入与虚拟列表，数字 scrollTo 表示选项索引。", select86Ref(false))}
	}
	var body templ.Component
	switch profile {
	case "form":
		body = select86Form(true)
	case "compact":
		body = select86Compact()
	case "ref":
		body = select86Ref(true)
	case "semantics":
		body = select86Semantics()
	default:
		body = select86Provider(profile, true)
	}
	return []Scenario{scenario(profile, profile, "固定原生对照输入", body)}
}
