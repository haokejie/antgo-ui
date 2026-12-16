package datepicker

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
)

type Ref struct{ id string }

func NewRef(id string) Ref    { return Ref{id: id} }
func (r Ref) ID() string      { return r.id }
func (r Ref) InputID() string { return r.id }
func (r Ref) RootID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-root"
}

type FocusOptions struct {
	PreventScroll bool `json:"preventScroll"`
}

func (r Ref) Focus(options ...FocusOptions) event.Action {
	data := map[string]any{"action": "focus"}
	if len(options) > 1 {
		return invalidAction{fmt.Errorf("datepicker: Focus accepts at most one options object")}
	}
	if len(options) == 1 {
		data["preventScroll"] = options[0].PreventScroll
	}
	return event.NewCommand("datepicker.control", r.RootID(), data)
}
func (r Ref) Blur() event.Action {
	return event.NewCommand("datepicker.control", r.RootID(), map[string]any{"action": "blur"})
}

type invalidAction struct{ err error }

func (a invalidAction) JSON(_ context.Context) (json.RawMessage, error) { return nil, a.err }
