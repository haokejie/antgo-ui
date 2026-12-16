package masonry

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/masonrystyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"slices"
	"strings"
)

type view struct {
	ID, Prefix, Theme, CSSVar, Hash, Base, Caller, Config, StateKey string
	Attrs                                                           templ.Attributes
	Sources                                                         templ.Component
}

func New[T any](props Props[T], _ ...templ.Component) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		ctx = templ.ClearChildren(ctx)
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "masonry", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("masonry: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "masonry", p.Key)
		if err != nil {
			return err
		}
		defaults := settings.Masonry
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		columns, gutter, err := inputs(p.Columns, p.Gutter)
		if err != nil {
			return err
		}
		rawInput := map[string]any{"gutter": gutter}
		if p.Columns != nil {
			rawInput["columns"] = columns
		}
		var encoded []protocol.ComputedValue
		if err = run(ctx, "encodeData", []any{rawInput}, &encoded); err != nil {
			return err
		}
		record := encoded[0]
		columnWire, ok := record.Object.Fields["columns"]
		if !ok {
			columnWire = protocol.ComputedValue{Kind: "undefined"}
		}
		gutterWire := record.Object.Fields["gutter"]
		items, _, err := prepareItems(ctx, p, id)
		if err != nil {
			return err
		}
		rendererColumns := make([]float64, len(p.Items))
		if p.renderer != nil && p.renderer.request != nil {
			copy(rendererColumns, p.renderer.request.Columns)
		}
		for _, item := range p.Items {
			if item.Children.IsNullish() && p.ItemRender != nil && p.renderer == nil {
				return fmt.Errorf("masonry: Go ItemRender needs NewRenderer when its measured column can change; use Item.Children for static content")
			}
		}
		states := []protocol.SemanticState{}
		for _, point := range points {
			var count float64
			if err = run(ctx, "resolveColumns", map[string]any{"columns": columnWire, "point": point}, &count); err != nil {
				return err
			}
			q := cloneProps(p)
			q.Columns = count
			state, e := semanticState(ctx, q, defaults, point)
			if e != nil {
				return e
			}
			states = append(states, state)
		}
		eventBindings, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		layoutBinding, err := control.Event(ctx, p.OnLayoutChange)
		if err != nil {
			return err
		}
		media, err := queries(resolved.Token)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if _, err = configuration.TokenConsumer(ctx, "Masonry"); err != nil {
			return err
		}
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(masonrystyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), masonrystyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		wire := map[string]any{"rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "items": items, "itemsDeclared": p.Items != nil, "columns": columnWire, "gutter": gutterWire, "fresh": p.Fresh, "semantics": states, "queries": media, "events": eventBindings, "rendererColumns": rendererColumns, "rendererResponse": p.renderer != nil && p.renderer.request != nil}
		if layoutBinding != nil {
			wire["onLayoutChange"] = layoutBinding
		}
		if p.renderer != nil {
			r, e := p.renderer.wire(ctx)
			if e != nil {
				return e
			}
			wire["renderer"] = r
		}
		var initial ssrLayout
		if err = run(ctx, "prepareSSR", map[string]any{"id": id, "config": wire}, &initial); err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, initial.CSS); err != nil {
			return err
		}
		payload, err := protocol.Marshal("MasonryConfig", wire)
		if err != nil {
			return err
		}
		sources := []templ.Component{}
		for i, item := range p.Items {
			index := i
			row := item
			sourceRole := Role{Owner: id, Key: item.Key, Index: i, Part: "children"}
			if !sourceRole.Key.IsSet() {
				sourceRole.Key = key.Int(int64(i))
			}
			body := templ.ComponentFunc(func(childCtx context.Context, writer io.Writer) error {
				node := row.Children
				role := sourceRole
				if node.IsNullish() && p.ItemRender != nil {
					role.Part = "render"
					node = p.ItemRender(ItemInfo[T]{Item: row, Index: index, Column: rendererColumns[index]})
				}
				return contents.Render(node, nil).Render(context.WithValue(childCtx, roleKey{}, role), writer)
			})
			sources = append(sources, sourceTemplate(id, index, body))
		}
		base := templ.Classes(prefix, defaults.Class, p.RootClass, p.Class, templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		if slices.Contains(strings.Fields(base), prefix+"-css-var") {
			attrs["data-antgo-masonry-vars"] = true
		}
		scope.Require("masonry")
		return template(view{ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Hash: hash, Base: base, Caller: templ.Classes(defaults.Class, p.RootClass, p.Class).String(), Config: string(payload), StateKey: render.StateKey(p.ID, p.Key), Attrs: attrs, Sources: render.Group(sources...)}).Render(ctx, w)
	})
}
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err == nil {
			scope.Require("masonry-static")
		}
		return err
	})
}
