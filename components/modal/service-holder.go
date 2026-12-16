package modal

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"io"
	"slices"
)

const StaticHolderID = "antgo-modal-method-global"

type methodSourceEntry struct {
	source string
	props  MethodProps
}
type methodBank struct {
	id       string
	ctx      context.Context
	global   bool
	entries  []methodSourceEntry
	seen     map[string]bool
	renderer *methodRendererState
}

func cloneMethod(p MethodProps) MethodProps { p.Props = clone(p.Props); return p }
func cloneMethodHolder(p HolderProps) HolderProps {
	p.Sources = slices.Clone(p.Sources)
	for i := range p.Sources {
		p.Sources[i] = cloneMethod(p.Sources[i])
	}
	return p
}
func methodCollection(ctx context.Context, id string, global bool) (*methodBank, error) {
	scope, e := render.FromContext(ctx)
	if e != nil {
		return nil, e
	}
	name := "modal-service-bank:" + id
	if value, ok := scope.RootContent(name); ok {
		b, ok := value.(*methodBank)
		if !ok {
			return nil, fmt.Errorf("modal method: invalid service collection")
		}
		return b, nil
	}
	b := &methodBank{id: id, global: global, seen: map[string]bool{}}
	scope.RequireRootContent(name, b)
	return b, nil
}
func (b *methodBank) add(source string, p MethodProps) {
	if !b.seen[source] {
		b.seen[source] = true
		b.entries = append(b.entries, methodSourceEntry{source, cloneMethod(p)})
	}
}
func methodHolderElement(ctx context.Context, id string, renderer *methodRendererState, bank templ.Component) (templ.Component, error) {
	scope, e := render.FromContext(ctx)
	if e != nil {
		return nil, e
	}
	theme, e := render.ThemeID(ctx)
	if e != nil {
		return nil, e
	}
	_, layout, e := render.RegionContext(ctx)
	if e != nil {
		return nil, e
	}
	wire := map[string]any{"sources": []protocol.ModalServiceItem{}}
	if renderer != nil {
		v, e := renderer.wire(ctx)
		if e != nil {
			return nil, e
		}
		wire["renderer"] = v
	}
	raw, e := protocol.Marshal("ModalServiceConfig", wire)
	if e != nil {
		return nil, e
	}
	scope.Require("modal-service")
	return methodElement("span", templ.Attributes{"id": id, "hidden": true, "data-antgo-component": "modal-service", "data-antgo-theme": theme, "data-antgo-layout": layout, "data-antgo-props": string(raw), "data-antgo-state-key": render.StateKey(id, key.Value{}), "data-antgo-reset": "false"}, bank), nil
}
func (b *methodBank) Render(ctx context.Context, w io.Writer) error {
	sourceCtx := ctx
	if !b.global {
		if b.ctx == nil {
			return fmt.Errorf("modal method: local service needs its declared Holder")
		}
		sourceCtx = b.ctx
	}
	bank := methodElement("template", templ.Attributes{"data-antgo-modal-service-sources": b.id}, templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		for index := 0; index < len(b.entries); index++ {
			if index >= 256 {
				return fmt.Errorf("modal method: finite source limit")
			}
			entry := b.entries[index]
			_, node, e := methodSource(sourceCtx, b.id, entry.source, entry.props)
			if e != nil {
				return e
			}
			if e = node.Render(sourceCtx, w); e != nil {
				return e
			}
		}
		return nil
	}))
	if b.global {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		if e = scope.ClaimID(b.id); e != nil {
			return e
		}
		node, e := methodHolderElement(ctx, b.id, b.renderer, bank)
		if e != nil {
			return e
		}
		return node.Render(ctx, w)
	}
	return bank.Render(sourceCtx, w)
}
func NewGlobalHolder() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		_, e := methodCollection(ctx, StaticHolderID, true)
		return e
	})
}
func NewHolder(props HolderProps) templ.Component {
	p := cloneMethodHolder(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		id := p.ID
		if p.Ref.ID() != "" {
			if id != "" && id != p.Ref.ID() {
				return fmt.Errorf("modal method: ID and Ref disagree")
			}
			id = p.Ref.ID()
		}
		id, e = scope.InstanceID(ctx, id, "modal-service", p.Key)
		if e != nil {
			return e
		}
		bank, e := methodCollection(ctx, id, false)
		if e != nil {
			return e
		}
		bank.ctx = ctx
		bank.renderer = p.renderer
		for _, source := range p.Sources {
			if !source.Key.IsSet() {
				return fmt.Errorf("modal method: Sources require stable keys")
			}
			name := source.Key.Canonical()
			if bank.seen[name] {
				return fmt.Errorf("modal method: duplicate finite source")
			}
			bank.add(name, source)
		}
		var body templ.Component
		if render.FragmentID(ctx) != "" {
			body = methodElement("template", templ.Attributes{"data-antgo-modal-service-sources": id}, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				for _, entry := range bank.entries {
					_, node, e := methodSource(ctx, id, entry.source, entry.props)
					if e != nil {
						return e
					}
					if e = node.Render(ctx, w); e != nil {
						return e
					}
				}
				return nil
			}))
		}
		node, e := methodHolderElement(ctx, id, p.renderer, body)
		if e != nil {
			return e
		}
		return node.Render(ctx, w)
	})
}
