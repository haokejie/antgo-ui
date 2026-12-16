package form

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

// Query describes a synchronous browser read. It never returns a server copy of
// the current browser state. Capture or Watch consumes it at the point of use.
type Query[R any] struct {
	resolve func(context.Context) (protocol.FormRead, error)
	err     error
}
type ValuesOptions struct {
	Names  []NamePath
	All    bool
	Filter expr.Expression
}
type FieldErrors struct {
	Name     NamePath `json:"name"`
	Errors   []string `json:"errors"`
	Warnings []string `json:"warnings"`
}

func query[R any](ref refBase, kind string, name NamePath, names []NamePath, all, allTouched bool, filter expr.Expression) Query[R] {
	out := protocol.FormQuery{Kind: kind, All: all, AllTouched: allTouched}
	var err error
	if kind != "values" && kind != "fields-errors" && kind != "fields-touched" && kind != "fields-validating" && !name.IsSet() {
		err = fmt.Errorf("form: query requires a field path")
	}
	if name.IsSet() {
		parts, e := name.Parts()
		err = e
		out.Name = wireListPath(parts)
	}
	if names != nil {
		out.Names = &protocol.FormNames{Paths: make([][]json.RawMessage, len(names))}
		for i, path := range names {
			parts, e := path.Parts()
			if e != nil {
				err = e
				break
			}
			out.Names.Paths[i] = wireListPath(parts)
		}
	}
	if all && names != nil {
		err = fmt.Errorf("form: All and Names are mutually exclusive")
	}
	expression, e := expressionWire(filter, false)
	if e != nil {
		err = e
	}
	out.Filter = expression
	shape, e := codec.For[R]()
	if e != nil {
		err = e
	}
	if err != nil {
		return Query[R]{err: err}
	}
	return Query[R]{resolve: func(ctx context.Context) (protocol.FormRead, error) {
		if ref.id == "" {
			return protocol.FormRead{}, fmt.Errorf("form: query requires a nonempty Ref")
		}
		if ref.source == nil {
			return protocol.FormRead{}, fmt.Errorf("form: zero reference")
		}
		model, err := ref.source(ctx)
		if err != nil {
			return protocol.FormRead{}, err
		}
		read := protocol.FormRead{Form: ref.id, Model: model, Query: out, Result: shape}
		if ref.token != "" {
			read.Instance = &ref.token
		}
		return read, nil
	}}
}
func (r refBase) GetFieldValue(name NamePath) Query[value.Value] {
	return query[value.Value](r, "value", name, nil, false, false, expr.Expression{})
}
func (r refBase) GetFieldsValue(options ...ValuesOptions) Query[value.Value] {
	if len(options) > 1 {
		return Query[value.Value]{err: fmt.Errorf("form: one ValuesOptions is allowed")}
	}
	settings := ValuesOptions{}
	if len(options) == 1 {
		settings = options[0]
	}
	return query[value.Value](r, "values", NamePath{}, settings.Names, settings.All, false, settings.Filter)
}
func (r refBase) GetFieldError(name NamePath) Query[[]string] {
	return query[[]string](r, "errors", name, nil, false, false, expr.Expression{})
}
func (r refBase) GetFieldWarning(name NamePath) Query[[]string] {
	return query[[]string](r, "warnings", name, nil, false, false, expr.Expression{})
}
func (r refBase) GetFieldsError(names []NamePath) Query[[]FieldErrors] {
	return query[[]FieldErrors](r, "fields-errors", NamePath{}, names, false, false, expr.Expression{})
}
func (r refBase) IsFieldTouched(name NamePath) Query[bool] {
	return query[bool](r, "touched", name, nil, false, false, expr.Expression{})
}
func (r refBase) IsFieldsTouched(names []NamePath, allTouched bool) Query[bool] {
	return query[bool](r, "fields-touched", NamePath{}, names, false, allTouched, expr.Expression{})
}
func (r refBase) IsFieldValidating(name NamePath) Query[bool] {
	return query[bool](r, "validating", name, nil, false, false, expr.Expression{})
}
func (r refBase) IsFieldsValidating(names []NamePath) Query[bool] {
	return query[bool](r, "fields-validating", NamePath{}, names, false, false, expr.Expression{})
}

// GetFieldInstance reads a descriptor {id, root, component}, or undefined. DOM
// objects stay in the browser; FocusField/ScrollToField address the live control.
func (r refBase) GetFieldInstance(name NamePath) Query[value.Value] {
	return query[value.Value](r, "instance", name, nil, false, false, expr.Expression{})
}

type capture[R any] struct {
	query       Query[R]
	destination state.Ref[R]
}

func (c capture[R]) JSON(ctx context.Context) (json.RawMessage, error) {
	if c.query.err != nil {
		return nil, c.query.err
	}
	if c.query.resolve == nil {
		return nil, fmt.Errorf("form: zero query")
	}
	read, err := c.query.resolve(ctx)
	if err != nil {
		return nil, err
	}
	target, _, err := state.Bind(c.destination).Resolve(ctx)
	if err != nil {
		return nil, err
	}
	return event.NewCommand("form.read", read.Form, protocol.FormCapture{Read: read, Destination: target}).JSON(ctx)
}

// Capture synchronously writes the typed query result to an explicit output model.
func Capture[R any](query Query[R], destination state.Ref[R]) event.Command {
	return event.Send(capture[R]{query, destination})
}

type WatchProps[R any] struct {
	ID, Class   string
	Query       Query[R]
	Preserve    bool
	Format      string
	Placeholder string
	OnChange    event.Binding[R]
}

func Watch[R any](props WatchProps[R]) templ.Component { return watchComponent(props) }

// Select projects a query result synchronously. Value is the preceding logical
// result; missing values and sparse array slots keep their JavaScript meaning.
func Select[R any](source Query[R], selector expr.Expression) Query[value.Value] {
	tree, err := expressionWire(selector, false)
	if err != nil {
		return Query[value.Value]{err: err}
	}
	if tree == nil {
		return Query[value.Value]{err: fmt.Errorf("form: Select requires an expression")}
	}
	return Query[value.Value]{err: source.err, resolve: func(ctx context.Context) (protocol.FormRead, error) {
		if source.resolve == nil {
			return protocol.FormRead{}, fmt.Errorf("form: zero query")
		}
		read, err := source.resolve(ctx)
		if err != nil {
			return read, err
		}
		read.Selectors = append(append([]protocol.Expression{}, read.Selectors...), *tree)
		read.Result = protocol.Codec{Kind: "value"}
		return read, nil
	}}
}
