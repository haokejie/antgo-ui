package treeselect

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
)

func configureRest[T any](frame *selectfamily.BaseSelectFrame, p Props[T], v *view) error {
	if v.Wire.RenderContext != nil {
		var state struct {
			Omitted []json.RawMessage `json:"omitted"`
		}
		if err := json.Unmarshal(v.Wire.RenderContext, &state); err != nil {
			return err
		}
		frame.RestKeys = state.Omitted
	}
	role := Role{Owner: v.ID, PhysicalOwner: v.ID + "-rest", Part: "rest"}
	if p.TagRender != nil {
		frame.RenderRestTag = func(ctx context.Context, label content.Node) (content.Node, error) {
			return p.TagRender(roleContext(ctx, role), TagRenderInfo{Label: label, IsMaxTag: true})
		}
	}
	if p.RenderMaxTagPlaceholder == nil {
		return nil
	}
	frame.RenderRest = func(ctx context.Context, keys []json.RawMessage) (content.Node, error) {
		// The browser reports scalar keys only. Resolve labels and original node
		// values from this selected display, before calling the Go renderer.
		displays := make(map[any]displayInfo, len(v.Initial.Displays))
		for _, display := range v.Initial.Displays {
			var key any
			if err := display.Value.Decode(&key); err != nil {
				return content.Node{}, err
			}
			switch key.(type) {
			case string, float64:
				displays[key] = display
			default:
				return content.Node{}, fmt.Errorf("treeselect: collapsed values must be strings or numbers")
			}
		}
		omitted := make([]OmittedTag, 0, len(keys))
		for _, raw := range keys {
			var key any
			if err := json.Unmarshal(raw, &key); err != nil {
				return content.Node{}, err
			}
			switch key.(type) {
			case string, float64:
			default:
				return content.Node{}, fmt.Errorf("treeselect: invalid collapsed value")
			}
			display, ok := displays[key]
			if !ok {
				return content.Node{}, fmt.Errorf("treeselect: unknown or repeated collapsed value %v", key)
			}
			delete(displays, key)
			label, err := titleContent(display.Label, v.ByID)
			if err != nil {
				return content.Node{}, err
			}
			for _, source := range v.Sources {
				if !source.Tag && valueEqual(source.Value, display.Value) {
					label = content.View(source.Body)
					break
				}
			}
			omitted = append(omitted, OmittedTag{Value: display.Value, Node: display.Node, Label: label, Disabled: display.Disabled, HalfChecked: display.HalfChecked})
		}
		return p.RenderMaxTagPlaceholder(roleContext(ctx, role), omitted)
	}
	return nil
}
