package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"strconv"
	"unicode/utf16"

	"github.com/a-h/templ"
)

func InputEvents(dom event.Binding[event.DOMEvent], enter event.Binding[input.PressEnter], refresh event.Binding[button.Click]) Scenario {
	ref := input.NewRef("input-methods")
	row := func(nodes ...templ.Component) templ.Component {
		return flex.New(flex.Props{Wrap: true, Gap: 8}, nodes...)
	}
	return Scenario{ID: "input-events-demo", Title: "键盘事件与实例方法", Description: "Enter 先触发 PressEnter，再触发 KeyDown；长按锁在抬键、失焦或禁用变化后释放。focus 回调先于 cursor 选区设置。原生事件经同一个 DOMEvent 快照传给 Go。", Wide: true, Content: flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12, Style: semantic.Style{"width": "100%"}},
		antgo.Region("input-methods-region", InputMethodsTarget(dom, enter)),
		row(button.New(button.Props{ID: "input-focus-start", OnClick: event.Do[button.Click](ref.Focus(input.FocusOptions{Cursor: input.CursorStart, PreventScroll: true}))}, antgo.Text("聚焦开头")), button.New(button.Props{ID: "input-focus-end", OnClick: event.Do[button.Click](ref.Focus(input.FocusOptions{Cursor: input.CursorEnd}))}, antgo.Text("聚焦末尾")), button.New(button.Props{ID: "input-focus-all", OnClick: event.Do[button.Click](ref.Focus(input.FocusOptions{Cursor: input.CursorAll}))}, antgo.Text("聚焦并全选")), button.New(button.Props{ID: "input-select", OnClick: event.Do[button.Click](ref.Select())}, antgo.Text("原生 select")), button.New(button.Props{ID: "input-selection", OnClick: event.Do[button.Click](ref.SetSelectionRange(1, 3, input.SelectionBackward))}, antgo.Text("反向选区 1–3")), button.New(button.Props{ID: "input-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("移出焦点")), button.New(button.Props{ID: "input-methods-refresh", OnClick: refresh}, antgo.Text("更新同身份输入"))),
		input.New(input.Props{ID: "input-dom-report", ReadOnly: true, Bind: state.Bind(state.New("input-dom-report", "最近一个已提交的 DOM 快照")), Attrs: templ.Attributes{"aria-label": "DOM 事件快照"}}), input.New(input.Props{ID: "input-enter-report", ReadOnly: true, Bind: state.Bind(state.New("input-enter-report", "按 Enter 查看键盘快照")), Attrs: templ.Attributes{"aria-label": "Enter 事件快照"}}),
	)}
}

func InputMethodsTarget(dom event.Binding[event.DOMEvent], enter event.Binding[input.PressEnter]) templ.Component {
	return input.New(input.Props{Ref: input.NewRef("input-methods"), DefaultValue: option.Some("A😀B 输入与选区"), Prefix: content.Text("Ref"), AllowClear: true, OnPressEnter: enter, PressEnterOptions: input.PressEnterOptions{PreventDefault: true}, Events: event.DOMEvents{{Type: event.Focus, Binding: dom}, {Type: event.Blur, Binding: dom}, {Type: event.KeyDown, Binding: dom}, {Type: event.KeyUp, Binding: dom}}, Attrs: templ.Attributes{"aria-label": "事件与方法输入"}})
}

// These are sealed inputs only. No expected event, state or geometry is read here.
//
//go:embed input-events-audit.json
var inputEventsAuditInputs []byte

type inputEventAction struct {
	Op, Method string
	Args       []json.RawMessage
	Start, End int
	Direction  string
	Value      struct{ Input struct{ Disabled bool } }
}
type inputEventProfile struct {
	ID    string
	Input struct {
		Prefix, Suffix, Type           string
		AllowClear, ReadOnly, Disabled bool
		DefaultValue                   *string
	}
	Actions                                      []inputEventAction
	PressEnabled                                 *bool
	PressPrevent, PressStop, KeyDownPrevent, Far bool
}

func InputEventsNativeAudit(id string, dom event.Binding[event.DOMEvent], changed event.Binding[input.Change], cleared event.Binding[input.Clear]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		var data struct{ Profiles []inputEventProfile }
		if err := json.Unmarshal(inputEventsAuditInputs, &data); err != nil {
			return err
		}
		var found *inputEventProfile
		for _, p := range data.Profiles {
			if p.ID == id {
				copy := p
				found = &copy
				break
			}
		}
		if found == nil {
			return fmt.Errorf("input: unknown native events profile")
		}
		p := *found
		ref := input.NewRef("native-input")
		initial := "A😀B"
		if p.Input.DefaultValue != nil {
			initial = *p.Input.DefaultValue
		}
		props := input.Props{Ref: ref, DefaultValue: option.Some(initial), Type: p.Input.Type, ReadOnly: p.Input.ReadOnly, Disabled: option.Some(p.Input.Disabled), AllowClear: p.Input.AllowClear, OnChange: changed, OnClear: cleared}
		if p.Input.Prefix != "" {
			props.Prefix = content.Text(p.Input.Prefix)
		}
		if p.Input.Suffix != "" {
			props.Suffix = content.Text(p.Input.Suffix)
		}
		if p.PressEnabled == nil || *p.PressEnabled {
			props.OnPressEnter = dom
			props.PressEnterOptions = input.PressEnterOptions{PreventDefault: p.PressPrevent, StopPropagation: p.PressStop}
		}
		for _, kind := range []event.DOMType{event.Focus, event.Blur, event.KeyDown, event.KeyUp, "input", "compositionstart", "compositionend"} {
			props.Events = append(props.Events, event.DOMListener{Type: kind, Binding: dom, PreventDefault: kind == event.KeyDown && p.KeyDownPrevent})
		}
		disabled := state.New("input-audit-disabled", p.Input.Disabled)
		var drivers []templ.Component
		signal := state.New("input-audit-signal", "none")
		driver := func(id string, action event.Action) {
			drivers = append(drivers, button.New(button.Props{ID: id, OnClick: event.Do[button.Click](action, state.Set(signal, id))}, antgo.Text(id)))
		}
		driver("input-audit-init", ref.SetSelectionRange(len(utf16.Encode([]rune(initial))), len(utf16.Encode([]rune(initial))), input.SelectionNone))
		for i, a := range p.Actions {
			var action event.Action
			switch a.Op {
			case "ref":
				switch a.Method {
				case "focus":
					if len(a.Args) == 0 {
						action = ref.Focus()
					} else {
						var options struct {
							Cursor        input.Cursor
							PreventScroll bool
						}
						if err := json.Unmarshal(a.Args[0], &options); err != nil {
							return err
						}
						action = ref.Focus(input.FocusOptions{Cursor: options.Cursor, PreventScroll: options.PreventScroll})
					}
				case "blur":
					action = ref.Blur()
				case "select":
					action = ref.Select()
				case "setSelectionRange":
					if len(a.Args) < 2 {
						return fmt.Errorf("input: invalid selection audit action")
					}
					var start, end int
					if err := json.Unmarshal(a.Args[0], &start); err != nil {
						return err
					}
					if err := json.Unmarshal(a.Args[1], &end); err != nil {
						return err
					}
					if len(a.Args) > 2 {
						var direction input.SelectionDirection
						if err := json.Unmarshal(a.Args[2], &direction); err != nil {
							return err
						}
						action = ref.SetSelectionRange(start, end, direction)
					} else {
						action = ref.SetSelectionRange(start, end)
					}
				default:
					return fmt.Errorf("input: unknown Ref audit method")
				}
			case "patch":
				props.Disabled = option.Value[bool]{}
				props.DisabledWhen = state.Truth(disabled)
				action = state.Set(disabled, a.Value.Input.Disabled)
			case "range":
				action = ref.SetSelectionRange(a.Start, a.End, input.SelectionDirection(a.Direction))
			}
			if action != nil {
				driver("input-audit-step-"+strconv.Itoa(i), action)
			}
		}
		parent := flex.New(flex.Props{ID: "native-parent", Component: element.HTML("div"), Style: semantic.Style{"display": "block"}, Events: event.DOMEvents{{Type: event.KeyDown, Binding: dom}, {Type: "focusin", Binding: dom}, {Type: "focusout", Binding: dom}}}, input.New(props))
		return inputEventAuditTemplate(p.Far, parent, antgo.Group(append(drivers, input.New(input.Props{ID: "input-audit-signal", Bind: state.Bind(signal), ReadOnly: true}))...)).Render(ctx, w)
	})
}
