// Package state declares browser-owned models and local rules. It does not execute Go closures in the browser.
package state

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"reflect"

	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
)

type definition struct {
	model protocol.Model
	err   error
}
type Ref[T any] struct{ definition *definition }
type Binding[T any] struct {
	definition *definition
	path       NamePath
}

func New[T any](name string, initial T) Ref[T] {
	c, data, err := codec.Encode(initial)
	return Ref[T]{definition: &definition{model: protocol.Model{Name: name, Codec: c, Initial: data}, err: err}}
}
func Bind[T any](ref Ref[T]) Binding[T] { return Binding[T]{definition: ref.definition} }
func (b Binding[T]) IsSet() bool        { return b.definition != nil }
func (b Binding[T]) Resolve(ctx context.Context) (string, T, error) {
	var value T
	if b.path.IsSet() {
		return "", value, fmt.Errorf("state: use Source for a field binding")
	}
	d := b.definition
	if d == nil {
		return "", value, fmt.Errorf("state: zero reference")
	}
	if d.err != nil {
		return "", value, d.err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return "", value, err
	}
	if err = scope.RegisterModel(ctx, d, d.model); err != nil {
		return "", value, err
	}
	model, err := scope.Model(d.model.Name)
	if err != nil {
		return "", value, err
	}
	if err = json.Unmarshal(model.Initial, &value); err != nil {
		return "", value, err
	}
	return d.model.Name, value, nil
}

type Condition struct{ node *condition }
type condition struct {
	op    string
	model *definition
	value json.RawMessage
	args  []Condition
	err   error
}

func Is[T any](ref Ref[T], value T) Condition {
	_, data, err := codec.Encode(value)
	return Condition{&condition{op: "eq", model: ref.definition, value: data, err: err}}
}
func Truth(ref Ref[bool]) Condition { return Condition{&condition{op: "ref", model: ref.definition}} }
func Not(ref Ref[bool]) Condition {
	return Condition{&condition{op: "not", args: []Condition{Truth(ref)}}}
}
func All(conditions ...Condition) Condition {
	return Condition{&condition{op: "and", args: conditions}}
}
func Any(conditions ...Condition) Condition { return Condition{&condition{op: "or", args: conditions}} }
func (c Condition) IsSet() bool             { return c.node != nil }
func (c Condition) Resolve(ctx context.Context) (json.RawMessage, bool, error) {
	p, value, err := c.resolve(ctx, 0)
	if err != nil {
		return nil, false, err
	}
	data, err := protocol.Marshal("Condition", p)
	return data, value, err
}
func (c Condition) resolve(ctx context.Context, depth int) (protocol.Condition, bool, error) {
	if c.node == nil || depth > 64 {
		return protocol.Condition{}, false, fmt.Errorf("state: empty or recursive condition")
	}
	n := c.node
	if n.err != nil {
		return protocol.Condition{}, false, n.err
	}
	p := protocol.Condition{Op: n.op, Value: n.value}
	initial := false
	if n.op == "eq" || n.op == "ref" {
		d := n.model
		if d == nil {
			return p, false, fmt.Errorf("state: zero condition reference")
		}
		if d.err != nil {
			return p, false, d.err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return p, false, err
		}
		if err = scope.RegisterModel(ctx, d, d.model); err != nil {
			return p, false, err
		}
		p.Model = &d.model.Name
		model, err := scope.Model(d.model.Name)
		if err != nil {
			return p, false, err
		}
		if n.op == "eq" {
			left, err := codec.Data(model.Codec, model.Initial)
			if err != nil {
				return p, false, err
			}
			right, err := codec.Data(model.Codec, n.value)
			if err != nil {
				return p, false, err
			}
			initial = reflect.DeepEqual(left, right)
		} else {
			if err := json.Unmarshal(model.Initial, &initial); err != nil {
				return p, false, err
			}
		}
		return p, initial, nil
	}
	if (n.op == "and" || n.op == "or") && len(n.args) == 0 {
		return p, false, fmt.Errorf("state: condition combination must not be empty")
	}
	initial = n.op == "and"
	for _, arg := range n.args {
		child, v, err := arg.resolve(ctx, depth+1)
		if err != nil {
			return p, false, err
		}
		p.Args = append(p.Args, child)
		switch n.op {
		case "and":
			initial = initial && v
		case "or":
			initial = initial || v
		case "not":
			initial = !v
		}
	}
	return p, initial, nil
}

type Assignment struct {
	kind   string
	model  *definition
	value  json.RawMessage
	toggle bool
	err    error
}

func Set[T any](ref Ref[T], value T) Assignment {
	_, data, err := codec.Encode(value)
	return Assignment{model: ref.definition, value: data, err: err}
}

// Update evaluates a checked expression in the browser. Value is the current
// model, Previous is its value before this command group and Values is the
// local event payload. The result must match the model's codec.
func Update[T any](ref Ref[T], expression expr.Expression) Assignment {
	raw, err := expression.JSON(true)
	if err == nil && !expression.IsSet() {
		err = fmt.Errorf("state: Update requires an expression")
	}
	return Assignment{kind: "model.update", model: ref.definition, value: raw, err: err}
}

