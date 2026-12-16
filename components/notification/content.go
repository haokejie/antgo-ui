package notification

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"strings"
)

func renderRole(owner string, p Args, part string, n content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = render.WithIDNamespace(ctx, ContentOwner(owner, p.Key)+"-"+part)
		return contents.Render(n, nil).Render(context.WithValue(ctx, roleKey{}, Role{owner, p.Key, part}), w)
	})
}
func contentWire(n content.Node, prepared bool) (*protocol.ContentNode, error) {
	if err := n.Validate(); err != nil {
		return nil, err
	}
	if n.Kind() == "view" || n.Kind() == "ref" || n.Kind() == "builtin" {
		if !prepared {
			return nil, fmt.Errorf("notification: Go content needs Holder.Sources/OpenSource or NewRenderer")
		}
		yes := true
		return &protocol.ContentNode{Kind: "bool", Boolean: &yes}, nil
	}
	return contents.Encode(n)
}
func closable(p Args, holder HolderProps, defaults *config.NotificationConfig) (bool, content.Node, templ.Attributes, any, error) {
	icon := defaults.CloseIcon
	if holder.CloseIcon.IsSet() {
		icon = holder.CloseIcon
	}
	if p.CloseIcon.IsSet() {
		icon = p.CloseIcon
	}
	enabled := true
	raw := holder.Closable
	if p.Closable != nil {
		raw = p.Closable
	}
	attributes := templ.Attributes{}
	var callback any
	var object *ClosableConfig
	switch v := raw.(type) {
	case nil:
	case bool:
		enabled = v
	case content.Node:
		if v.Kind() != "null" {
			return false, icon, nil, nil, fmt.Errorf("notification: Closable content must be null")
		}
		enabled = false
	case ClosableConfig:
		object = &v
	case *ClosableConfig:
		object = v
	default:
		return false, icon, nil, nil, fmt.Errorf("notification: invalid Closable")
	}
	if object != nil {
		if object.Enabled.IsNull() {
			return false, icon, nil, nil, fmt.Errorf("notification: Closable.Enabled cannot be null")
		}
		enabled = object.Enabled.Or(true)
		if object.CloseIcon.IsSet() {
			icon = object.CloseIcon
		}
		attributes = object.Attrs
		if p.Closable != nil {
			callback = object.OnClose
		}
	}
	if icon.Kind() == "null" || (icon.Kind() == "bool" && !icon.BoolValue()) {
		enabled = false
	} else if !icon.Renderable() {
		icon = content.Node{}
	}
	return enabled, icon, attributes, callback, nil
}
func prepareArgs(ctx context.Context, p Args, holder HolderProps, defaults *config.NotificationConfig, prepared bool) (map[string]any, map[string]content.Node, error) {
	p = cloneArgs(p)
	out := map[string]any{"className": p.Class, "role": "alert", "attrs": map[string]string{}, "closeAttrs": map[string]string{}}
	k, err := keyWire(p.Key)
	if err != nil {
		return nil, nil, err
	}
	if k != nil {
		out["key"] = k
	}
	if p.Type != "" {
		if p.Type != SuccessType && p.Type != InfoType && p.Type != WarningType && p.Type != ErrorType {
			return nil, nil, fmt.Errorf("notification: invalid type %q", p.Type)
		}
		out["type"] = p.Type
	}
	if p.Role != "" {
		if p.Role != "alert" && p.Role != "status" {
			return nil, nil, fmt.Errorf("notification: Role must be alert or status")
		}
		out["role"] = p.Role
	}
	if p.Placement != "" {
		if _, err = placement(p.Placement); err != nil {
			return nil, nil, err
		}
		out["placement"] = p.Placement
	}
	d, err := duration(p.Duration, false)
	if err != nil {
		return nil, nil, err
	}
	if d != nil {
		out["duration"] = d
	}
	for name, v := range map[string]optionBool{"showProgress": {p.ShowProgress}, "pauseOnHover": {p.PauseOnHover}} {
		if v.value.IsNull() {
			return nil, nil, fmt.Errorf("notification: %s cannot be null", name)
		}
		if flag, ok := v.value.Get(); ok {
			out[name] = flag
		}
	}
	out["attrs"], err = attrs(p.Attrs)
	if err != nil {
		return nil, nil, err
	}
	title := p.Title
	if title.IsNullish() {
		title = p.Message
	}
	if !title.Renderable() {
		title = content.Null()
	}
	actions := p.Actions
	if actions.IsNullish() {
		actions = p.Btn
	}
	enabled, closeIcon, closeAttrs, callback, err := closable(p, holder, defaults)
	if err != nil {
		return nil, nil, err
	}
	out["closable"] = enabled
	ariaOnly := templ.Attributes{}
	for name, v := range closeAttrs {
		if name == "role" || strings.HasPrefix(name, "aria-") {
			ariaOnly[name] = v
		}
	}
	out["closeAttrs"], err = attrs(ariaOnly)
	if err != nil {
		return nil, nil, err
	}
	roles := map[string]content.Node{"title": title, "description": p.Description, "actions": actions, "icon": p.Icon, "closeIcon": closeIcon}
	for role, node := range roles {
		wire, e := contentWire(node, prepared)
		if e != nil {
			return nil, nil, e
		}
		if wire != nil {
			out[role] = wire
		}
	}
	for name, binding := range map[string]event.Binding[struct{}]{"onClick": p.OnClick, "onClose": p.OnClose} {
		v, e := control.Event(ctx, binding)
		if e != nil {
			return nil, nil, e
		}
		if v != nil {
			out[name] = v
		}
	}
	if b, ok := callback.(event.Binding[struct{}]); ok {
		v, e := control.Event(ctx, b)
		if e != nil {
			return nil, nil, e
		}
		if v != nil {
			out["onClosableClose"] = v
		}
	}
	out["semantics"], err = argsSemantic(p)
	if err != nil {
		return nil, nil, err
	}
	return out, roles, nil
}

type optionBool struct{ value option.Value[bool] }

func prepareSource(ctx context.Context, owner string, p Args, holder HolderProps, defaults *config.NotificationConfig) (map[string]any, templ.Component, error) {
	wire, roles, err := prepareArgs(ctx, p, holder, defaults, true)
	if err != nil {
		return nil, nil, err
	}
	if !p.Key.IsSet() {
		return nil, nil, fmt.Errorf("notification: Sources require a stable key")
	}
	children := []templ.Component{}
	for _, part := range []string{"title", "description", "icon", "actions", "closeIcon"} {
		node := roles[part]
		if node.IsNullish() {
			continue
		}
		if part == "actions" && !node.Renderable() {
			continue
		}
		if part == "icon" && !node.Renderable() {
			continue
		}
		children = append(children, roleTemplate(part, renderRole(owner, p, part, node)))
	}
	return wire, sourceTemplate(p.Key.Canonical(), render.Group(children...)), nil
}
