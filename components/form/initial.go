package form

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
)

func initialJSON(initial option.Value[any]) (json.RawMessage, error) {
	if initial.IsNull() {
		return json.RawMessage(`null`), nil
	}
	value, ok := initial.Get()
	if !ok {
		return nil, nil
	}
	encoded, err := json.Marshal(value)
	if err == nil && string(encoded) == "null" {
		return nil, fmt.Errorf("form: Some cannot encode null; use Null or an explicit empty list")
	}
	return encoded, err
}

func (r *renderForm) initialize(ctx context.Context, id string, path NamePath, initial json.RawMessage, list bool) error {
	if initial == nil {
		return nil
	}
	parts, err := path.Parts()
	if err != nil {
		return err
	}
	// Validate even an overridden default so a bad declaration is never hidden.
	leaf, _, _, err := codec.At(r.model.Codec, nil, listParts(wireListPath(parts)))
	if err != nil {
		return err
	}
	if err = codec.Validate(leaf, initial); err != nil {
		return err
	}
	if previous, exists := r.registered[id]; exists {
		before, err := previous.Parts()
		if err != nil {
			return err
		}
		if list || sameListPath(wireListPath(before), wireListPath(parts)) {
			return nil
		}
	}
	r.store, err = codec.Initialize(r.model.Codec, r.store, listParts(wireListPath(parts)), initial)
	if err != nil {
		return err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	return scope.SetModelInitial(r.model.Name, r.store)
}

func fieldSource(model protocol.Model, raw json.RawMessage, path NamePath, expected protocol.Codec) (json.RawMessage, json.RawMessage, error) {
	root, err := codec.Data(model.Codec, raw)
	if err != nil {
		return nil, nil, err
	}
	parts, err := path.Parts()
	if err != nil {
		return nil, nil, err
	}
	field, value, present, err := codec.At(model.Codec, root, listParts(wireListPath(parts)))
	if err != nil {
		return nil, nil, err
	}
	if !codec.BindingCompatible(field, expected) {
		return nil, nil, fmt.Errorf("form: control codec mismatch %s / %s", field.Kind, expected.Kind)
	}
	var initial json.RawMessage
	if present && value != nil {
		initial, err = json.Marshal(value)
		if err != nil {
			return nil, nil, err
		}
	}
	source, err := protocol.Marshal("ValueBinding", protocol.ValueBinding{Model: model.Name, Path: wireListPath(parts)})
	return source, initial, err
}
