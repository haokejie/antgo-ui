package treeselect

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
)

// KeySet is an immutable declaration independent of Props' selected-value type.
// Its zero value omits the native prop. Keys preserves a nil slice as null and
// a non-nil empty slice as []; OptionalKeys also preserves explicit absence.
type KeySet struct {
	codec protocol.Codec
	raw   json.RawMessage
	set   bool
	err   error
}

func (k KeySet) IsSet() bool     { return k.set }
func (k KeySet) IsNull() bool    { return k.set && string(k.raw) == "null" }
func (b KeyBinding) IsSet() bool { return b.set }
func keyCodec[K any]() (protocol.Codec, error) {
	c, e := codec.For[[]K]()
	if e != nil {
		return c, e
	}
	if c.Kind != "array" || c.Items == nil {
		return c, fmt.Errorf("treeselect: key source requires an array")
	}
	switch c.Items.Kind {
	case "string", "number", "value":
		return c, nil
	default:
		return c, fmt.Errorf("treeselect: keys require strings, numbers or value.Value")
	}
}
func Keys[K any](keys []K) KeySet {
	c, e := keyCodec[K]()
	if e != nil {
		return KeySet{err: e, set: true}
	}
	_, raw, e := codec.Encode(keys)
	return KeySet{codec: c, raw: raw, set: true, err: e}
}
func OptionalKeys[K any](keys option.Value[[]K]) KeySet {
	c, e := keyCodec[K]()
	if e != nil {
		return KeySet{err: e, set: keys.IsSet()}
	}
	if keys.IsNull() {
		return KeySet{codec: c, raw: json.RawMessage("null"), set: true}
	}
	if values, ok := keys.Get(); ok {
		return Keys(values)
	}
	return KeySet{codec: c}
}

// KeyBinding retains the original model source and codec. BindKeys accepts an
// ordinary []K model; it never creates a projected key model.
type KeyBinding struct {
	set    bool
	codec  protocol.Codec
	err    error
	source func(context.Context) (*protocol.ValueBinding, error)
}

func BindKeys[K any](binding state.Binding[[]K]) KeyBinding {
	c, e := keyCodec[K]()
	out := KeyBinding{set: binding.IsSet(), codec: c, err: e}
	if e != nil || !out.set {
		return out
	}
	out.source = func(ctx context.Context) (*protocol.ValueBinding, error) {
		raw, _, e := binding.Source(control.WithoutField(ctx))
		if e != nil {
			return nil, e
		}
		wire, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		return &wire, e
	}
	return out
}

type keySource struct {
	Codec               protocol.Codec
	Value, DefaultValue json.RawMessage
	Controlled          bool
	Binding             *protocol.ValueBinding
}

func resolveKeys(ctx context.Context, name string, current, defaults KeySet, binding KeyBinding) (keySource, error) {
	out := keySource{Codec: protocol.Codec{Kind: "array", Items: &protocol.Codec{Kind: "value"}}}
	for _, e := range []error{current.err, defaults.err, binding.err} {
		if e != nil {
			return out, e
		}
	}
	if current.set && defaults.set || binding.set && (current.set || defaults.set) {
		return out, fmt.Errorf("treeselect: %s, its default and binding are mutually exclusive", name)
	}
	if binding.set {
		if binding.source == nil {
			return out, fmt.Errorf("treeselect: missing %s binding source", name)
		}
		b, e := binding.source(ctx)
		if e != nil {
			return out, e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return out, e
		}
		c, raw, e := control.BoundValue(scope, b, binding.codec, "treeselect")
		if e != nil {
			return out, e
		}
		return keySource{Codec: c, Value: raw, Controlled: true, Binding: b}, nil
	}
	if current.set {
		out.Codec = current.codec
		out.Value = append(json.RawMessage(nil), current.raw...)
		out.Controlled = true
		return out, nil
	}
	if defaults.set {
		out.Codec = defaults.codec
		out.DefaultValue = append(json.RawMessage(nil), defaults.raw...)
	}
	return out, nil
}
