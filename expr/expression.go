// Package expr describes synchronous, side-effect-free browser calculations.
// Expressions are immutable data: they contain neither JavaScript nor HTTP callbacks.
package expr

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/schema/expressions"
	"strconv"
)

type Expression struct {
	node *protocol.Expression
	err  error
}

func (e Expression) IsSet() bool { return e.node != nil || e.err != nil }

// Call builds an operator from the documented operator catalog. Unknown operators
// and invalid scopes/arity fail when the containing component is rendered.
func Call(op string, args ...Expression) Expression {
	node := protocol.Expression{Op: op}
	for _, arg := range args {
		if arg.err != nil {
			return Expression{err: arg.err}
		}
		if arg.node == nil {
			return Expression{err: fmt.Errorf("expr: unset argument")}
		}
		node.Args = append(node.Args, *arg.node)
	}
	return Expression{node: &node}
}
func Literal(value any) Expression {
	raw, err := json.Marshal(value)
	if err != nil {
		return Expression{err: err}
	}
	return Expression{node: &protocol.Expression{Op: "literal", Value: raw}}
}
func Object(fields map[string]Expression) Expression {
	node := protocol.Expression{Op: "object", Object: &protocol.ExpressionObject{Fields: map[string]protocol.Expression{}}}
	for key, value := range fields {
		if value.err != nil {
			return Expression{err: value.err}
		}
		if value.node == nil {
			return Expression{err: fmt.Errorf("expr: unset object field")}
		}
		node.Object.Fields[key] = *value.node
	}
	return Expression{node: &node}
}
func Value() Expression                           { return Call("value") }
func Previous() Expression                        { return Call("previous") }
func Values() Expression                          { return Call("values") }
func Item() Expression                            { return Call("item") }
func Index() Expression                           { return Call("index") }
func Accumulator() Expression                     { return Call("accumulator") }
func Undefined() Expression                       { return Call("undefined") }
func Array(items ...Expression) Expression        { return Call("array", items...) }
func Get(object, key Expression) Expression       { return Call("get", object, key) }
func If(condition, yes, no Expression) Expression { return Call("if", condition, yes, no) }
func Trim(value Expression) Expression            { return Call("trim", value) }
func Upper(value Expression) Expression           { return Call("upper", value) }
func Lower(value Expression) Expression           { return Call("lower", value) }

// CodePoints and Graphemes return string arrays. Length, Slice, Join, Map and
// Reduce compose with them. Graphemes is available in Input Count expressions
// (InputCountJSON) and uses the bundled Unicode 17 UAX #29 data.
func CodePoints(value Expression) Expression            { return Call("codepoints", value) }
func Graphemes(value Expression) Expression             { return Call("graphemes", value) }
func Number(value Expression) Expression                { return Call("number", value) }
func String(value Expression) Expression                { return Call("string", value) }
func Boolean(value Expression) Expression               { return Call("boolean", value) }
func Map(array, body Expression) Expression             { return Call("map", array, body) }
func Filter(array, predicate Expression) Expression     { return Call("filter", array, predicate) }
func Reduce(array, initial, body Expression) Expression { return Call("reduce", array, initial, body) }

// JSON returns a detached, validated description. Normalize additionally exposes
// Previous and Values; transform exposes only Value, as in async-validator.
func (e Expression) JSON(normalize bool) (json.RawMessage, error) {
	return e.encode(normalize, false)
}

// InputCountJSON encodes the Input Count scope, including its grapheme capability.
// Ordinary transform/normalize contexts reject Count-only operators explicitly.
func (e Expression) InputCountJSON() (json.RawMessage, error) { return e.encode(false, true) }

func (e Expression) encode(normalize, count bool) (json.RawMessage, error) {
	if e.err != nil {
		return nil, e.err
	}
	if e.node == nil {
		return nil, nil
	}
	scope := map[string]bool{"value": true, "previous": normalize, "values": normalize, "input-count": count}
	budget := 2048
	if err := validate(*e.node, scope, 0, &budget); err != nil {
		return nil, err
	}
	return protocol.Marshal("Expression", e.node)
}
func validate(node protocol.Expression, scope map[string]bool, depth int, budget *int) error {
	*budget--
	if depth > 16 || *budget < 0 {
		return fmt.Errorf("expr: expression size limit")
	}
	op, ok := expressions.Lookup(node.Op)
	if !ok {
		return fmt.Errorf("expr: unknown operation %q", node.Op)
	}
	if len(node.Args) < op.Min || len(node.Args) > op.Max {
		return fmt.Errorf("expr: invalid %s arity", node.Op)
	}
	if op.Capability != "" && !scope[op.Capability] {
		return fmt.Errorf("expr: %s requires %s capability", node.Op, op.Capability)
	}
	if op.Variable != "" && !scope[op.Variable] {
		return fmt.Errorf("expr: %s is unavailable in this scope", op.Variable)
	}
	if (node.Value != nil) != (op.Payload == "value") || (node.Object != nil) != (op.Payload == "object") {
		return fmt.Errorf("expr: invalid %s payload", node.Op)
	}
	for i, arg := range node.Args {
		child := scope
		if names := op.Scopes[strconv.Itoa(i)]; names != nil {
			child = map[string]bool{}
			for name, enabled := range scope {
				child[name] = enabled
			}
			for _, name := range names {
				child[name] = true
			}
		}
		if err := validate(arg, child, depth+1, budget); err != nil {
			return err
		}
	}
	if node.Object != nil {
		for _, field := range node.Object.Fields {
			if err := validate(field, scope, depth+1, budget); err != nil {
				return err
			}
		}
	}
	return nil
}

// Parse restores a validated immutable expression description. Its variable
// scope is identical to JSON: only Value unless normalize is true.
func Parse(raw json.RawMessage, normalize bool) (Expression, error) {
	node, err := protocol.Decode[protocol.Expression]("Expression", raw)
	if err != nil {
		return Expression{}, err
	}
	result := Expression{node: &node}
	if _, err = result.JSON(normalize); err != nil {
		return Expression{}, err
	}
	return result, nil
}
