package table

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/tablestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"io"
	"maps"
	"strings"
)

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("table-static")
		}
		return e
	})
}
func shortKey(raw []byte) string { h := sha256.Sum256(raw); return hex.EncodeToString(h[:8]) }
func New[T any](props Props[T]) templ.Component {
	return declare(props).component(nil)
}

func (d *declaration[T]) component(renderer *rendererState[T]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if d.err != nil {
			return d.err
		}
		ctx = templ.ClearChildren(ctx)
		p := clone(d.props)
		p.renderer = renderer
		if p.filterError != nil {
			return p.filterError
		}
		if p.Column != nil {
			fillColumns(p.Columns, *p.Column)
			if err := validateColumnFilters(p.Columns); err != nil {
				return err
			}
		}
		if p.SortDirections != nil {
			fillSortDirections(p.Columns, p.SortDirections)
		}
		if e := render.Attributes(p.Attrs, "id", "class", "style", "lang"); e != nil {
			return e
		}
		if p.Size == "" {
			size, e := configuration.DeclaredSize(ctx)
			if e != nil {
				return e
			}
			p.Size = size
		}
		if p.Size != "" && p.Size != config.Small && p.Size != config.Middle && p.Size != config.Large {
			return fmt.Errorf("table: invalid Size")
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("table: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		theme, e := config.ScopeID(ctx)
		if e != nil {
			return e
		}
		id, e := scope.InstanceID(ctx, p.ID, "table", p.Key)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "table", p.PrefixCls)
		if e != nil {
			return e
		}
		defaults := settings.Table
		if defaults == nil {
			defaults = &config.TableConfig{}
		}
		flat, titles := map[string]Column[T]{}, map[string]Column[T]{}
		columns, e := columnsWire(p.Columns, "", flat, titles)
		if e != nil {
			return e
		}
		mode, err := initialMode(p, settings.RenderMode, titles, d.count)
		if err != nil {
			return err
		}
		browser := mode == rendering.Browser
		preparedRows, e := d.prepareData(&p, mode, defaults)
		if e != nil {
			return e
		}
		states, e := semanticStates(ctx, p, defaults.Config)
		if e != nil {
			return e
		}
		resolved, e := configuration.CurrentStyle(ctx)
		if e != nil {
			return e
		}
		hash := resolved.Hash
		zero := resolved.ZeroRuntime
		consumer, e := configuration.TokenConsumer(ctx, "Table")
		if e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RequireSharedStyle(tablestyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), func() string {
				return tablestyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)
			}); e != nil {
				return e
			}
		}
		var expansion expandableSource[T]
		var expandable map[string]any
		childrenName := "children"
		if p.Expandable != nil {
			var ok bool
			expansion, ok = p.Expandable.(expandableSource[T])
			if !ok {
				return fmt.Errorf("table: Expandable must be Expandable[T,K] with the same record type")
			}
			if expansion.tableCustomExpansion() && p.renderer == nil {
				return fmt.Errorf("table: custom expanded class and icon require NewRenderer")
			}
			expandable, e = expansion.tableExpandable(control.WithoutField(ctx))
			if e != nil {
				return e
			}
			if name, ok := expandable["childrenColumnName"].(string); ok && name != "" {
				childrenName = name
			}
		}
		var rows, allRows []nativeRow
		var records map[string]T
		if preparedRows == nil {
			records = make(map[string]T, d.count)
			rows, allRows, e = collectRows(p, records, defaults.RowKey, childrenName)
			if e != nil {
				return e
			}
		}
		language := settings.Locale.Data()
		global, _ := language["global"].(map[string]any)
		sortable, _ := global["sortable"].(string)
		tableLocale, ok := language["Table"].(map[string]any)
		if !ok {
			return fmt.Errorf("table: missing Table locale")
		}
		tableLocale = maps.Clone(tableLocale)
		for key, text := range p.Locale {
			tableLocale[key] = text
		}
		if p.RowHoverable.IsNull() {
			return fmt.Errorf("table: RowHoverable cannot be null")
		}
		if p.Components.custom() && p.renderer == nil {
			return fmt.Errorf("table: Components requires NewRenderer")
		}
		for _, column := range p.Columns {
			if column.Responsive != nil && p.renderer == nil {
				return fmt.Errorf("table: responsive columns require NewRenderer")
			}
		}
		if e = filterColumnBindings(ctx, columns, titles, p.renderer != nil); e != nil {
			return e
		}
		wire := map[string]any{
			"prefix":      prefix,
			"columns":     columns,
			"cells":       []any{},
			"callerClass": strings.TrimSpace(templ.Classes(defaults.Class, p.Class).String()),
			"rootClass":   p.RootClass,
			"rootPrefix":  settings.PrefixCls,
			"iconPrefix":  settings.IconPrefixCls,
			"hashClass":   hash,
			"zeroRuntime": zero,
			"rtl":         settings.Direction == config.RTL,
			"bordered":    p.Bordered,
			"size":        p.Size,
			"showHeader":  p.ShowHeader.Or(true),
			"loading":     p.Loading,
			"virtual":     p.Virtual,
			"semantics":   states,
			"locale":      tableLocale,
		}
		if preparedRows == nil {
			wire["rows"] = rows
		}
		wire["elementProps"] = protocol.TableElementProps{Body: []protocol.TableBodyProps{}, Header: []protocol.TableHeaderProps{}}
		if p.Components.custom() {
			wire["customStructure"] = true
		}
		if enabled, ok := p.RowHoverable.Get(); ok {
			wire["rowHoverable"] = enabled
		}
		if p.Virtual {
			token := map[string]any{}
			for _, name := range []string{"fontSize", "lineHeight", "lineWidth", "padding", "paddingXS", "paddingSM"} {
				value, ok := resolved.Token[name]
				if !ok {
					return fmt.Errorf("table: missing virtual token %s", name)
				}
				token[name] = value
			}
			wire["virtualToken"] = token
		}
		if expandable != nil {
			wire["expandable"] = expandable
		}
		customExpansion := (expansion != nil && expansion.tableCustomExpansion()) || p.Components.ExpandIcon != nil
		if customExpansion {
			wire["customExpansion"] = true
		}
		scroll := p.Scroll
		if scroll == nil {
			scroll = defaults.Scroll
		}
		var viewportY []byte
		if scroll != nil {
			value, e := configuration.EncodeTableScroll(scroll)
			if e != nil {
				return e
			}
			wire["scroll"] = value
			if browser && d.count > 0 {
				viewportY = value.Y
			}
		}
		sticky, err := encodeSticky(p.Sticky)
		if err != nil {
			return err
		}
		if sticky != nil {
			wire["sticky"] = sticky
		}
		if p.TableLayout.IsNull() {
			return fmt.Errorf("table: TableLayout cannot be null")
		}
		if layout, ok := p.TableLayout.Get(); ok {
			if layout != LayoutAuto && layout != LayoutFixed {
				return fmt.Errorf("table: invalid TableLayout")
			}
			wire["tableLayout"] = layout
		}
		var pager tablePager
		if err := pager.prepare(ctx, p.Pagination, wire); err != nil {
			return err
		}
		if p.RowSelection != nil {
			s, ok := p.RowSelection.(selectionSource)
			if !ok {
				return fmt.Errorf("table: RowSelection must be Selection[K] or RowSelection[T,K]")
			}
			typed, err := selectionContents[T](p.RowSelection)
			if err != nil {
				return err
			}
			if (s.tableRenderColumnTitle() != nil || typed != nil && typed.tableSelectionCell() != nil) && p.renderer == nil {
				return fmt.Errorf("table: selection Go render callbacks require NewRenderer")
			}
			v, e := s.tableSelection(ctx)
			if e != nil {
				return e
			}
			wire["selection"] = v
		}
		if b, e := control.Event(ctx, p.OnScroll); e != nil {
			return e
		} else if b != nil {
			wire["onScroll"] = b
		}
		if b, e := control.Event(ctx, p.OnChange); e != nil {
			return e
		} else if b != nil {
			wire["onChange"] = b
		}
		if err := renderer.apply(ctx, wire); err != nil {
			return err
		}
		projection := wire
		if browser {
			projection = headerConfig(wire, d.count)
		}
		var initial initialView
		simple := browser && plainHeader(p, columns, titles, scroll, &initial)
		var eval evaluator
		needsPage := p.Title != nil || p.Footer != nil || p.Summary != nil
		if !simple {
			if e = eval.call(ctx, "prepare", map[string]any{"config": projection, "prefix": prefix, "omitPageRows": !needsPage}, nil, &initial); e != nil {
				return e
			}
		}
		if selection, ok := wire["selection"].(map[string]any); ok {
			for _, leaf := range initial.Plan.LeafColumns {
				if leaf.Kind == "selection" {
					selection["columnKey"] = leaf.Key
				}
			}
		}
		selectionTitle, customSelectionTitle, err := prepareSelectionTitle(ctx, p, id, wire, &initial)
		if err != nil {
			return err
		}
		sem := states[0]
		sources := []sourceView{}
		capture := func(name string, role Role, component templ.Component) (templ.Component, error) {
			var b bytes.Buffer
			if component != nil {
				contentCtx := context.WithValue(control.WithoutField(ctx), roleKey{}, role)
				if role.PhysicalOwner != "" {
					contentCtx = render.WithIDNamespace(contentCtx, role.PhysicalOwner)
				}
				if e := component.Render(contentCtx, &b); e != nil {
					return nil, e
				}
			}
			body := templ.Raw(b.String())
			sources = append(sources, sourceView{name, body})
			return body, nil
		}
		isVirtual := initial.VirtualBody
		checkboxNodes := map[string]templ.Component{}
		var prepareChoices func() error
		if initial.Plan.Selection != nil {
			selection := initial.Plan.Selection
			if p.ShowHeader.Or(true) {
				role, err := selectionHeaderRole(id, initial.Plan)
				if err != nil {
					return err
				}
				if customSelectionTitle {
					body, err := capture("selection-title", role, contents.Render(selectionTitle, nil))
					if err != nil {
						return err
					}
					checkboxNodes["header"] = body
				} else if !selection.Header.Hidden {
					var headerChoice templ.Component
					if selection.Header.Control != nil {
						headerChoice = choiceNode(id+"-select-all", nativeChoice{Checked: selection.Header.Checked, Disabled: selection.Header.Disabled, Indeterminate: selection.Header.Indeterminate, Control: selection.Header.Control}, "checkbox")
					}
					headerChoice, err = selectionHeader(id, prefix, p.RootClass, p.PopupContainer, tableLocale, headerChoice, p.RowSelection.(selectionSource), true)
					if err != nil {
						return err
					}
					body, err := capture("selection-header", role, headerChoice)
					if err != nil {
						return err
					}
					checkboxNodes["header"] = body
				}
			}
			prepareChoices = func() error {
				choiceRows := allRows
				customSelectionCell := false
				if declaration, ok := wire["selection"].(map[string]any); ok {
					customSelectionCell = declaration["renderCell"] == true
				}
				typ := "checkbox"
				if selectionConfig, ok := wire["selection"].(map[string]any); ok && selectionConfig["type"] == RadioSelection {
					typ = "radio"
				}
				if isVirtual {
					visible := map[string]bool{}
					for _, row := range append(append([]nativeVirtualRow{}, initial.Virtual.Rows...), initial.Virtual.ExtraRows...) {
						for _, cell := range row.Cells {
							if cell.Kind == "selection" && cell.ContentRequired {
								visible[keyToken(row.Key)] = true
							}
						}
					}
					choiceRows = []nativeRow{}
					for _, row := range allRows {
						if visible[keyToken(row.Key)] {
							choiceRows = append(choiceRows, row)
						}
					}
					if !customSelectionCell {
						if _, err := capture("selection-origin", Role{Owner: id, Part: "selection-origin"}, choiceNode(id+"-selection-origin", nativeChoice{}, typ)); err != nil {
							return err
						}
					}
				}
				if customSelectionCell {
					choiceRows = []nativeRow{}
				}
				choices := map[string]nativeChoice{}
				for _, choice := range selection.Rows {
					choices[keyToken(choice.Key)] = choice
				}
				for _, row := range choiceRows {
					choice, available := choices[keyToken(row.Key)]
					if isVirtual && !available {
						return fmt.Errorf("table: missing current virtual selection control")
					}
					name := "selection-" + rowHash(row.Key)
					body, err := capture(name, Role{Owner: id, RowKey: string(row.Key), Part: "selection"}, choiceNode(id+"-"+name, choice, typ))
					if err != nil {
						return err
					}
					checkboxNodes[keyToken(row.Key)] = body
				}
				return nil
			}
		}
		var declarations *preparedElementProps
		if isVirtual {
			properties, err := prepareVirtualProperties(ctx, p, id, initial, flat, records, checkboxNodes)
			if err != nil {
				return err
			}
			declarations = properties.prepared
			wire["elementProps"] = &declarations.wire
			var projected struct {
				Virtual nativeVirtual
				Cells   []plannedCell
				Choices []nativeChoice
			}
			if err = eval.project(ctx, "prepareVirtual", wire, initial.State, properties.resolve, &projected); err != nil {
				return err
			}
			initial.Virtual, initial.Cells = &projected.Virtual, projected.Cells
			if initial.Plan.Selection != nil {
				initial.Plan.Selection.Rows = projected.Choices
			}
			if err = properties.bind(ctx, projected.Virtual); err != nil {
				return err
			}
			wire["virtualFrame"] = projected.Virtual.RenderContext
		} else {
			declarations, e = prepareElementProps(ctx, p, id, initial, flat, records, checkboxNodes)
			if e != nil {
				return e
			}
			wire["elementProps"] = &declarations.wire
		}
		if !simple {
			projection["elementProps"] = wire["elementProps"]
			if e = eval.project(ctx, "preparePresentation", projection, initial.State, nil, &initial.Presentation); e != nil {
				return e
			}
		}
		presentation := initial.Presentation.index()
		if e = declarations.bindVisible(ctx, presentation); e != nil {
			return e
		}
		if prepareChoices != nil {
			if err := prepareChoices(); err != nil {
				return err
			}
		}
		titleNodes, e := captureTitles(id, columns, titles, initial.Presentation.Header, capture)
		if e != nil {
			return e
		}
		var bodyRows []rowView
		var cellSources, expandedSources []map[string]any
		var virtualBody *virtualView
		if isVirtual {
			body, cells, expanded, err := prepareVirtualRows(ctx, p, id, *initial.Virtual, initial, flat, records, checkboxNodes, capture, expansion)
			if err != nil {
				return err
			}
			virtualBody, cellSources, expandedSources = &body, cells, expanded
		} else {
			bodyRows, cellSources, expandedSources, e = prepareRows(ctx, p, id, initial, presentation, flat, records, checkboxNodes, capture, expansion)
			if e != nil {
				return e
			}
		}
		if len(expandedSources) > 0 {
			wire["expanded"] = expandedSources
		}
		builder := headerBuilder[T]{
			id: id, prefix: prefix, sortable: sortable, scope: scope, props: &p, columns: titles,
			titles: titleNodes, expansion: expansion, checkbox: checkboxNodes["header"],
			customSelectionTitle: customSelectionTitle, capture: capture,
		}
		headers, e := builder.render(ctx, &initial)
		if e != nil {
			return e
		}
		prepared := []T{}
		for _, row := range initial.Plan.PageRows {
			var record T
			if e = json.Unmarshal(row.Record, &record); e != nil {
				return e
			}
			prepared = append(prepared, record)
		}
		var summary summaryView
		if p.Summary != nil {
			role := Role{Owner: id, Part: "summary"}
			declared, err := p.Summary(context.WithValue(control.WithoutField(ctx), roleKey{}, role), append([]T{}, prepared...))
			if err != nil {
				return err
			}
			var metadata *protocol.TableSummary
			summary, metadata, err = prepareSummary(ctx, id, prefix, declared, wire, initial.State, initial.Plan.LeafColumns, capture)
			if err != nil {
				return err
			}
			wire["summary"] = metadata
		}
		var title, footer templ.Component = templ.NopComponent, templ.NopComponent
		if p.Title != nil {
			node, e := p.Title(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: id, Part: "title"}), prepared)
			if e != nil {
				return e
			}
			title, e = capture("title", Role{Owner: id, Part: "title"}, contents.Render(node, nil))
			if e != nil {
				return e
			}
		}
		if p.Footer != nil {
			node, e := p.Footer(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: id, Part: "footer"}), prepared)
			if e != nil {
				return e
			}
			footer, e = capture("footer", Role{Owner: id, Part: "footer"}, contents.Render(node, nil))
			if e != nil {
				return e
			}
		}
		emptyNode := p.EmptyText
		if text, explicit := p.Locale["emptyText"]; !emptyNode.IsSet() && explicit {
			emptyNode = content.Text(text)
		}
		emptyNode, e = configuration.EmptyContent(ctx, "Table", emptyNode)
		if e != nil {
			return e
		}
		if !emptyNode.IsSet() {
			emptyNode = content.View(empty.New(empty.Props{Image: empty.PresentedImageSimple()}))
		}
		emptyBody, e := capture("empty", Role{Owner: id, Part: "empty"}, contents.Render(emptyNode, nil))
		if e != nil {
			return e
		}
		topPager, bottomPager, e := pager.controls(id, prefix, initial.Plan, d.count, capture)
		if e != nil {
			return e
		}
		wire["cells"] = cellSources
		var raw []byte
		if preparedRows != nil {
			raw, e = preparedRows.Marshal(wire)
		} else {
			raw, e = protocol.Marshal("TableConfig", wire)
		}
		if e != nil {
			return e
		}
		semanticCSS, e := semanticstyles.OwnedCSSPriority(id, states, 8)
		if e != nil {
			return e
		}
		if p.Attrs == nil {
			p.Attrs = templ.Attributes{}
		}
		p.Attrs["data-antgo-render-mode"] = string(mode)
		if consumer {
			p.Attrs["data-antgo-token-consumer"] = "Table"
		}
		nativeCSS := geometryCSS(id, initial.SerializedLayout) + summaryGeometryCSS(id, summary.Native) + presentationCSS(id, initial.Presentation)
		nativeCSS += initialViewportCSS(id, viewportY, d.count, &initial.Plan)
		if customExpansion {
			anchor := "[id=\"" + semanticstyles.Quote(id) + "\"] [data-antgo-table-custom-expand]"
			if e = scope.RegisterStyle(semanticstyles.ID(id+"-expansion"), id, anchor+"::before,"+anchor+"::after{display:none}"); e != nil {
				return e
			}
		}
		if isVirtual {
			nativeCSS += virtualCSS(id, *initial.Virtual)
		}
		for _, row := range initial.Plan.FlatRows {
			if isVirtual {
				break
			}
			if row.PaddingLeft != "" {
				nativeCSS += "[id=\"" + semanticstyles.Quote(id) + "\"] [data-antgo-table-indent-row=\"" + rowHash(row.Key) + "\"]{padding-left:" + row.PaddingLeft + ";}"
			}
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id+"-layout"), id, nativeCSS); e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id), id, semanticCSS); e != nil {
			return e
		}
		scope.Require("table")
		measureTitles := []templ.Component{}
		if initial.SerializedLayout.MeasureColumnWidth && !isVirtual {
			for _, column := range initial.Plan.LeafColumns {
				var node content.Node
				if col, ok := flat[column.Key]; ok {
					node = col.Title
				} else if column.Kind == "expand" && expansion != nil {
					node = expansion.tableExpandTitle()
				}
				if !node.IsSet() {
					measureTitles = append(measureTitles, templ.Raw("\u00a0"))
					continue
				}
				body, e := capture("measure-"+shortKey([]byte(column.Key)), Role{Owner: id, ColumnKey: column.Key, Part: "measure"}, contents.Render(node, nil))
				if e != nil {
					return e
				}
				measureTitles = append(measureTitles, body)
			}
		}
		v := view{
			Browser:        browser,
			Virtual:        virtualBody,
			VirtualEnabled: p.Virtual,
			ID:             id,
			Prefix:         prefix,
			Theme:          theme,
			CSSVar:         settings.CSSVar.Key,
			Hash:           hash,
			StateKey:       render.StateKey(p.ID, p.Key),
			Config:         string(raw),
			Caller:         templ.Classes(defaults.Class, p.Class, p.RootClass, sem.ClassNames["root"]).String(),
			Classes:        strings.Join(initial.Classes, " "),
			State:          sem,
			Attrs:          p.Attrs,
			Headers:        headers,
			Rows:           bodyRows,
			Leaves:         initial.Plan.LeafColumns,
			Title:          title,
			Footer:         footer,
			Empty:          emptyBody,
			TopPagination:  topPager,
			Pagination:     bottomPager,
			Sources:        sources,
			MeasureTitles:  measureTitles,
			Layout:         initial.SerializedLayout,
			Consumer:       consumer,
			Size:           string(p.Size),
			Bordered:       p.Bordered,
			RTL:            settings.Direction == config.RTL,
			ShowHeader:     p.ShowHeader.Or(true),
			HasTitle:       p.Title != nil,
			HasFooter:      p.Footer != nil,
			Summary:        summary,
			Presentation:   initial.Presentation,
		}
		v.Components = p.Components
		v.Spin = spin.Props{Spinning: option.Some(p.Loading)}
		if p.LoadingConfig != nil {
			v.Spin = *p.LoadingConfig
		}
		v.Spin.HasChildren = option.Some(true)
		v.ExpandRowByClick = initial.Plan.Expansion.ExpandRowByClick
		return template(v).Render(ctx, w)
	})
}
