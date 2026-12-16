package input

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// Ref identifies the actual native input or textarea, across bare and affix presentations.
type Ref struct{ id string }

func NewRef(id string) Ref    { return Ref{id: id} }
func (r Ref) ID() string      { return r.id }
func (r Ref) InputID() string { return r.id }

type Cursor string

const (
	CursorStart Cursor = "start"
	CursorEnd   Cursor = "end"
	CursorAll   Cursor = "all"
)

type SelectionDirection string

const (
	SelectionForward  SelectionDirection = "forward"
	SelectionBackward SelectionDirection = "backward"
	SelectionNone     SelectionDirection = "none"
)

type FocusOptions struct {
	Cursor        Cursor
	PreventScroll bool
}

func (r Ref) Focus(options ...FocusOptions) event.Action {
	a := refAction{ref: r, control: protocol.InputControl{Action: "focus"}}
	if len(options) > 1 {
		a.err = fmt.Errorf("input: Focus accepts at most one options object")
	}
	if len(options) == 1 {
		o := options[0]
		if o.Cursor != "" && o.Cursor != CursorStart && o.Cursor != CursorEnd && o.Cursor != CursorAll {
			a.err = fmt.Errorf("input: invalid focus cursor")
		}
		a.control.Focus = &protocol.InputFocusOptions{PreventScroll: o.PreventScroll, Cursor: string(o.Cursor)}
	}
	return a
}
func (r Ref) Blur() event.Action {
	return refAction{ref: r, control: protocol.InputControl{Action: "blur"}}
}
func (r Ref) Select() event.Action {
	return refAction{ref: r, control: protocol.InputControl{Action: "select"}}
}
func (r Ref) SetSelectionRange(start, end int, direction ...SelectionDirection) event.Action {
	a := refAction{ref: r, control: protocol.InputControl{Action: "selection", Selection: &protocol.InputSelection{Start: start, End: end}}}
	if len(direction) > 1 {
		a.err = fmt.Errorf("input: SetSelectionRange accepts at most one direction")
	}
	if len(direction) == 1 {
		d := direction[0]
		if d != SelectionForward && d != SelectionBackward && d != SelectionNone {
			a.err = fmt.Errorf("input: invalid selection direction")
		}
		s := string(d)
		a.control.Selection.Direction = &s
	}
	if int64(start) < -9007199254740991 || int64(start) > 9007199254740991 || int64(end) < -9007199254740991 || int64(end) > 9007199254740991 {
		a.err = fmt.Errorf("input: selection offsets must be safe integers")
	}
	return a
}

type refAction struct {
	ref     Ref
	control protocol.InputControl
	err     error
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	if a.ref.id == "" {
		return nil, fmt.Errorf("input: zero Ref")
	}
	if _, err := protocol.Marshal("InputControl", a.control); err != nil {
		return nil, err
	}
	return event.NewCommand("input.control", a.ref.id, a.control).JSON(ctx)
}
