package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
)

func CheckboxGroups(change event.Binding[checkbox.GroupChange[string]], numeric event.Binding[checkbox.GroupChange[int]], update event.Binding[input.Change], choice event.Binding[checkbox.ChoiceChange[string]]) []Scenario {
	shared := state.New("group-shared", []int{2})
	numericOne, textOne, booleanTrue := demoScalar("number", "1"), demoScalar("string", `"1"`), demoScalar("boolean", "true")
	mixed := state.New("checkbox-mixed", []value.Value{numericOne, booleanTrue})
	return []Scenario{
		checkboxControls(),
		{ID: "checkbox-groups", Title: "数组值与选项", Description: "字符串、数值与布尔组；选项顺序决定事件值的顺序。显式禁用覆盖、静态受控、模型同步和自定义子项复用同一组逻辑。", Wide: true, Content: config.Provider(config.Props{ID: "groups-theme"}, themePanel("groups-panel", "Checkbox.Group",
			themeButton("groups-default", "默认", config.SetTheme("groups-theme", theme.Config{})), themeButton("groups-dark", "暗色", config.SetTheme("groups-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("groups-compact", "紧凑", config.SetTheme("groups-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
			checkbox.Group(checkbox.GroupProps[string]{ID: "group-options", Name: "languages", DefaultValue: option.Some([]string{"ghost"}), OnChange: change, Options: []checkbox.GroupOption[string]{{Value: "go", Label: antgo.Text("Go"), OnChange: choice}, {Value: "ts", Label: antgo.Text("TypeScript")}, {Value: "disabled", Label: antgo.Text("禁用选项"), Disabled: option.Some(true)}}}),
			checkbox.Group(checkbox.GroupProps[int]{ID: "group-number", Bind: state.Bind(shared), OnChange: numeric, Options: []checkbox.GroupOption[int]{{Value: 1}, {Value: 2}, {Value: 3}}}),
			checkbox.Group(checkbox.GroupProps[int]{ID: "group-mirror", Bind: state.Bind(shared), Options: []checkbox.GroupOption[int]{{Value: 3}, {Value: 2}, {Value: 1}}}),
			checkbox.Group(checkbox.GroupProps[int]{ID: "group-static", Value: option.Some([]int{2}), OnChange: numeric, Options: []checkbox.GroupOption[int]{{Value: 1}, {Value: 2}}}),
			checkbox.Group(checkbox.GroupProps[bool]{ID: "group-bool", DefaultValue: option.Some([]bool{false}), Options: []checkbox.GroupOption[bool]{{Value: false, Label: antgo.Text("False")}, {Value: true, Label: antgo.Text("True")}}}),
			checkbox.Group(checkbox.GroupProps[value.Value]{ID: "group-mixed", Bind: state.Bind(mixed), Options: []checkbox.GroupOption[value.Value]{
				{ID: "mixed-number", Value: numericOne, Label: antgo.Text("数字 1")},
				{ID: "mixed-string", Value: textOne, Label: antgo.Text("字符串 1")},
				{ID: "mixed-bool", Value: booleanTrue, Label: antgo.Text("布尔值 true")},
			}}),
			groupChildren(change),
			checkbox.Group(checkbox.GroupProps[string]{ID: "group-disabled", Disabled: option.Some(true), Options: []checkbox.GroupOption[string]{{Value: "disabled", Label: antgo.Text("继承禁用")}, {Value: "enabled", Label: antgo.Text("显式启用"), Disabled: option.Some(false)}}}),
			input.New(input.Props{ID: "group-reply", ReadOnly: true, Bind: state.Bind(state.New("group-reply", "")), Attrs: templ.Attributes{"aria-label": "组事件"}}),
			input.New(input.Props{ID: "group-choice-reply", ReadOnly: true, Bind: state.Bind(state.New("group-choice-reply", "")), Attrs: templ.Attributes{"aria-label": "单项事件"}}),
		))},
		{ID: "checkbox-group-region", Title: "选项注册与区域恢复", Description: "注册值随子树卸载与挂载更新。稳定组恢复非受控值，新受控值优先；事件不输出当前未注册的值。", Wide: true, Content: antgo.Group(
			input.New(input.Props{ID: "group-update", OnChange: update, Attrs: templ.Attributes{"aria-label": "更新组选项"}}),
			antgo.Region("group-editor", CheckboxGroupRegion("initial")),
		)},
	}
}

func CheckboxGroupRegion(mode string) templ.Component {
	if mode == "single" {
		return checkbox.New(checkbox.Props{ID: "group-kind", Key: key.String("group-kind"), DefaultChecked: option.Some(false)}, antgo.Text("单项"))
	}
	if mode == "kind" {
		return checkbox.Group(checkbox.GroupProps[string]{ID: "group-kind-root", Key: key.String("group-kind"), Options: []checkbox.GroupOption[string]{{Value: "a"}, {Value: "b"}}, DefaultValue: option.Some([]string{"b"})})
	}
	props := checkbox.GroupProps[string]{ID: "group-region", DefaultValue: option.Some([]string{"b", "ghost"})}
	if mode == "controlled" {
		props.DefaultValue = option.Value[[]string]{}
		props.Value = option.Some([]string{"a"})
	}
	children := []templ.Component{checkbox.Choice(checkbox.GroupOption[string]{Value: "a", Label: antgo.Text("区域 A")})}
	if mode != "remove" {
		children = append(children, checkbox.Choice(checkbox.GroupOption[string]{Value: "b", Label: antgo.Text("区域 B")}))
	}
	return checkbox.Group(props, children...)
}
