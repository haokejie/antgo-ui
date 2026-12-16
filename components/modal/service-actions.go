package modal

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"io"
)

type methodAction struct {
	ref                        Ref
	props                      MethodProps
	source                     string
	static, sourceOnly, update bool
	destroy, all               bool
	keys                       []key.Value
	scoped                     bool
}

func methodOpen(ref Ref, p MethodProps, kind MethodType, static bool) event.Command {
	p = cloneMethod(p)
	p.static = static
	if kind != "" {
		p.Type = kind
	}
	if !p.Key.IsSet() {
		p.Key = key.String("antgo-modal-" + rand.Text())
	}
	return event.Send(methodAction{ref: ref, props: p, source: "decl-" + rand.Text(), static: static})
}
func Info(p MethodProps) event.Command            { return methodOpen(Ref{}, p, InfoType, true) }
func Success(p MethodProps) event.Command         { return methodOpen(Ref{}, p, SuccessType, true) }
func Error(p MethodProps) event.Command           { return methodOpen(Ref{}, p, ErrorType, true) }
func Warning(p MethodProps) event.Command         { return methodOpen(Ref{}, p, WarningType, true) }
func Confirm(p MethodProps) event.Command         { return methodOpen(Ref{}, p, ConfirmType, true) }
func (r Ref) Info(p MethodProps) event.Command    { return methodOpen(r, p, InfoType, false) }
func (r Ref) Success(p MethodProps) event.Command { return methodOpen(r, p, SuccessType, false) }
func (r Ref) Error(p MethodProps) event.Command   { return methodOpen(r, p, ErrorType, false) }
func (r Ref) Warning(p MethodProps) event.Command { return methodOpen(r, p, WarningType, false) }
func (r Ref) Confirm(p MethodProps) event.Command { return methodOpen(r, p, ConfirmType, false) }
func (r Ref) OpenSource(k key.Value) event.Command {
	return event.Send(methodAction{ref: r, source: k.Canonical(), sourceOnly: true})
}
func (r Ref) Update(k key.Value, p MethodProps) event.Command {
	p.Key = k
	return event.Send(methodAction{ref: r, props: cloneMethod(p), source: "decl-" + rand.Text(), update: true})
}
func (r Ref) Destroy(keys ...key.Value) event.Command {
	return event.Send(methodAction{ref: r, destroy: true, keys: append([]key.Value{}, keys...)})
}
func DestroyAll() event.Command {
	return event.Send(methodAction{static: true, destroy: true, all: true})
}
func Destroy(keys ...key.Value) event.Command {
	return event.Send(methodAction{static: true, destroy: true, keys: append([]key.Value{}, keys...)})
}
func (a methodAction) JSON(ctx context.Context) (json.RawMessage, error) {
	id := a.ref.ID()
	if a.static {
		id = StaticHolderID
	}
	if id == "" {
		return nil, fmt.Errorf("modal method: zero Ref")
	}
	if a.static {
		if _, e := methodCollection(ctx, id, true); e != nil {
			return nil, e
		}
	}
	data := map[string]any{}
	kind := "modal.service.open"
	if a.update {
		data["update"] = true
	}
	if a.destroy {
		kind = "modal.service.destroy"
		if a.all {
			data["all"] = true
		}
		if len(a.keys) > 1 {
			return nil, fmt.Errorf("modal method: Destroy accepts at most one key")
		}
		if len(a.keys) == 1 {
			k, e := methodKeyWire(a.keys[0])
			if e != nil || k == nil {
				return nil, fmt.Errorf("modal method: Destroy requires a safe key")
			}
			data["key"] = k
		}
	} else if a.sourceOnly {
		if a.source == "" {
			return nil, fmt.Errorf("modal method: OpenSource requires a key")
		}
		data["source"] = a.source
	} else {
		app, e := render.ApplicationFrom(ctx)
		if e != nil || app.FragmentThemes == nil {
			if render.FragmentID(ctx) != "" {
				return nil, fmt.Errorf("modal method: fragment actions require Holder.Sources/OpenSource or MethodRenderer")
			}
			bank, e := methodCollection(ctx, id, a.static)
			if e != nil {
				return nil, e
			}
			bank.add(a.source, a.props)
			data["source"] = a.source
		} else {
			if a.static {
				ctx, e = render.RootContext(ctx)
				if e != nil {
					return nil, e
				}
			} else if !a.scoped {
				return nil, fmt.Errorf("modal method: dynamic local content requires MethodRenderer or Holder.Sources/OpenSource")
			}
			var item any
			child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				wire, node, e := methodSource(ctx, id, a.source, a.props)
				if e != nil {
					return e
				}
				item = wire
				return node.Render(ctx, w)
			})
			prepared, e := render.PrepareContent(ctx, MethodContentOwner(id, a.props.Key), a.source, child)
			if e != nil {
				return nil, e
			}
			data["item"] = item
			data["prepared"] = prepared
		}
	}
	return event.NewCommand(kind, id, data).JSON(ctx)
}
