package tree

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
)

func keysSource[T any](ctx context.Context, kind string, v, d option.Value[T], bind state.Binding[T]) (protocol.TreeKeySource, error) {
	c, err := codec.For[T]()
	s := protocol.TreeKeySource{Kind: kind, Codec: c}
	if err != nil {
		return s, err
	}
	if v.IsSet() && d.IsSet() || bind.IsSet() && (v.IsSet() || d.IsSet()) {
		return s, fmt.Errorf("tree: %s keys value, default and binding are mutually exclusive", kind)
	}
	if bind.IsSet() {
		raw, _, e := bind.Source(ctx)
		if e != nil {
			return s, e
		}
		b, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if e != nil {
			return s, e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return s, e
		}
		model, e := scope.Model(b.Model)
		if e != nil {
			return s, e
		}
		data, e := codec.Data(model.Codec, model.Initial)
		if e != nil {
			return s, e
		}
		path := make([]any, len(b.Path))
		for i, p := range b.Path {
			if e = json.Unmarshal(p, &path[i]); e != nil {
				return s, e
			}
		}
		actual, data, present, e := codec.At(model.Codec, data, path)
		if e != nil {
			return s, e
		}
		if !codec.BindingCompatible(actual, c) {
			return s, fmt.Errorf("tree: %s binding codec mismatch", kind)
		}
		s.Codec, s.Controlled, s.Binding = actual, true, &b
		if present {
			s.Value, e = json.Marshal(data)
			if e != nil {
				return s, e
			}
		}
		return s, nil
	}
	if v.IsSet() {
		s.Controlled = true
		if v.IsNull() {
			s.Value = json.RawMessage(`null`)
			yes := true
			s.Codec.Nullable = &yes
		} else {
			n, _ := v.Get()
			_, s.Value, err = codec.Encode(n)
		}
	}
	if d.IsSet() {
		if d.IsNull() {
			s.DefaultValue = json.RawMessage(`null`)
			yes := true
			s.Codec.Nullable = &yes
		} else {
			n, _ := d.Get()
			_, s.DefaultValue, err = codec.Encode(n)
		}
	}
	return s, err
}
func checkedBindingSet[K any](raw any) (bool, error) {
	switch b := raw.(type) {
	case nil:
		return false, nil
	case state.Binding[[]K]:
		return b.IsSet(), nil
	case state.Binding[CheckedKeys[K]]:
		return b.IsSet(), nil
	default:
		return false, fmt.Errorf("tree: BindChecked requires a keys or CheckedKeys binding")
	}
}
func checkedValueSet[K any](raw any) bool {
	switch v := raw.(type) {
	case nil:
		return false
	case option.Value[[]K]:
		return v.IsSet()
	case option.Value[CheckedKeys[K]]:
		return v.IsSet()
	default:
		return true
	}
}
func checkedSource[K any](ctx context.Context, p Props[K]) (protocol.TreeKeySource, error) {
	bound, err := checkedBindingSet[K](p.BindChecked)
	if err != nil {
		return protocol.TreeKeySource{}, err
	}
	if bound {
		if checkedValueSet[K](p.CheckedKeys) || p.DefaultCheckedKeys.IsSet() {
			return protocol.TreeKeySource{}, fmt.Errorf("tree: checked keys and binding are mutually exclusive")
		}
		switch b := p.BindChecked.(type) {
		case state.Binding[[]K]:
			if p.CheckStrictly {
				return protocol.TreeKeySource{}, fmt.Errorf("tree: CheckStrictly requires a CheckedKeys binding")
			}
			return keysSource(ctx, "checked", option.Value[[]K]{}, option.Value[[]K]{}, b)
		case state.Binding[CheckedKeys[K]]:
			if !p.CheckStrictly {
				return protocol.TreeKeySource{}, fmt.Errorf("tree: a CheckedKeys binding requires CheckStrictly")
			}
			return keysSource(ctx, "checked", option.Value[CheckedKeys[K]]{}, option.Value[CheckedKeys[K]]{}, b)
		}
	}
	var v option.Value[[]K]
	switch x := p.CheckedKeys.(type) {
	case nil:
	case []K:
		v = option.Some(x)
	case option.Value[[]K]:
		v = x
	case CheckedKeys[K]:
		if p.DefaultCheckedKeys.IsSet() {
			return protocol.TreeKeySource{}, fmt.Errorf("tree: checked keys value and default are mutually exclusive")
		}
		return keysSource(ctx, "checked", option.Some(x), option.Value[CheckedKeys[K]]{}, state.Binding[CheckedKeys[K]]{})
	case option.Value[CheckedKeys[K]]:
		if !x.IsSet() {
			return keysSource(ctx, "checked", v, p.DefaultCheckedKeys, state.Binding[[]K]{})
		}
		if p.DefaultCheckedKeys.IsSet() {
			return protocol.TreeKeySource{}, fmt.Errorf("tree: checked keys value and default are mutually exclusive")
		}
		return keysSource(ctx, "checked", x, option.Value[CheckedKeys[K]]{}, state.Binding[CheckedKeys[K]]{})
	default:
		return protocol.TreeKeySource{}, fmt.Errorf("tree: CheckedKeys requires []K or CheckedKeys[K]")
	}
	return keysSource(ctx, "checked", v, p.DefaultCheckedKeys, state.Binding[[]K]{})
}

// Validate the original record keys even when no server row plan is built.
// Missing keys use rc-tree's positional string, starting at 0-0.
func validateBrowserKeys(c protocol.TreeConfig) error {
	var visit func([]float64, string) error
	visit = func(indices []float64, parent string) error {
		for pos, index := range indices {
			node := c.Nodes[int(index)]
			path := fmt.Sprintf("%s-%d", parent, pos)
			k := node.Data.Object.Fields[c.FieldNames.Key]
			if k.Kind == "" || k.Kind == "null" || k.Kind == "undefined" {
				var err error
				k, err = scalar(path)
				if err != nil {
					return err
				}
			}
			if k.Kind != "number" && k.Kind != "string" {
				return fmt.Errorf("tree: invalid node key")
			}
			if err := validateNodeKey(c.KeyCodec, k); err != nil {
				return err
			}
			if err := visit(node.Children, path); err != nil {
				return err
			}
		}
		return nil
	}
	return visit(c.Roots, "0")
}

func validateNodeKey(keyCodec protocol.Codec, k protocol.ComputedValue) error {
	var raw json.RawMessage
	var err error
	if keyCodec.Kind == "value" {
		raw, err = json.Marshal(k)
	} else {
		raw, err = computed.Plain(k)
	}
	if err != nil {
		return err
	}
	if err = codec.Validate(keyCodec, raw); err != nil {
		return fmt.Errorf("tree: node key does not match K: %w", err)
	}
	return nil
}
