package demos

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"io"
)

func radioContextValue(s string) value.Value {
	switch s {
	case "undefined":
		return value.Value{}
	case "null":
		var v value.Value
		if err := json.Unmarshal([]byte(`{"kind":"null"}`), &v); err != nil {
			panic(err)
		}
		return v
	default:
		return demoScalar("string", fmt.Sprintf("%q", s))
	}
}
func RadioSelection(id, selection, defaultValue string, group event.Binding[radio.GroupChange[value.Value]], member event.Binding[radio.ChoiceChange[value.Value]]) templ.Component {
	p := radio.GroupProps[value.Value]{ID: id, Name: option.Some("parent-name"), OnChange: group}
	if id != "group" {
		p.Name = option.Some(id + "-name")
	}
	if selection != "omitted" {
		v := radioContextValue(selection)
		p.Value = option.Some(&v)
	}
	if defaultValue != "omitted" {
		v := radioContextValue(defaultValue)
		p.DefaultValue = option.Some(&v)
	}
	for i, s := range []string{"undefined", "null", "a", "b"} {
		inputID := fmt.Sprintf("%s-%d", id, i)
		if id == "group" {
			inputID = fmt.Sprintf("input-%d", i)
		}
		p.Options = append(p.Options, radio.GroupOption[value.Value]{ID: inputID, Value: radioContextValue(s), Label: antgo.Text(s), OnChange: member})
	}
	return radio.Group(p)
}
func RadioSelectionAudit(id string, group event.Binding[radio.GroupChange[value.Value]], member event.Binding[radio.ChoiceChange[value.Value]]) templ.Component {
	selection, defaultValue := "omitted", "omitted"
	switch id {
	case "selection-omitted-default-omitted":
	case "selection-omitted-default-a":
		defaultValue = "a"
	case "selection-undefined-default-omitted":
		selection = "undefined"
	case "selection-undefined-default-a":
		selection = "undefined"
		defaultValue = "a"
	case "selection-null-default-omitted":
		selection = "null"
	case "selection-null-default-a":
		selection = "null"
		defaultValue = "a"
	case "selection-a-default-omitted":
		selection = "a"
	case "selection-a-default-a":
		selection = "a"
		defaultValue = "a"
	default:
		return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("radio: unknown selection audit") })
	}
	return config.Provider(config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "native-radio-context"}}, Radio: &semantic.Config{Class: "provider-radio", Styles: semantic.Styles{"label": {"font-weight": "600"}}}}, RadioSelection("group", selection, defaultValue, group, member), input.New(input.Props{ID: "radio-context-reply", ReadOnly: true, Bind: state.Bind(state.New("radio-context-reply", "等待"))}))
}

type RadioContextForm struct {
	Choice *string `json:"choice,omitempty"`
}

