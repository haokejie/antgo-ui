// Package contents binds application-owned content capabilities to a render.
package contents

import (
	"context"
	"encoding/json"
	"fmt"
	"io"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"html"
)

type registryKey struct{}

func WithRegistry(ctx context.Context, r *content.Registry) context.Context {
	return context.WithValue(ctx, registryKey{}, r)
}
func Registry(ctx context.Context) *content.Registry {
	r, _ := ctx.Value(registryKey{}).(*content.Registry)
	return r
}
func Runtime(r *content.Registry) *protocol.ContentRuntime {
	if r == nil {
		return nil
	}
	return &protocol.ContentRuntime{Names: r.Names(), Stamp: r.Stamp(), Roots: r.Roots()}
}
func Encode(n content.Node) (*protocol.ContentNode, error) {
	if !n.IsSet() {
		return nil, nil
	}
	data, err := n.MarshalJSON()
	if err != nil {
		return nil, err
	}
	v, err := protocol.Decode[protocol.ContentNode]("ContentNode", data)
	return &v, err
}
func Decode(wire *protocol.ContentNode) (content.Node, error) {
	if wire == nil {
		return content.Node{}, nil
	}
	data, err := json.Marshal(wire)
	if err != nil {
		return content.Node{}, err
	}
	var n content.Node
	err = json.Unmarshal(data, &n)
	return n, err
}
func ValidateImage(ctx context.Context, wire *protocol.ContentNode) error {
	n, err := Decode(wire)
	if err != nil {
		return err
	}
	if n.Kind() == "ref" {
		return Registry(ctx).Validate(n.Reference())
	}
	if n.Kind() == "text" {
		_, err := ImageURL(n.TextValue())
		return err
	}
	return nil
}

// ButtonLabel keeps the distinction between a search button's text, number
// and native element until Button chooses its content boundary.
type ButtonLabel struct{ Node content.Node }

func (l ButtonLabel) Render(ctx context.Context, w io.Writer) error {
	return Render(l.Node, nil).Render(ctx, w)
}
func Render(n content.Node, builtin func(string) templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := n.Validate(); err != nil {
			return err
		}
		switch n.Kind() {
		case "", "null", "bool":
			return nil
		case "text":
			_, err := io.WriteString(w, html.EscapeString(n.TextValue()))
			return err
		case "number":
			_, err := io.WriteString(w, themeengine.NumberString(n.NumberValue()))
			return err
		case "view":
			if n.Component() != nil {
				return n.Component().Render(ctx, w)
			}
			return nil
		case "ref":
			c, err := Registry(ctx).Resolve(n.Reference())
			if err != nil {
				return err
			}
			return c.Render(ctx, w)
		case "builtin":
			if builtin == nil {
				return fmt.Errorf("content: builtin requires its consumer")
			}
			c := builtin(n.TextValue())
			if c == nil {
				return fmt.Errorf("content: unknown builtin")
			}
			return c.Render(ctx, w)
		}
		return fmt.Errorf("content: invalid node")
	})
}
