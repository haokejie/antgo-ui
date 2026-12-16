package modal

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
)

func binding(ctx context.Context, p Props) (bool, *protocol.ValueBinding, *protocol.Codec, error) {
	if !p.Bind.IsSet() {
		return p.Open.Or(false), nil, nil, nil
	}
	raw, current, err := p.Bind.Source(ctx)
	if err != nil {
		return false, nil, nil, err
	}
	wire, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return false, nil, nil, err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return false, nil, nil, err
	}
	model, err := scope.Model(wire.Model)
	if err != nil {
		return false, nil, nil, err
	}
	data, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return false, nil, nil, err
	}
	path := make([]any, len(wire.Path))
	for i, part := range wire.Path {
		if err = json.Unmarshal(part, &path[i]); err != nil {
			return false, nil, nil, err
		}
	}
	shape, _, _, err := codec.At(model.Codec, data, path)
	if err != nil {
		return false, nil, nil, err
	}
	if shape.Kind != "boolean" {
		return false, nil, nil, fmt.Errorf("modal: Bind requires a boolean source")
	}
	return current, &wire, &shape, nil
}
