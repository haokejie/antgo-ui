package message

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"io"
)

func renderRole(owner string, p Args, part string, node content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = render.WithIDNamespace(ctx, ContentOwner(owner, p.Key)+"-"+part)
		return contents.Render(node, nil).Render(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{owner, p.Key, part}), w)
	})
}
func contentWire(node content.Node, prepared bool) (*protocol.ContentNode, error) {
	if err := node.Validate(); err != nil {
		return nil, err
	}
	if node.Kind() == "view" || node.Kind() == "ref" || node.Kind() == "builtin" {
		if !prepared {
			return nil, fmt.Errorf("message: Go content needs Holder.Sources/OpenSource or NewRenderer")
		}
		yes := true
		return &protocol.ContentNode{Kind: "bool", Boolean: &yes}, nil
	}
	return contents.Encode(node)
}

type boolOption struct{ value option.Value[bool] }

func prepareArgs(ctx context.Context, p Args, holder HolderProps, defaults *config.MessageConfig, prepared bool) (map[string]any, map[string]content.Node, error) {
	p = cloneArgs(p)
	out := map[string]any{"className": p.Class, "role": "alert", "attrs": map[string]string{}}
	k, err := keyWire(p.Key)
	if err != nil {
		return nil, nil, err
	}
	if k != nil {
		out["key"] = k
	}
	if p.Type != "" {
		if p.Type != SuccessType && p.Type != InfoType && p.Type != WarningType && p.Type != ErrorType && p.Type != LoadingType {
			return nil, nil, fmt.Errorf("message: invalid type %q", p.Type)
		}
		out["type"] = p.Type
	}
	if p.Role != "" {
		if p.Role != "alert" && p.Role != "status" {
			return nil, nil, fmt.Errorf("message: Role must be alert or status")
		}
		out["role"] = p.Role
	}
	d, err := duration(p.Duration, false)
	if err != nil {
		return nil, nil, err
	}
	if d != nil {
		out["duration"] = d
	}
	if p.PauseOnHover.IsNull() {
		return nil, nil, fmt.Errorf("message: PauseOnHover cannot be null")
	}
	if v, ok := p.PauseOnHover.Get(); ok {
		out["pauseOnHover"] = v
	}
	out["attrs"], err = attrs(p.Attrs)
	if err != nil {
		return nil, nil, err
	}
	roles := map[string]content.Node{"content": p.Content, "icon": p.Icon}
	for role, node := range roles {
		v, e := contentWire(node, prepared)
		if e != nil {
			return nil, nil, e
		}
		if v != nil {
			out[role] = v
		}
	}
	if v, e := control.Event(ctx, p.OnClick); e != nil {
		return nil, nil, e
	} else if v != nil {
		out["onClick"] = v
	}
	if v, e := control.Event(ctx, p.OnClose); e != nil {
		return nil, nil, e
	} else if v != nil {
		out["onClose"] = v
	}
	out["semantics"], err = argsSemantic(p)
	if err != nil {
		return nil, nil, err
	}
	return out, roles, nil
}
func prepareSource(ctx context.Context, owner string, p Args, holder HolderProps, defaults *config.MessageConfig) (map[string]any, templ.Component, error) {
	wire, roles, err := prepareArgs(ctx, p, holder, defaults, true)
	if err != nil {
		return nil, nil, err
	}
	if !p.Key.IsSet() {
		return nil, nil, fmt.Errorf("message: Sources require a stable key")
	}
	children := []templ.Component{}
	for _, part := range []string{"content", "icon"} {
		node := roles[part]
		if node.IsNullish() {
			continue
		}
		if part == "icon" && !node.Renderable() {
			continue
		}
		children = append(children, roleTemplate(part, renderRole(owner, p, part, node)))
	}
	return wire, sourceTemplate(p.Key.Canonical(), render.Group(children...)), nil
}