func RadioContextMembers(base, mode string, member event.Binding[radio.ChoiceChange[string]]) templ.Component {
	if base == "radio-context-free" {
		return radio.New(radio.Props{ID: base, Key: key.String("free"), DefaultChecked: option.Some(true)}, antgo.Text("独立项（不属于Group）"))
	}
	values := []string{"a", "c"}
	switch mode {
	case "only-a":
		values = []string{"a"}
	case "only-c":
		values = []string{"c"}
	case "duplicate":
		values = []string{"b"}
	case "reverse":
		values = []string{"c", "a"}
	case "empty":
		values = nil
	}
	if mode == "wrong-type" {
		return radio.Choice(radio.GroupOption[int]{ID: base + "-wrong", Value: 1, Label: antgo.Text("错误类型")})
	}
	nodes := []templ.Component{}
	for _, v := range values {
		nodes = append(nodes, radio.Choice(radio.GroupOption[string]{ID: base + "-" + v, Value: v, Label: antgo.Text("成员 " + v), OnChange: member}))
	}
	if mode == "bad" {
		nodes = append(nodes, radio.New(radio.Props{ID: base + "-bad", Attrs: templ.Attributes{"onclick": "bad"}}))
	}
	if mode == "late" {
		nodes = append(nodes, templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("radio context late render failure") }))
	}
	nodes = append(nodes, input.New(input.Props{ID: base + "-draft", Key: key.String("draft"), DefaultValue: option.Some("成员草稿"), Attrs: templ.Attributes{"aria-label": base + "草稿"}}))
	content := antgo.Group(nodes...)
	if mode == "provider" {
		return config.Provider(config.Props{Radio: &semantic.Config{}}, content)
	}
	return content
}
func RadioContexts(region event.Binding[input.Change], group event.Binding[radio.GroupChange[value.Value]], memberValue event.Binding[radio.ChoiceChange[value.Value]], groupString event.Binding[radio.GroupChange[string]], member event.Binding[radio.ChoiceChange[string]]) []Scenario {
	emptyRef := form.NewRef("radio-empty-form", option.Value[RadioContextForm]{})
	ref := form.NewRef("radio-context-form", option.Some(RadioContextForm{Choice: radioPtr("a")}))
	parent := radio.Group(radio.GroupProps[string]{ID: "radio-context-group", Name: option.Some("radio-context-name"), Size: config.Small, OptionType: radio.ButtonOption, DefaultValue: option.Some(radioPtr("a")), OnChange: groupString}, radio.Choice(radio.GroupOption[string]{ID: "radio-context-live-b", Value: "b", Label: antgo.Text("持久 B"), OnChange: member}), antgo.Region("radio-context-target", RadioContextMembers("radio-context", "same", member)))
	formGroup := radio.Group(radio.GroupProps[string]{ID: "radio-context-form-group", Name: option.Some("radio-context-form-name"), Size: config.Small, OptionType: radio.ButtonOption, OnChange: groupString}, radio.Choice(radio.GroupOption[string]{ID: "radio-context-form-live-b", Value: "b", Label: antgo.Text("持久 B"), OnChange: member}), antgo.Region("radio-context-form-target", RadioContextMembers("radio-context-form", "same", member)))
	return []Scenario{
		{ID: "radio-form-default-demo", Title: "表单字段与初始选项", Description: "字段未赋值时，单选组显示默认选项。选择其他选项后，表单保存当前值。", Wide: true, Content: form.New(form.Props[RadioContextForm]{ID: "radio-empty-form", Ref: emptyRef},
			form.Item(form.ItemProps{Name: form.Path("choice"), Label: "选项"}, radio.Group(radio.GroupProps[string]{ID: "radio-empty-group", DefaultValue: option.Some(radioPtr("a")), Options: radioOptions("radio-empty")})),
			button.New(button.Props{ID: "radio-empty-reset", OnClick: event.Do[button.Click](emptyRef.Reset())}, antgo.Text("重置选项")))},
		{ID: "radio-presence-demo", Title: "undefined 与 null 的控权", Description: "显式 undefined 与省略都使用默认 a；null 保持受控。选项自身的 undefined/null 保留逻辑类型。", Wide: true, Content: radioRow(RadioSelection("radio-presence-default", "omitted", "a", group, memberValue), RadioSelection("radio-presence-undefined", "undefined", "a", group, memberValue), RadioSelection("radio-presence-null", "null", "a", group, memberValue), input.New(input.Props{ID: "radio-context-reply", ReadOnly: true, Bind: state.Bind(state.New("radio-context-reply", "等待"))}))},
		{ID: "radio-context-demo", Title: "只替换成员，保留 Group", Description: "输入 only-c / empty / same / provider / reset 更新内部成员；Group 与持久 B 保持同一节点，选择仍归原 owner。bad / late / wrong-type 保留旧区域。", Wide: true, Content: radioRow(input.New(input.Props{ID: "radio-context-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "Radio成员更新模式"}}), config.Provider(config.Props{Radio: &semantic.Config{Class: "radio-context-provider", Styles: semantic.Styles{"label": {"font-weight": "600"}}}}, parent, form.New(form.Props[RadioContextForm]{ID: "radio-context-form", Ref: ref}, form.Item(form.ItemProps{Name: form.Path("choice"), Label: "Form中的成员"}, formGroup), button.New(button.Props{ID: "radio-context-form-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置Form")))), antgo.Region("radio-context-free-target", RadioContextMembers("radio-context-free", "same", member)))},
	}
}
