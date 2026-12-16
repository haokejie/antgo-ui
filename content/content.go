// Package content describes optional scalar, Go/templ and registered content.
package content

import (
	"encoding/json"
	"fmt"
	"math"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// Node preserves undefined, null, boolean, text, number and element presence.
// A View is local Go content; use a Registry Ref in a serialized Provider.
type Node struct {
	kind    string
	text    string
	number  float64
	boolean bool
	ref     Ref
	view    templ.Component
}

func Null() Node                      { return Node{kind: "null"} }
func Bool(value bool) Node            { return Node{kind: "bool", boolean: value} }
func Text(value string) Node          { return Node{kind: "text", text: value} }
func Number(value float64) Node       { return Node{kind: "number", number: value} }
func View(value templ.Component) Node { return Node{kind: "view", view: value} }
func Use(ref Ref) Node                { return Node{kind: "ref", ref: ref} }

// Builtin names a consumer-owned built-in element, without a global renderer table.
func Builtin(name string) Node            { return Node{kind: "builtin", text: name} }
func (n Node) Kind() string               { return n.kind }
func (n Node) IsSet() bool                { return n.kind != "" }
func (n Node) IsNullish() bool            { return n.kind == "" || n.kind == "null" }
func (n Node) TextValue() string          { return n.text }
func (n Node) NumberValue() float64       { return n.number }
func (n Node) BoolValue() bool            { return n.boolean }
func (n Node) Reference() Ref             { return n.ref }
func (n Node) Component() templ.Component { return n.view }

// Renderable follows the pinned React utility, not truthiness or rendered HTML.
func (n Node) Renderable() bool {
	return n.kind != "" && n.kind != "null" && !(n.kind == "bool" && !n.boolean) && !(n.kind == "text" && n.text == "")
}

// Truthy preserves JavaScript's scalar truthiness separately from renderability:
// numeric zero renders text but is false in a usage condition.
func (n Node) Truthy() bool {
	switch n.kind {
	case "", "null":
		return false
	case "bool":
		return n.boolean
	case "text":
		return n.text != ""
	case "number":
		return n.number != 0 && !math.IsNaN(n.number)
	default:
		return true
	}
}
func (n Node) Validate() error {
	switch n.kind {
	case "", "null", "bool", "text", "view":
		return nil
	case "number":
		if math.IsNaN(n.number) || math.IsInf(n.number, 0) || math.Abs(n.number) > 9007199254740991 {
			return fmt.Errorf("content: number must be finite and safe")
		}
		return nil
	case "ref":
		return n.ref.Validate()
	case "builtin":
		if n.text == "empty.default" || n.text == "empty.simple" {
			return nil
		}
	}
	return fmt.Errorf("content: unsupported kind or builtin %q", n.kind)
}
func (n Node) MarshalJSON() ([]byte, error) {
	if err := n.Validate(); err != nil {
		return nil, err
	}
	if n.kind == "view" {
		return nil, fmt.Errorf("content: a Provider Go view requires a registered Ref")
	}
	kind := n.kind
	if kind == "" {
		kind = "undefined"
	}
	wire := protocol.ContentNode{Kind: kind}
	switch n.kind {
	case "bool":
		wire.Boolean = &n.boolean
	case "text", "builtin":
		wire.Text = &n.text
	case "number":
		wire.Number = &n.number
	case "ref":
		wire.Ref = &protocol.ContentRef{Name: n.ref.Name, Registry: n.ref.Registry}
	}
	return protocol.Marshal("ContentNode", wire)
}
func (n *Node) UnmarshalJSON(data []byte) error {
	wire, err := protocol.Decode[protocol.ContentNode]("ContentNode", data)
	if err != nil {
		return err
	}
	next := Node{kind: wire.Kind}
	used := 0
	if wire.Text != nil {
		used++
		next.text = *wire.Text
	}
	if wire.Number != nil {
		used++
		next.number = *wire.Number
	}
	if wire.Boolean != nil {
		used++
		next.boolean = *wire.Boolean
	}
	if wire.Ref != nil {
		used++
		next.ref = Ref{Name: wire.Ref.Name, Registry: wire.Ref.Registry}
	}
	switch wire.Kind {
	case "undefined", "null":
		if used != 0 {
			return fmt.Errorf("content: unexpected value")
		}
		if wire.Kind == "undefined" {
			next.kind = ""
		}
	case "text", "builtin":
		if used != 1 || wire.Text == nil {
			return fmt.Errorf("content: missing text")
		}
	case "number":
		if used != 1 || wire.Number == nil {
			return fmt.Errorf("content: missing number")
		}
	case "bool":
		if used != 1 || wire.Boolean == nil {
			return fmt.Errorf("content: missing boolean")
		}
	case "ref":
		if used != 1 || wire.Ref == nil {
			return fmt.Errorf("content: missing reference")
		}
	default:
		return fmt.Errorf("content: invalid kind")
	}
	if err = next.Validate(); err != nil {
		return err
	}
	*n = next
	return nil
}

// Snapshot produces an independent descriptive node; local view identity is retained.
func (n Node) Snapshot() Node { return n }

var _ json.Marshaler = Node{}
