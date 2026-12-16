package transfer

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"

	"github.com/a-h/templ"
)

// List renders one Transfer section with the same search, checked keys,
// pagination, callbacks and Ref commands as the two-column control.
// Without TargetKeys or BindTargetKeys, the requested side owns all records.
func List[K any](side Side, p Props[K]) templ.Component {
	if side != Source && side != Target {
		return templ.ComponentFunc(func(context.Context, io.Writer) error {
			return fmt.Errorf("transfer: List side must be Source or Target")
		})
	}
	p.single = side
	return New(p)
}

// Search uses the same Input prefix and clear button as a Transfer list.
// Input.OnChange receives the proposed value and OnClear reports the button.
func Search(p input.Props) templ.Component {
	p.Prefix = icons.Builtin("search", nil)
	p.AllowClear = true
	return input.New(p)
}

type OperationProps struct {
	ID, Class                                 string
	Style                                     semantic.Style
	Actions                                   []content.Node
	Direction                                 config.Direction
	OneWay, Disabled, LeftActive, RightActive bool
	MoveToLeft, MoveToRight                   event.Binding[button.Click]
}

func (p OperationProps) controls(owner string) []ActionInfo {
	directions := []Direction{Right, Left}
	if p.OneWay {
		directions = directions[:1]
	}
	out := make([]ActionInfo, len(directions))
	for i, direction := range directions {
		active := p.RightActive
		if direction == Left {
			active = p.LeftActive
		}
		icon := direction
		if p.Direction == config.RTL {
			icon = Left
			if direction == Left {
				icon = Right
			}
		}
		label := content.Node{}
		if i < len(p.Actions) {
			label = p.Actions[i]
		}
		out[i] = ActionInfo{Direction: direction, Disabled: p.Disabled || !active, Icon: icons.Builtin(string(icon), nil), Content: label, owner: owner}
	}
	return out
}

func (i ActionInfo) defaultButton(id string, onClick event.Binding[button.Click]) content.Node {
	if id != "" {
		id += "-action-" + string(i.Direction)
	}
	p := button.Props{ID: id, Type: button.Primary, Size: button.Small, Icon: i.Icon, HasContent: option.Some(i.Content.Renderable()), OnClick: onClick}
	var children []templ.Component
	if i.Content.Renderable() {
		children = append(children, contents.Render(i.Content, nil))
	}
	if i.owner != "" {
		return i.Render(p, children...)
	}
	p.Disabled = option.Some(i.Disabled)
	return content.View(button.New(p, children...))
}

// Operation renders the right action first. OneWay omits the left action,
// preserving all subsequent content as extra controls.
func Operation(p OperationProps) templ.Component {
	if p.Direction != "" && p.Direction != config.LTR && p.Direction != config.RTL {
		return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("transfer: invalid Operation direction") })
	}
	controls := p.controls("")
	nodes := make([]templ.Component, 0, max(len(p.Actions), len(controls)))
	for _, action := range controls {
		move := p.MoveToRight
		if action.Direction == Left {
			move = p.MoveToLeft
		}
		nodes = append(nodes, contents.Render(action.defaultButton(p.ID, move), nil))
	}
	for i := len(controls); i < len(p.Actions); i++ {
		nodes = append(nodes, contents.Render(p.Actions[i], nil))
	}
	return element.New("div", element.Props{ID: p.ID, Class: p.Class, Style: p.Style}, nodes...)
}
