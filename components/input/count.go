package input

import (
	"encoding/json"
	"fmt"
	"maps"

	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
)

// CountConfig describes synchronous count calculations using immutable expr
// data. Strategy sees the string Value; ExceedFormatter sees {value, max}.
// Max warns without truncating unless ExceedFormatter is supplied.
type CountConfig struct {
	Max      option.Value[float64]
	Strategy expr.Expression
	// Show accepts bool, CountFormatter, expr.Expression or option.Value[bool].
	// Nil inherits ShowCount; an unset option is an explicit undefined override.
	Show            any
	ExceedFormatter expr.Expression
}

type ShowCountOptions struct{ Formatter CountFormatter }

// CountFormatter renders safe inline content from {value,count,maxLength}; the last field may be undefined.
// It is data interpreted in SSR and the browser, not an arbitrary Go callback.
type CountFormatter struct {
	node *protocol.InputCountNode
	err  error
}

func CountText(value expr.Expression) CountFormatter {
	expression, err := countExpression(value)
	if err == nil && expression == nil {
		err = fmt.Errorf("input: missing count expression")
	}
	return CountFormatter{node: &protocol.InputCountNode{Kind: "expression", Expression: expression}, err: err}
}
func CountFragment(children ...CountFormatter) CountFormatter {
	return CountElement("", nil, children...)
}
func CountElement(tag string, attributes map[string]expr.Expression, children ...CountFormatter) CountFormatter {
	node := &protocol.InputCountNode{Kind: "element", Tag: &tag, Children: []protocol.InputCountNode{}}
	if tag == "" {
		node.Kind = "fragment"
		node.Tag = nil
	}
	for name, value := range maps.Clone(attributes) {
		e, err := countExpression(value)
		if err != nil {
			return CountFormatter{err: err}
		}
		if e == nil {
			return CountFormatter{err: fmt.Errorf("input: missing count attribute expression")}
		}
		if node.Attributes == nil {
			node.Attributes = map[string]protocol.Expression{}
		}
		node.Attributes[name] = *e
	}
	for _, child := range children {
		if child.err != nil {
			return CountFormatter{err: child.err}
		}
		if child.node == nil {
			return CountFormatter{err: fmt.Errorf("input: missing count child")}
		}
		node.Children = append(node.Children, *child.node)
	}
	return CountFormatter{node: node}
}
func countExpression(expression expr.Expression) (*protocol.Expression, error) {
	raw, err := expression.InputCountJSON()
	if err != nil || raw == nil {
		return nil, err
	}
	node, err := protocol.Decode[protocol.Expression]("Expression", raw)
	return &node, err
}

// Resolve builds the same count declaration and display flag for text controls
// that accept Count without the legacy ShowCount option.
func (c CountConfig) Resolve() (protocol.InputCount, bool, error) {
	return resolveCount(Props{Count: &c})
}

func resolveCount(p Props) (protocol.InputCount, bool, error) {
	wire := protocol.InputCount{}
	show := false
	apply := func(value any, legacy bool) error {
		switch v := value.(type) {
		case nil:
		case option.Value[bool]:
			show = v.Or(false)
			wire.Formatter = nil
		case bool:
			show = v
			wire.Formatter = nil
		case expr.Expression:
			formatter := CountText(v)
			if formatter.err != nil {
				return formatter.err
			}
			show = true
			wire.Formatter = formatter.node
		case CountFormatter:
			if v.err != nil {
				return v.err
			}
			if v.node == nil {
				return fmt.Errorf("input: missing count formatter")
			}
			show = true
			wire.Formatter = v.node
		case ShowCountOptions:
			if !legacy {
				return fmt.Errorf("input: count.Show requires bool or formatter")
			}
			show = true
			wire.Formatter = v.Formatter.node
			if v.Formatter.err != nil {
				return v.Formatter.err
			}
		default:
			return fmt.Errorf("input: invalid count display")
		}
		return nil
	}
	if err := apply(p.ShowCount, true); err != nil {
		return wire, false, err
	}
	if p.Count != nil {
		c := p.Count
		if n, ok := c.Max.Get(); ok {
			wire.Max = &n
		}
		var err error
		wire.Strategy, err = countExpression(c.Strategy)
		if err != nil {
			return wire, false, err
		}
		wire.ExceedFormatter, err = countExpression(c.ExceedFormatter)
		if err != nil {
			return wire, false, err
		}
		if err = apply(c.Show, false); err != nil {
			return wire, false, err
		}
	}
	// Detach the immutable tree from caller-owned containers before serialization.
	raw, err := protocol.Marshal("InputCount", wire)
	if err != nil {
		return wire, false, err
	}
	var detached protocol.InputCount
	if err = json.Unmarshal(raw, &detached); err != nil {
		return wire, false, err
	}
	return detached, show, nil
}