func Toggle(ref Ref[bool]) Assignment { return Assignment{model: ref.definition, toggle: true} }

// JSON implements event.Action without making state depend on event.
func (a Assignment) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	if a.model == nil {
		return nil, fmt.Errorf("state: zero assignment reference")
	}
	if a.model.err != nil {
		return nil, a.model.err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return nil, err
	}
	if err = scope.RegisterModel(ctx, a.model, a.model.model); err != nil {
		return nil, err
	}
	kind := a.kind
	if kind == "" {
		kind = "model.set"
	}
	command := protocol.Command{Type: kind, Target: a.model.model.Name, Data: a.value}
	if a.toggle {
		command.Type = "model.toggle"
		command.Data = json.RawMessage("null")
	}
	return protocol.Marshal("Command", command)
}

// NewPartial declares an object store with omitted fields preserved until assigned.
func NewPartial[T any](name string, initial option.Value[T]) Ref[T] {
	c, err := codec.For[T]()
	c = codec.Partial(c)
	c.Nullable = nil
	data := json.RawMessage(`{}`)
	if err == nil && c.Kind != "object" {
		err = fmt.Errorf("state: partial store requires an object")
	}
	if initial.IsNull() {
		err = fmt.Errorf("state: partial object cannot be null")
	}
	if value, ok := initial.Get(); ok && err == nil {
		data, err = json.Marshal(value)
	}
	if err == nil {
		err = codec.Validate(c, data)
	}
	return Ref[T]{definition: &definition{model: protocol.Model{Name: name, Codec: c, Initial: data}, err: err}}
}
func Field[T, R any](ref Ref[R], path NamePath) Binding[T] {
	return Binding[T]{definition: ref.definition, path: path}
}

// ScalarSource exposes the typed source to declarations that combine different scalar types.
func (b Binding[T]) ScalarSource(ctx context.Context) (json.RawMessage, any, error) {
	return b.source(ctx, true)
}

// Source returns the checked, descriptive binding and initial display value.
func (b Binding[T]) Source(ctx context.Context) (json.RawMessage, T, error) {
	return b.source(ctx, false)
}
func (b Binding[T]) source(ctx context.Context, required bool) (json.RawMessage, T, error) {
	var zero T
	d := b.definition
	if d == nil {
		return nil, zero, fmt.Errorf("state: zero binding")
	}
	if d.err != nil {
		return nil, zero, d.err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return nil, zero, err
	}
	if err = scope.RegisterModel(ctx, d, d.model); err != nil {
		return nil, zero, err
	}
	var parts []any
	if b.path.IsSet() {
		parts, err = b.path.Parts()
		if err != nil {
			return nil, zero, err
		}
	} else {
		parts = []any{}
	}
	model, err := scope.Model(d.model.Name)
	if err != nil {
		return nil, zero, err
	}
	root, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return nil, zero, err
	}
	field, value, present, err := codec.At(model.Codec, root, parts)
	if err != nil {
		return nil, zero, err
	}
	expected, err := codec.For[T]()
	if err != nil {
		return nil, zero, err
	}
	if !codec.BindingCompatible(field, expected) {
		return nil, zero, fmt.Errorf("state: binding codec mismatch %s / %s", field.Kind, expected.Kind)
	}
	if required && (!present || value == nil) {
		return nil, zero, fmt.Errorf("state: bound scalar is absent")
	}
	if present && value != nil {
		encoded, e := json.Marshal(value)
		if e != nil {
			return nil, zero, e
		}
		if e = json.Unmarshal(encoded, &zero); e != nil {
			return nil, zero, e
		}
	}
	data, err := protocol.Marshal("ValueBinding", protocol.ValueBinding{Model: d.model.Name, Path: rawPath(parts)})
	return data, zero, err
}
func rawPath(parts []any) []json.RawMessage {
	result := make([]json.RawMessage, len(parts))
	for i, part := range parts {
		result[i], _ = json.Marshal(part)
	}
	return result
}
func Patch[T, V any](ref Ref[T], path NamePath, value V) Assignment {
	parts, err := path.Parts()
	_, encoded, encodeErr := codec.Encode(value)
	if err == nil {
		err = encodeErr
	}
	if err == nil && ref.definition != nil && ref.definition.err == nil {
		leaf, _, _, pathErr := codec.At(ref.definition.model.Codec, nil, parts)
		err = pathErr
		if err == nil {
			err = codec.Validate(leaf, encoded)
		}
	}
	patch, marshalErr := protocol.Marshal("ModelPatch", protocol.ModelPatch{Path: rawPath(parts), Value: encoded})
	if err == nil {
		err = marshalErr
	}
	return Assignment{model: ref.definition, value: patch, kind: "model.patch", err: err}
}
func Merge[T any](ref Ref[T], value T) Assignment {
	_, encoded, err := codec.Encode(value)
	patch, marshalErr := protocol.Marshal("ModelPatch", protocol.ModelPatch{Path: []json.RawMessage{}, Value: encoded, Merge: true})
	if err == nil {
		err = marshalErr
	}
	return Assignment{model: ref.definition, value: patch, kind: "model.patch", err: err}
}
