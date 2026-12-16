// Package selectfamily connects composite controls to the existing Select controller.
package selectfamily

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/popupcontent"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/value"

	"github.com/a-h/templ"
)

type Frame struct {
	AutoComplete bool
	Backfill     bool
	PopupRender  popupcontent.Renderer
	CustomInput  templ.Component
	BaseSelect   *BaseSelectFrame
}

// BaseSelectFrame supplies the parent component's BaseSelect presentation. Select
// remains the input, popup and uncontrolled-open owner.
type BaseSelectFrame struct {
	Prefix         string
	Component      string
	VariantDefault string
	SemanticParts  []string
	Owner          string
	Initial        json.RawMessage
	Popup          templ.Component
	Semantics      []protocol.SemanticState
	CustomTag      bool
	RenderDisplay  func(context.Context, json.RawMessage, int) (DisplayContent, error)
	RenderRest     func(context.Context, []json.RawMessage) (content.Node, error)
	RenderRestTag  func(context.Context, content.Node) (content.Node, error)
	RestKeys       []json.RawMessage
}

type DisplayContent struct {
	ID   string
	Body templ.Component
	Tag  bool
}

// Remove addresses the original BaseSelect input and its displayed scalar key.
func Remove(inputID string, key value.Value) event.Action {
	return event.NewCommand("select.control", inputID, struct {
		Action string      `json:"action"`
		Value  value.Value `json:"value"`
	}{Action: "remove", Value: key})
}

type contextKey struct{}

func With(ctx context.Context, frame Frame) context.Context {
	return context.WithValue(ctx, contextKey{}, frame)
}

func Consume(ctx context.Context) (context.Context, *Frame) {
	frame, ok := ctx.Value(contextKey{}).(Frame)
	if !ok {
		return ctx, nil
	}
	return context.WithValue(ctx, contextKey{}, (*Frame)(nil)), &frame
}

func Validate(frame *Frame) error {
	if frame != nil && frame.BaseSelect != nil {
		base := frame.BaseSelect
		if (base.Component != "cascader" && base.Component != "treeSelect") || len(base.SemanticParts) == 0 {
			return fmt.Errorf("selectbox: invalid BaseSelect parent identity")
		}
	}
	if frame != nil && (!frame.AutoComplete && frame.BaseSelect == nil || frame.AutoComplete && frame.BaseSelect != nil) {
		return fmt.Errorf("selectbox: invalid private component family")
	}
	if frame != nil && frame.BaseSelect != nil && (frame.BaseSelect.Owner == "" || len(frame.BaseSelect.Initial) == 0 || frame.BaseSelect.Popup == nil) {
		return fmt.Errorf("selectbox: invalid parent BaseSelect frame")
	}
	return nil
}
