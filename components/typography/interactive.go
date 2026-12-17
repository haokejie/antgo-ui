package typography

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
)

func (v *prepared) prepareInteractive(ctx context.Context) error {
	if v.copy != nil {
		q := v.copy
		format := q.Format
		if format == "" {
			format = "text/plain"
		}
		if format != "text/plain" && format != "text/html" {
			return fmt.Errorf("typography: invalid copy format")
		}
		text, expression, source, err := copyText(ctx, q.Text)
		if err != nil {
			return err
		}
		v.copyIcons, err = pair(q.Icon)
		if err != nil {
			return err
		}
		v.copyTitles, err = pair(q.Tooltips)
		if err != nil {
			return err
		}
		titles := []protocol.ComputedValue{}
		for i := 0; i < 2; i++ {
			node := content.Node{}
			if i < len(v.copyTitles) {
				node = v.copyTitles[i]
			}
			raw, err := sourceValue(node, v.id, "copy-tooltip", i)
			if err != nil {
				return err
			}
			var e []protocol.ComputedValue
			if err = evaluate(ctx, "encode", []any{raw}, &e); err != nil {
				return err
			}
			if !node.IsSet() {
				e[0] = protocol.ComputedValue{Kind: "undefined"}
			}
			titles = append(titles, e[0])
		}
		var selected []protocol.ComputedValue
		if err = evaluate(ctx, "copyTitles", map[string]any{"titles": titles, "locale": []string{v.locale["copy"], v.locale["copied"]}}, &selected); err != nil {
			return err
		}
		if len(selected) != 2 {
			return fmt.Errorf("typography: copy tooltip states require two titles")
		}
		declared := v.copyTitles
		v.copyTitles = make([]content.Node, len(selected))
		for i, title := range selected {
			if i < len(declared) && opaque(declared[i]) {
				v.copyTitles[i] = declared[i]
				continue
			}
			if v.copyTitles[i], err = computedNode(title); err != nil {
				return err
			}
		}
		wire := map[string]any{"text": text, "format": format, "titles": selected, "iconOnly": false}
		if expression != nil {
			wire["expression"] = expression
		}
		if source != nil {
			wire["source"] = source
		}
		binding, err := control.Event(ctx, q.OnCopy)
		if err != nil {
			return err
		}
		if binding != nil {
			wire["onCopy"] = binding
		}
		v.wire["copy"] = wire
	}
	if v.edit != nil {
		q := v.edit
		seed := ""
		if v.props.Content.Kind() == "text" {
			seed = v.props.Content.TextValue()
		}
		if text, ok := q.Text.Get(); ok {
			seed = text
		}
		v.seed = seed
		editing, controlled, binding, err := boolSource(ctx, q.Editing, option.Value[bool]{}, q.EditingBind)
		if err != nil {
			return err
		}
		v.editing = editing
		triggers := q.TriggerType
		if triggers == nil {
			triggers = []string{"icon"}
		}
		for _, trigger := range triggers {
			if trigger != "icon" && trigger != "text" {
				return fmt.Errorf("typography: invalid edit trigger")
			}
		}
		rawText := protocol.ComputedValue{Kind: "undefined"}
		if q.Text.IsSet() {
			var raw any
			if !q.Text.IsNull() {
				raw = q.Text.Or("")
			}
			var encoded []protocol.ComputedValue
			if err = evaluate(ctx, "encode", []any{raw}, &encoded); err != nil {
				return err
			}
			rawText = encoded[0]
		}
		wire := map[string]any{"text": seed, "rawText": rawText, "editing": editing, "controlled": controlled, "triggers": triggers, "inputId": v.owner + "-input"}
		if binding != nil {
			wire["binding"] = binding
		}
		start, err := control.Event(ctx, q.OnStart)
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, q.OnChange)
		if err != nil {
			return err
		}
		cancel, err := control.Event(ctx, q.OnCancel)
		if err != nil {
			return err
		}
		end, err := control.Event(ctx, q.OnEnd)
		if err != nil {
			return err
		}
		for name, binding := range map[string]*protocol.Binding{"onStart": start, "onChange": change, "onCancel": cancel, "onEnd": end} {
			if binding != nil {
				wire[name] = binding
			}
		}
		v.wire["edit"] = wire
	}
	if v.ellipsis != nil {
		q := v.ellipsis
		rows := q.Rows.Or(1)
		var rowsBinding *protocol.ValueBinding
		if q.RowsBind.IsSet() {
			var err error
			rows, _, rowsBinding, err = control.Resolve(control.WithoutField(ctx), q.Rows, option.Value[float64]{}, q.RowsBind, 1)
			if err != nil {
				return err
			}
			if err = control.ValidateNumberBinding(ctx, rowsBinding, "typography"); err != nil {
				return err
			}
		}
		if q.Rows.IsNull() {
			rows = 0
		}
		if !finite(rows) {
			return fmt.Errorf("typography: rows must be finite")
		}
		expandable := "false"
		switch raw := q.Expandable.(type) {
		case nil:
		case bool:
			if raw {
				expandable = "true"
			}
		case string:
			if raw != "collapsible" {
				return fmt.Errorf("typography: invalid expandable mode")
			}
			expandable = raw
		default:
			return fmt.Errorf("typography: expandable requires bool or collapsible")
		}
		expanded, controlled, binding, err := boolSource(ctx, q.Expanded, q.DefaultExpanded, q.ExpandedBind)
		if err != nil {
			return err
		}
		v.expanded = expanded
		v.symbols = []content.Node{content.Text(v.locale["expand"]), content.Text(v.locale["collapse"])}
		if expandable != "false" {
			switch raw := q.Symbol.(type) {
			case nil:
			case content.Node:
				v.symbols = []content.Node{raw, raw}
			case func(bool) content.Node:
				if raw == nil {
					return fmt.Errorf("typography: nil symbol function")
				}
				v.symbols[0] = raw(false)
				if expandable == "collapsible" {
					v.symbols[1] = raw(true)
				}
			default:
				return fmt.Errorf("typography: symbol requires content.Node or func(bool) content.Node")
			}
		}
		var tooltipProps tooltip.Props
		switch raw := q.Tooltip.(type) {
		case nil:
		case bool:
			if raw {
				if v.edit != nil && v.edit.Text.IsSet() && !v.edit.Text.IsNull() {
					v.ellipsisTitle = content.Text(v.edit.Text.Or(""))
				} else {
					v.ellipsisTitle = v.defaultTooltipTitle()
				}
			}
		case content.Node:
			v.ellipsisTitle = raw
		case tooltip.Props:
			tooltipProps = tooltip.CloneProps(raw)
			v.ellipsisTitle = tooltipProps.Title
			if !v.ellipsisTitle.IsSet() {
				v.ellipsisTitle = v.defaultTooltipTitle()
			}
		case *tooltip.Props:
			if raw != nil {
				tooltipProps = tooltip.CloneProps(*raw)
				v.ellipsisTitle = tooltipProps.Title
				if !v.ellipsisTitle.IsSet() {
					v.ellipsisTitle = v.defaultTooltipTitle()
				}
			}
		default:
			return fmt.Errorf("typography: ellipsis tooltip requires bool, content.Node or tooltip.Props")
		}
		v.ellipsisTooltip = tooltipProps
		rawTitle, err := sourceValue(v.ellipsisTitle, v.id, "ellipsis-tooltip", 0)
		if err != nil {
			return err
		}
		var title []protocol.ComputedValue
		if err = evaluate(ctx, "encode", []any{rawTitle}, &title); err != nil {
			return err
		}
		if !v.ellipsisTitle.IsSet() {
			title[0] = protocol.ComputedValue{Kind: "undefined"}
		}
		symbols := []protocol.ComputedValue{}
		for i, node := range v.symbols {
			value, err := sourceValue(node, v.id, "symbol", i)
			if err != nil {
				return err
			}
			var e []protocol.ComputedValue
			if err = evaluate(ctx, "encode", []any{value}, &e); err != nil {
				return err
			}
			if !node.IsSet() {
				e[0] = protocol.ComputedValue{Kind: "undefined"}
			}
			symbols = append(symbols, e[0])
		}
		wire := map[string]any{"rows": rows, "expandable": expandable, "expanded": expanded, "controlled": controlled, "tooltip": v.ellipsisTitle.Truthy(), "tooltipTitle": title[0], "symbols": symbols}
		if rowsBinding != nil {
			wire["rowsBinding"] = rowsBinding
		}
		if binding != nil {
			wire["binding"] = binding
		}
		if q.Suffix.IsSet() {
			wire["suffix"] = q.Suffix.Or("")
		}
		onExpand, err := control.Event(ctx, q.OnExpand)
		if err != nil {
			return err
		}
		onEllipsis, err := control.Event(ctx, q.OnEllipsis)
		if err != nil {
			return err
		}
		if onExpand != nil {
			wire["onExpand"] = onExpand
		}
		if onEllipsis != nil {
			wire["onEllipsis"] = onEllipsis
		}
		for i, node := range v.nodes {
			if !opaque(node) || q.Measurement == nil {
				continue
			}
			role := Role{Owner: v.id, Part: "measurement", Index: i}
			probe := q.Measurement(role)
			if probe.IsNullish() {
				return fmt.Errorf("typography: measurement role %d requires content", i)
			}
			if err := probe.Validate(); err != nil {
				return err
			}
			if v.measurement == nil {
				v.measurement = make(map[int]content.Node)
			}
			v.measurement[i] = probe
		}
		v.wire["ellipsis"] = wire
	}
	return nil
}
func opaque(node content.Node) bool {
	return node.Kind() == "view" || node.Kind() == "ref" || node.Kind() == "builtin"
}
func (v *prepared) defaultTooltipTitle() content.Node {
	if v.edit != nil && v.edit.Text.IsSet() && !v.edit.Text.IsNull() {
		return content.Text(v.edit.Text.Or(""))
	}
	if v.props.Content.IsSet() && !opaque(v.props.Content) {
		return v.props.Content
	}
	if len(v.nodes) == 0 {
		return content.Node{}
	}
	return content.View(groupContent(v.id, "ellipsis-tooltip", v.nodes))
}
