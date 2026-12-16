package selectbox

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/selecteval"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"slices"
)

// The parent supplies the original parent's BaseSelect props. Only the fields needed by
// the input shell are read here; display values retain their lossless envelopes.
func applyBaseSelect[T any](p *Props[T], frame *selectfamily.BaseSelectFrame) (*protocol.ComputedValue, error) {
	if frame == nil {
		return nil, nil
	}
	initial, err := computed.Decode(frame.Initial)
	if err != nil {
		return nil, fmt.Errorf("selectbox: decode private BaseSelect: %w", err)
	}
	if initial.Kind != "object" || initial.Object == nil {
		return nil, fmt.Errorf("selectbox: private BaseSelect must be an object")
	}
	searchField, present := initial.Object.Fields["showSearch"]
	if !present {
		return nil, fmt.Errorf("selectbox: private BaseSelect missing showSearch")
	}
	search := false
	if searchField.Kind != "undefined" {
		search, err = baseSelectScalar[bool](initial, "showSearch", "boolean")
		if err != nil {
			return nil, err
		}
	}
	text, err := baseSelectScalar[string](initial, "searchValue", "string")
	if err != nil {
		return nil, err
	}
	autoClear, err := baseSelectScalar[bool](initial, "autoClearSearchValue", "boolean")
	if err != nil {
		return nil, err
	}
	mode, ok := initial.Object.Fields["mode"]
	if !ok {
		return nil, fmt.Errorf("selectbox: private BaseSelect missing mode")
	}
	switch mode.Kind {
	case "undefined":
		p.Mode = Single
	case "string":
		name, err := baseSelectScalar[string](initial, "mode", "string")
		if err != nil {
			return nil, err
		}
		if name != string(Multiple) {
			return nil, fmt.Errorf("selectbox: invalid private BaseSelect mode %q", name)
		}
		p.Mode = Multiple
	default:
		return nil, fmt.Errorf("selectbox: invalid private BaseSelect mode")
	}
	width, ok := initial.Object.Fields["popupMatchSelectWidth"]
	if !ok {
		return nil, fmt.Errorf("selectbox: private BaseSelect missing popupMatchSelectWidth")
	}
	switch width.Kind {
	case "boolean":
		p.PopupMatchSelectWidth, err = baseSelectScalar[bool](initial, "popupMatchSelectWidth", "boolean")
	case "number":
		if width.Number == nil {
			return nil, fmt.Errorf("selectbox: invalid private BaseSelect popup width")
		}
		p.PopupMatchSelectWidth, err = computed.Number(*width.Number)
	default:
		return nil, fmt.Errorf("selectbox: invalid private BaseSelect popup width")
	}
	if err != nil {
		return nil, err
	}
	p.ShowSearch = search
	p.SearchValue = option.Some(text)
	p.AutoClearSearchValue = option.Some(autoClear)
	p.Virtual = option.Some(false)
	return &initial, nil
}

func baseSelectScalar[T any](initial protocol.ComputedValue, name, kind string) (T, error) {
	var result T
	field, ok := initial.Object.Fields[name]
	if !ok || field.Kind != kind || field.Scalar == nil {
		return result, fmt.Errorf("selectbox: invalid private BaseSelect %s", name)
	}
	if err := json.Unmarshal(field.Scalar, &result); err != nil {
		return result, fmt.Errorf("selectbox: decode private BaseSelect %s: %w", name, err)
	}
	return result, nil
}

func prepareBaseSelection(ctx context.Context, frame *selectfamily.BaseSelectFrame, rootTitle *string) ([]selectedLabel, []preparedLabel, error) {
	input, err := json.Marshal(struct {
		BaseSelect          json.RawMessage `json:"baseSelect"`
		BaseDisplayRendered bool            `json:"baseDisplayRendered"`
		RootTitle           *string         `json:"rootTitle,omitempty"`
	}{frame.Initial, true, rootTitle})
	if err != nil {
		return nil, nil, err
	}
	raw, err := selecteval.Prepare(ctx, input)
	if err != nil {
		return nil, nil, err
	}
	var selection []selectedLabel
	if err = json.Unmarshal(raw, &selection); err != nil {
		return nil, nil, err
	}
	prepared := make([]preparedLabel, 0, len(selection))
	seen := make(map[string]bool, len(selection))
	for index := range selection {
		item := &selection[index]
		if item.DisplayComputed.Kind() != "object" {
			return nil, nil, fmt.Errorf("selectbox: Cascader SSR display value missing lossless descriptor")
		}
		if frame.RenderDisplay == nil {
			return nil, nil, fmt.Errorf("selectbox: private BaseSelect missing display renderer")
		}
		encoded, err := json.Marshal(item.DisplayComputed)
		if err != nil {
			return nil, nil, err
		}
		source, err := frame.RenderDisplay(ctx, encoded, index)
		if err != nil {
			return nil, nil, err
		}
		if (source.ID == "") != (source.Body == nil) || item.RequiresContent && source.ID == "" {
			return nil, nil, fmt.Errorf("selectbox: Cascader display value %d has no prepared Go content", index)
		}
		if source.ID == "" {
			continue
		}
		item.ContentID, item.Content = source.ID, source.Body
		if source.Tag {
			item.TagContent = source.Body
		}
		if !seen[source.ID] {
			prepared = append(prepared, preparedLabel{ID: source.ID, Role: "selection", Body: source.Body})
			seen[source.ID] = true
		}
	}
	return selection, prepared, nil
}

func baseSelectSemantics(frame *selectfamily.BaseSelectFrame, disabled bool, variant config.Variant, status string) ([]protocol.SemanticState, protocol.SemanticState, error) {
	states := slices.Clone(frame.Semantics)
	if err := semanticstyles.Validate(states, frame.SemanticParts...); err != nil {
		return nil, protocol.SemanticState{}, err
	}
	key := fmt.Sprintf("%t:%s:%s", disabled, variant, status)
	for _, state := range states {
		if state.Key == key {
			return states, state, nil
		}
	}
	return nil, protocol.SemanticState{}, fmt.Errorf("selectbox: missing parent semantic state %q", key)
}
