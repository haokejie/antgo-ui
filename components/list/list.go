package list

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/liststyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"slices"
	"strconv"
)

type view struct {
	ID, Prefix, Theme, CSSVar, Hash, Base, Caller, Config, StateKey string
	Attrs                                                           templ.Attributes
	Body                                                            templ.Component
}

func New[T any](props Props[T], children ...templ.Component) templ.Component {
	frozen := cloneProps(props)
	children = slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		ctx, nodes := render.Children(ctx, children)
		actualChildren := []templ.Component{}
		for _, node := range nodes {
			if node != nil && !isNop(node) {
				actualChildren = append(actualChildren, node)
			}
		}
		hasChildren := len(actualChildren) > 0
		if len(actualChildren) == 1 {
			if scalar, ok := actualChildren[0].(valueChild); ok {
				hasChildren = scalar.node.Truthy()
			}
		}
		if p.ItemLayout != "" && p.ItemLayout != Horizontal && p.ItemLayout != Vertical {
			return fmt.Errorf("list: invalid ItemLayout")
		}
		if p.Size != "" && p.Size != Small && p.Size != Default && p.Size != Large {
			return fmt.Errorf("list: invalid Size")
		}
		if p.Split.IsNull() {
			return fmt.Errorf("list: null Split")
		}
		for _, n := range []content.Node{p.Header, p.Footer, p.LoadMore, p.Extra} {
			if err := n.Validate(); err != nil {
				return err
			}
		}
		if p.Locale != nil {
			if err := p.Locale.EmptyText.Validate(); err != nil {
				return err
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		resolved, err := configuration.CurrentStyle(ctx)
		if err != nil {
			return err
		}
		if p.Size == "" {
			size, e := configuration.DeclaredSize(ctx)
			if e != nil {
				return e
			}
			if size == config.Small {
				p.Size = Small
			} else if size == config.Large {
				p.Size = Large
			}
		}
		prefix, err := config.Prefix(ctx, "list", p.PrefixCls)
		if err != nil {
			return err
		}
		id, attrs, err := nativeIdentity(ctx, p.ID, p.Ref, p.Key, p.Attrs, "list")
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
		if _, err = configuration.TokenConsumer(ctx, "List"); err != nil {
			return err
		}
		defaults := settings.List
		rootStyle := maps.Clone(p.Style)
		caller := join(p.Class, p.RootClass)
		if defaults != nil {
			rootStyle = semanticstyles.MergeStyle(defaults.Style, p.Style)
			caller = join(defaults.Class, caller)
		}
		columns, err := gridColumns(p.Grid)
		if err != nil {
			return err
		}
		media, err := queries(resolved.Token)
		if err != nil {
			return err
		}
		spinProps, isLoading, err := loading(p.Loading)
		if err != nil {
			return err
		}
		spinProps.HasChildren = option.Some(true)
		paginationCurrent, paginationSize := 1.0, 10.0
		position := Bottom
		propsWire := map[string]any{}
		var current, pageSize *float64
		var currentBinding, pageSizeBinding *protocol.ValueBinding
		if p.Pagination != nil {
			q := p.Pagination.Props
			if p.Pagination.Position != "" {
				position = p.Pagination.Position
			}
			if position != Top && position != Bottom && position != Both {
				return fmt.Errorf("list: invalid pagination position")
			}
			if q.DefaultCurrent.IsNull() || q.DefaultPageSize.IsNull() || p.Pagination.Total.IsNull() {
				return fmt.Errorf("list: null pagination default or total")
			}
			if n, ok := q.DefaultCurrent.Get(); ok && n != 0 {
				paginationCurrent = n
			}
			if n, ok := q.DefaultPageSize.Get(); ok && n != 0 {
				paginationSize = n
			}
			if !finite(paginationCurrent) || !finite(paginationSize) {
				return fmt.Errorf("list: nonfinite pagination defaults")
			}
			current, currentBinding, err = binding(ctx, q.Current, q.Bind)
			if err != nil {
				return err
			}
			pageSize, pageSizeBinding, err = binding(ctx, q.PageSize, q.PageSizeBind)
			if err != nil {
				return err
			}
			if current != nil {
				propsWire["current"] = *current
			}
			if pageSize != nil {
				propsWire["pageSize"] = *pageSize
			}
			if n, ok := p.Pagination.Total.Get(); ok {
				if !finite(n) {
					return fmt.Errorf("list: nonfinite total")
				}
				propsWire["total"] = n
			} else if q.Total != 0 {
				if !finite(q.Total) {
					return fmt.Errorf("list: nonfinite total")
				}
				propsWire["total"] = q.Total
			}
			propsWire["position"] = string(position)
			if p.renderer != nil && p.renderer.request != nil {
				paginationCurrent = p.renderer.request.Current
				paginationSize = p.renderer.request.PageSize
				// Bound values live in the browser model. A renderer request carries
				// their current values; Go declarations still hold the initial values.
				if q.Bind.IsSet() {
					value := paginationCurrent
					current = &value
					propsWire["current"] = value
				}
				if q.PageSizeBind.IsSet() {
					value := paginationSize
					pageSize = &value
					propsWire["pageSize"] = value
				}
			}
			if (p.RenderItem != nil || q.ItemRender != nil || q.ShowTotal != nil) && p.renderer == nil && (!q.Current.IsSet() || !q.PageSize.IsSet() || q.Bind.IsSet() || q.PageSizeBind.IsSet()) {
				return fmt.Errorf("list: local or bound Go render callbacks require NewRenderer; fixed Current and PageSize can be refreshed with Region")
			}
		}
		var paginationInput any = false
		if p.Pagination != nil {
			paginationInput = propsWire
		}
		input := map[string]any{"length": len(p.DataSource), "pagination": paginationInput, "paginationCurrent": paginationCurrent, "paginationSize": paginationSize, "style": semanticstyles.OrderedStyle("root", rootStyle), "loading": isLoading}
		if p.Grid != nil {
			input["grid"] = columns
		}
		texts, textOnly := any(p.DataSource).([]string)
		textOnly = textOnly && p.RenderItem == nil && p.Grid == nil && p.renderer == nil
		mode, err := render.ResolveMode(p.RenderMode, settings.RenderMode, render.BrowserIf(textOnly))
		if err != nil {
			return fmt.Errorf("list: %w (Browser expects []string without RenderItem, Grid or Renderer)", err)
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["data-antgo-render-mode"] = string(mode)
		var plan listPlan
		if mode == rendering.Browser && p.Pagination == nil && len(texts) > 0 {
			plan.Current, plan.PageSize = 1, 10
			plan.Styles = []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", rootStyle), semanticstyles.OrderedStyle("column", nil)}
		} else {
			plan, err = evaluate(ctx, input)
			if err != nil {
				return err
			}
		}
		if !finite(plan.Current) || !finite(plan.PageSize) {
			return fmt.Errorf("list: native pagination produced a nonfinite result")
		}
		states := []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: plan.Styles}}
		css, err := semanticstyles.OwnedCSSPriority(id, states, 8)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		if css := initialGridCSS(id, columns, media); css != "" {
			if err = scope.RegisterStyle(semanticstyles.ID(id+"-grid-initial"), id, css); err != nil {
				return err
			}
		}
		hash := resolved.Hash
		zero := resolved.ZeroRuntime
		if !zero && render.FragmentID(ctx) == "" {
			if err = liststyles.Register(scope.RequireSharedStyle, prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls, theme, resolved.Token); err != nil {
				return err
			}
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		warnings := []protocol.DevWarning{}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warnings = append(warnings, devwarning.Add(ctx, "List", "deprecated", "The `List` component is deprecated and will be removed in the next major version. If you're using version 6.6.0 or later, please use `Listy` instead.", strict)...)
		base := join(prefix, caller)
		if p.ItemLayout == Vertical {
			base = join(base, prefix+"-vertical")
		}
		if p.Size == Small {
			base = join(base, prefix+"-sm")
		} else if p.Size == Large {
			base = join(base, prefix+"-lg")
		}
		if p.Split.Or(true) {
			base = join(base, prefix+"-split")
		}
		if p.Bordered {
			base = join(base, prefix+"-bordered")
		}
		if isLoading {
			base = join(base, prefix+"-loading")
		}
		if p.Grid != nil {
			base = join(base, prefix+"-grid")
		}
		if p.LoadMore.Truthy() || p.Pagination != nil || p.Footer.Renderable() {
			base = join(base, prefix+"-something-after-last-item")
		}
		if settings.Direction == config.RTL {
			base = join(base, prefix+"-rtl")
		}
		v := view{ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Hash: hash, Base: base, Caller: caller, Attrs: attrs, StateKey: render.StateKey(p.ID, p.Key)}
		ctx = withList(ctx, p.Grid != nil, p.ItemLayout)
		var dataBody templ.Component = templ.NopComponent
		if isLoading {
			dataBody = tag("div", templ.Attributes{"data-antgo-semantic-part": "loading", "data-antgo-semantic-part-owner": id})
		}
		if textOnly && len(texts) > 0 && (mode == rendering.Browser || len(plan.Indices) == 0) {
			dataBody = tag("ul", templ.Attributes{"class": join(prefix+"-items", prefix+"-container", "antgo-list-container", settings.CSSVar.Key), "data-antgo-list-container": id})
		} else if len(plan.Indices) > 0 {
			items := []templ.Component{}
			for index, source := range plan.Indices {
				if source < 0 || source >= len(p.DataSource) {
					return fmt.Errorf("list: invalid native source index")
				}
				if p.RenderItem == nil {
					if textOnly {
						body := contents.Render(content.Text(texts[source]), nil)
						items = append(items, tag("li", templ.Attributes{"class": prefix + "-item"}, body))
					}
					if p.Grid != nil {
						items = append(items, tag("div", templ.Attributes{"data-antgo-list-column": strconv.Itoa(index), "data-antgo-list-owner": id, "data-antgo-semantic-part": "column", "data-antgo-semantic-part-owner": id}))
					}
					continue
				}
				item := p.DataSource[source]
				k, e := keyOf(p.RowKey, item, index)
				if e != nil {
					return e
				}
				callback := p.RenderItem
				var body templ.Component = templ.ComponentFunc(func(childCtx context.Context, writer io.Writer) error {
					component := callback(item, index)
					if component == nil {
						return nil
					}
					return component.Render(context.WithValue(childCtx, roleKey{}, Role{Owner: id, Key: k, Index: index, Part: "item"}), writer)
				})
				if p.Grid != nil {
					body = tag("div", templ.Attributes{"data-antgo-list-column": strconv.Itoa(index), "data-antgo-list-owner": id, "data-antgo-semantic-part": "column", "data-antgo-semantic-part-owner": id}, body)
				}
				items = append(items, body)
			}
			if p.Grid != nil {
				dataBody = grid.Row(grid.RowProps{ID: id + "-grid", Class: join(prefix+"-container", "antgo-list-container", settings.CSSVar.Key), Gutter: p.Grid.Gutter}, items...)
			} else {
				dataBody = tag("ul", templ.Attributes{"class": join(prefix+"-items", prefix+"-container", "antgo-list-container", settings.CSSVar.Key), "data-antgo-list-container": id}, items...)
			}
		} else if !hasChildren && !isLoading {
			emptyNode := content.Node{}
			if p.Locale != nil && p.Locale.EmptyText.Truthy() {
				emptyNode = p.Locale.EmptyText
			}
			emptyNode, err = configuration.EmptyContent(ctx, "List", emptyNode)
			if err != nil {
				return err
			}
			var body templ.Component = empty.New(empty.Props{Image: empty.PresentedImageSimple()})
			if emptyNode.IsSet() {
				body = contents.Render(emptyNode, nil)
			}
			dataBody = tag("div", templ.Attributes{"class": prefix + "-empty-text"}, body)
		}
		spinProps.Body = content.View(render.Group(dataBody, render.Group(nodes...)))
		if spinProps.ID == "" && spinProps.Ref.ID() == "" {
			spinProps.ID = id + "-spin"
		}
		body := []templ.Component{}
		paginatorIDs := []string{}
		pager := func(role string) (templ.Component, error) {
			if p.Pagination == nil {
				return templ.NopComponent, nil
			}
			q := pagination.CloneProps(p.Pagination.Props)
			if position == Both && (q.ID != "" || q.Ref.ID() != "") {
				return nil, fmt.Errorf("list: two pagination positions require independent generated identities")
			}
			if q.ID == "" {
				q.ID = q.Ref.ID()
			}
			if q.ID == "" {
				q.ID = id + "-pagination-" + role
			}
			q.Ref = pagination.Ref{}
			q.DefaultCurrent = option.Value[float64]{}
			q.DefaultPageSize = option.Value[float64]{}
			q.Current = option.Some(plan.Current)
			q.PageSize = option.Some(plan.PageSize)
			q.Bind = state.Binding[float64]{}
			q.PageSizeBind = state.Binding[float64]{}
			q.Total = plan.Total
			if q.Align == "" {
				q.Align = pagination.End
			}
			paginatorIDs = append(paginatorIDs, q.ID)
			child := pagination.New(q)
			pager := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				return child.Render(control.WithListPager(ctx, q.ID), w)
			})
			return tag("div", templ.Attributes{"class": prefix + "-pagination", "data-antgo-list-pagination": role, "data-antgo-list-owner": id}, pager), nil
		}
		if p.Pagination != nil && (position == Top || position == Both) {
			q, e := pager("top")
			if e != nil {
				return e
			}
			body = append(body, q)
		}
		if p.Header.Renderable() {
			body = append(body, tag("div", templ.Attributes{"class": prefix + "-header"}, contents.Render(p.Header, nil)))
		}
		body = append(body, spin.New(spinProps))
		if p.Footer.Renderable() {
			body = append(body, tag("div", templ.Attributes{"class": prefix + "-footer"}, contents.Render(p.Footer, nil)))
		}
		if p.LoadMore.Truthy() {
			body = append(body, contents.Render(p.LoadMore, nil))
		} else if p.Pagination != nil && (position == Bottom || position == Both) {
			q, e := pager("bottom")
			if e != nil {
				return e
			}
			body = append(body, q)
		}
		wire := map[string]any{"rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "length": len(p.DataSource), "grid": p.Grid != nil, "columns": columns, "queries": media, "style": semanticstyles.OrderedStyle("root", rootStyle), "events": events, "warnings": warnings, "pagination": p.Pagination != nil, "position": string(position), "defaultCurrent": paginationCurrent, "defaultPageSize": paginationSize, "paginationProps": propsWire, "paginators": paginatorIDs, "rendererResponse": p.renderer != nil && p.renderer.request != nil, "loadingPlaceholder": isLoading && len(plan.Indices) == 0}
		if textOnly && len(texts) > 0 && (mode == rendering.Browser || p.Pagination != nil) {
			wire["textItems"] = texts
		}
		if current != nil {
			wire["current"] = *current
		}
		if pageSize != nil {
			wire["pageSize"] = *pageSize
		}
		if currentBinding != nil {
			wire["currentBinding"] = currentBinding
		}
		if pageSizeBinding != nil {
			wire["pageSizeBinding"] = pageSizeBinding
		}
		if p.renderer != nil {
			r, e := p.renderer.wire(ctx)
			if e != nil {
				return e
			}
			wire["renderer"] = r
		}
		encoded, err := protocol.Marshal("ListConfig", wire)
		if err != nil {
			return err
		}
		v.Config = string(encoded)
		v.Body = render.Group(body...)
		if p.Extra.IsSet() {
			switch p.Extra.Kind() {
			case "text":
				v.Attrs["extra"] = p.Extra.TextValue()
			case "number":
				v.Attrs["extra"] = p.Extra.NumberValue()
			case "view", "ref", "builtin":
				v.Attrs["extra"] = "[object Object]"
			}
		}
		delete(v.Attrs, "id")
		scope.Require("list")
		return rootTemplate(v).Render(ctx, w)
	})
}
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err == nil {
			scope.Require("list-static")
		}
		return err
	})
}
