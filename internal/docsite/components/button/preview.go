package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/state"
)

// 预先准备有限的外观选项，切换时保留单选框焦点。
func preview(name, current string,
	labels []string, render func(string) templ.Component) templ.Component {
	id := "button-" + name + "-preview"
	options := make([]radio.GroupOption[string], len(labels))
	for i, label := range labels {
		options[i] = radio.GroupOption[string]{Value: label, Label: antgo.Text(label)}
	}
	selected := state.New(id, &current)
	var previews []templ.Component
	for _, label := range labels {
		previews = append(previews, antgo.ShowWhen(state.Is(selected, &label), render(label)))
	}
	return antgo.Group(
		radio.Group(radio.GroupProps[string]{ID: "button-" + name + "-control",
			OptionType: radio.ButtonOption, Bind: state.Bind(selected),
			Options: options}),
		divider.New(divider.Props{Plain: true, TitlePlacement: divider.Start}, antgo.Text("Preview")),
		antgo.Group(previews...),
	)
}
