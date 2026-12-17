package demos

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"io"
)

const tagCloseRootName = "go:tag-close-root@1"

func tagRegisteredClose(attrs templ.Attributes, _ templ.Component) templ.Component {
	attrs["data-registered-close"] = "true"
	return element.HTML("span")(attrs, antgo.Text("移除"))
}
func tagRow(nodes ...templ.Component) templ.Component { return tagRowTemplate(nodes) }
func tagOptions() []tag.GroupOption[string] {
	return []tag.GroupOption[string]{{Value: "alpha", Label: antgo.Text("Alpha")}, {Value: "beta", Label: antgo.Text("Beta")}, {Value: "gamma", Label: antgo.Text("Gamma")}}
}
func TagRegion(mode string) templ.Component {
	if mode == "empty" {
		return antgo.Text("区域已清空")
	}
	if mode == "late" {
		return antgo.Group(tag.New(tag.Props{ID: "tag-region-kept", Closable: option.Some(true)}, antgo.Text("区域标签")), templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("tag: late demo render failure") }))
	}
	p := tag.Props{ID: "tag-region-kept", Key: key.String("kept"), Closable: option.Some(true), Styles: semantic.Styles{"close": {"font-size": "12px"}}}
	if mode == "bad" {
		p.Style = semantic.Style{"padding": "1px;display:none"}
	}
	return tagRow(tag.New(p, antgo.Text("可关闭区域标签")), tag.MultipleGroup(tag.MultipleGroupProps[string]{ID: "tag-region-group", Key: key.String("group"), Options: tagOptions(), DefaultValue: option.Some([]string{"alpha"})}), input.New(input.Props{ID: "tag-region-input", Key: key.String("input"), DefaultValue: option.Some("区域草稿"), Attrs: templ.Attributes{"aria-label": "标签区域草稿"}}))
}

type TagFormValues struct {
	Choice  *string  `json:"choice"`
	Tags    []string `json:"tags"`
	Checked bool     `json:"checked"`
}

