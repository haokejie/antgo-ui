package steps

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
)

func currentValue(ctx context.Context, p Props) (float64, *protocol.ValueBinding, protocol.Codec, error) {
	valueCodec, err := codec.For[float64]()
	if err != nil {
		return 0, nil, valueCodec, err
	}
	if !p.Bind.IsSet() {
		return p.Current.Or(0), nil, valueCodec, nil
	}
	raw, current, err := p.Bind.Source(ctx)
	if err != nil {
		return 0, nil, valueCodec, err
	}
	binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return 0, nil, valueCodec, err
	}
	if err = control.ValidateNumberBinding(ctx, &binding, "steps"); err != nil {
		return 0, nil, valueCodec, err
	}
	if err = numeric("bound Current", current); err != nil {
		return 0, nil, valueCodec, err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return 0, nil, valueCodec, err
	}
	model, err := scope.Model(binding.Model)
	if err != nil {
		return 0, nil, valueCodec, err
	}
	data, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return 0, nil, valueCodec, err
	}
	path := make([]any, len(binding.Path))
	for i, raw := range binding.Path {
		if err = json.Unmarshal(raw, &path[i]); err != nil {
			return 0, nil, valueCodec, err
		}
	}
	valueCodec, _, _, err = codec.At(model.Codec, data, path)
	return current, &binding, valueCodec, err
}