func Tags(check event.Binding[bool], single event.Binding[*string], multiple event.Binding[[]string], region event.Binding[input.Change]) []Scenario {
	checked := state.New("tag-bound-checked", false)
	singleValue := state.New[*string]("tag-bound-single", nil)
	alpha := "alpha"
	colors := []templ.Component{}
	for _, color := range []string{"blue", "purple", "cyan", "green", "magenta", "pink", "red", "orange", "yellow", "volcano", "geekblue", "lime", "gold"} {
		colors = append(colors, tag.New(tag.Props{Color: option.Some(color)}, antgo.Text(color)))
	}
	status := []templ.Component{}
	for _, color := range []string{"success", "processing", "error", "warning", "default"} {
		status = append(status, tag.New(tag.Props{Color: option.Some(color), Variant: tag.Outlined}, antgo.Text(color)))
	}
	variants := []templ.Component{}
	for _, variant := range []tag.Variant{tag.Filled, tag.Outlined, tag.Solid} {
		variants = append(variants, tag.New(tag.Props{Variant: variant}, antgo.Text(string(variant))), tag.New(tag.Props{Variant: variant, Color: option.Some("#c53b62")}, antgo.Text("自定义色")))
	}
	mixedNumber, _ := auditScalar([]byte("1"))
	mixedString, _ := auditScalar([]byte(`"1"`))
	contents, err := DocContentRegistry()
	if err != nil {
		panic(err)
	}
	closeRef, err := contents.Ref(tagCloseRootName)
	if err != nil {
		panic(err)
	}
	provider := config.Provider(config.Props{ID: "tag-root-provider", Tag: &config.TagConfig{Closable: option.Some(true), CloseRenderer: closeRef, CloseAttrs: map[string]string{"aria-label": "移除注册内容"}, Config: semantic.Config{Class: "tag-provider", Styles: semantic.Styles{"close": {"font-size": "12px"}}}}}, tag.New(tag.Props{ID: "tag-root-close"}, antgo.Text("注册的原生关闭根")))
	cancelModel := state.New("tag-prevent-close", true)
	ref := form.NewRef("tag-form", option.Some(TagFormValues{Tags: []string{}}))
	return []Scenario{
		{ID: "tag-basic-demo", Title: "标签与变体", Description: "filled 为默认变体；outlined 与 solid，以及自定义颜色使用相同的组件 token。", Content: tagRow(variants...)},
		{ID: "tag-colors-demo", Title: "完整预设颜色", Description: "固定基准包含 13 种预设色，pink 与 magenta 均有独立名称。", Content: tagRow(colors...)},
		{ID: "tag-status-demo", Title: "状态颜色", Description: "success / processing / error / warning 与 default；状态色随全局主题同步。", Content: tagRow(status...)},
		{ID: "tag-close-demo", Title: "关闭与同步取消", Description: "关闭保留原 DOM 并添加 hidden 状态。CancelClose / CancelCloseWhen 在浏览器同步决定；Go OnClose 接收快照。", Content: tagRow(tag.New(tag.Props{ID: "tag-close", Closable: option.Some(true)}, antgo.Text("可以关闭")), tag.New(tag.Props{ID: "tag-cancel", Closable: option.Some(true), CancelClose: true}, antgo.Text("同步取消关闭")), tag.New(tag.Props{ID: "tag-cancel-when", Closable: option.Some(true), CancelCloseWhen: state.Truth(cancelModel)}, antgo.Text("按模型保护")), button.New(button.Props{ID: "tag-cancel-toggle", OnClick: event.Do[button.Click](state.Toggle(cancelModel))}, antgo.Text("切换关闭保护")))},
		{ID: "tag-link-demo", Title: "链接、图标与禁用", Description: "Href 决定 a 根；禁用链接移除 href，关闭链接先阻止导航。Icon renderer 将语义属性直接转发到 SVG。", Content: tagRow(tag.New(tag.Props{ID: "tag-link", Href: "#tag-basic-demo", Target: "_self", Closable: option.Some(true)}, antgo.Text("链接标签")), tag.New(tag.Props{ID: "tag-disabled", Disabled: option.Some(true), Href: "#tag-basic-demo", Closable: option.Some(true)}, antgo.Text("禁用链接")), tag.New(tag.Props{ID: "tag-icon", Icon: tagAuditSVG, Content: content.Number(0), Styles: semantic.Styles{"icon": {"color": "#1677ff"}}}), tag.New(tag.Props{ID: "tag-wave", Closable: option.Some(true), OnClick: event.Do[event.DOMEvent](message.Success("标签点击"))}, antgo.Text("点击波纹")))},
		{ID: "tag-checkable-demo", Title: "绝对受控的 CheckableTag", Description: "静态 Checked 仅提出新值；Bind 在原模型写入后改变显示。Space 提出变化，Enter 不切换；只读的 Go 回调结果显示在下方。", Content: tagRow(tag.Checkable(tag.CheckableProps{ID: "tag-check-controlled", Checked: option.Some(false), OnChange: check}, antgo.Text("静态未选")), tag.Checkable(tag.CheckableProps{ID: "tag-check-bound", Bind: state.Bind(checked)}, antgo.Text("模型控制")), input.New(input.Props{ID: "tag-events-reply", Bind: state.Bind(state.New("tag-events-reply", "等待变化")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "标签 Go 事件结果"}}))},
		{ID: "tag-single-demo", Title: "单选与 null", Description: "单选泛型值为 *T；再次选择当前项提出 nil。显式受控值保持，绑定值由模型更新。", Wide: true, Content: tagRow(tag.Group(tag.GroupProps[string]{ID: "tag-single-controlled", Options: tagOptions(), Value: option.Some(&alpha), OnChange: single}), tag.Group(tag.GroupProps[string]{ID: "tag-single-bound", Options: tagOptions(), Bind: state.Bind(singleValue)}))},
		{ID: "tag-multiple-demo", Title: "多选顺序与未注册值", Description: "保留 unknown 与重复初值；新值按点击顺序追加，取消时严格过滤该值，独立于 options 排序。", Wide: true, Content: tag.MultipleGroup(tag.MultipleGroupProps[string]{ID: "tag-multiple", Options: tagOptions(), DefaultValue: option.Some([]string{"unknown", "gamma", "alpha", "alpha"}), OnChange: multiple})},
		{ID: "tag-mixed-demo", Title: "数字与字符串身份", Description: "value.Value 保留异构数值身份。数字 1 和字符串 1 是两个独立值。", Wide: true, Content: tag.MultipleGroup(tag.MultipleGroupProps[value.Value]{ID: "tag-mixed", Options: []tag.GroupOption[value.Value]{{Value: mixedNumber, Label: antgo.Text("数字 1")}, {Value: mixedString, Label: antgo.Text("字符串 1")}}})},
		{ID: "tag-provider-demo", Title: "透明 Provider 与真实根", Description: "Tag 配置整体替换。注册 Root capability 允许跨 Region 恢复原生关闭节点；Checkable 只读取 Tag 的普通 Class / Style。", Content: provider},
		{ID: "tag-form-demo", Title: "Form 字段与重置", Description: "单选 *string、多选 []string 与 Checkable bool 由同一 Form store 管理；标签不再维护第二份字段值。", Wide: true, Content: form.New(form.Props[TagFormValues]{ID: "tag-form", Ref: ref, Layout: "vertical"}, form.Item(form.ItemProps{Name: form.Path("choice"), Label: "单选", Rules: []form.Rule{form.Required("请选择一个标签")}}, tag.Group(tag.GroupProps[string]{ID: "tag-form-single", Options: tagOptions()})), form.Item(form.ItemProps{Name: form.Path("tags"), Label: "多选"}, tag.MultipleGroup(tag.MultipleGroupProps[string]{ID: "tag-form-multi", Options: tagOptions()})), form.Item(form.ItemProps{Name: form.Path("checked"), Label: "确认"}, tag.Checkable(tag.CheckableProps{ID: "tag-form-check"}, antgo.Text("已确认"))), button.New(button.Props{ID: "tag-form-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置字段")), button.New(button.Props{ID: "tag-form-submit", HTMLType: "submit"}, antgo.Text("校验")))},
		{ID: "tag-region-demo", Title: "Region 身份与回滚", Description: "same 保留关闭/选择/草稿；reset 丢弃局部状态；bad / late 不改变原区域。empty 卸载后再同名挂载不保留已销毁状态。", Wide: true, Content: tagRow(input.New(input.Props{ID: "tag-region-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "Tag 区域模式"}}), antgo.Region("tag-region-target", TagRegion("same")))},
		{ID: "tag-theme-demo", Title: "动态主题", Description: "真实按钮切换 default / dark / compact，保留节点与选择状态。compact 依固定基准使用 10px 字号 / 18px 行高。", Wide: true, Content: config.Provider(config.Props{ID: "tag-theme-scope", Theme: &theme.Config{}}, themePanel("tag-theme-panel", "Tag · 主题", themeButton("tag-theme-default", "默认", config.SetTheme("tag-theme-scope", theme.Config{})), themeButton("tag-theme-dark", "暗色", config.SetTheme("tag-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("tag-theme-compact", "紧凑", config.SetTheme("tag-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), tag.New(tag.Props{ID: "tag-themed", Color: option.Some("blue"), Closable: option.Some(true)}, antgo.Text("主题标签")), tag.MultipleGroup(tag.MultipleGroupProps[string]{ID: "tag-theme-group", Options: tagOptions(), DefaultValue: option.Some([]string{"alpha"})})))},
	}
}
