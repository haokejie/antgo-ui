package table

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"strconv"

	"github.com/a-h/templ"
)

type nativeFilterDropdown struct {
	Key                                   string
	Open, ResetDisabled, Filtered, Custom bool
	SelectedKeys                          json.RawMessage
	Search                                string
	DropdownProps                         map[string]any
	Trigger, Content                      nativeFilterNode
	TreeFilterKeys                        []any
	CustomProps                           *struct {
		PrefixCls    string
		SelectedKeys json.RawMessage
		Visible      bool
	}
	MenuTemplate, EmptyTemplate *nativeFilterNode
}

type filterView struct {
	Owner, Key           string
	Attrs                templ.Attributes
	Content, Menu, Empty templ.Component
}

func columnFilter[T any](ctx context.Context, id, prefix, key, rootClass, container string, column Column[T], plans []nativeFilterDropdown) (templ.Component, error) {
	var plan *nativeFilterDropdown
	for i := range plans {
		if plans[i].Key == key {
			if plan != nil {
				return nil, fmt.Errorf("table: duplicate original filter plan")
			}
			plan = &plans[i]
		}
	}
	if plan == nil {
		if column.Filters != nil || column.FilterDropdown.Truthy() || column.RenderFilterDropdown != nil {
			return nil, fmt.Errorf("table: missing original filter plan for %q", key)
		}
		return nil, nil
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return nil, err
	}
	base := id + "-filter-" + shortKey([]byte(key))
	builder := &filterNodeBuilder{id: base, treeFilterKeys: plan.TreeFilterKeys, labels: make(map[string]content.Node)}
	builder.emptyContent, err = configuration.EmptyContent(ctx, "Table.filter", content.Node{})
	if err != nil {
		return nil, err
	}
	if err := collectFilterLabels(column.Filters, builder.labels); err != nil {
		return nil, err
	}
	custom := column.FilterDropdown
	if column.RenderFilterDropdown != nil {
		if plan.CustomProps == nil {
			return nil, fmt.Errorf("table: missing original filter callback props")
		}
		selected, err := filterSelectedValue(plan.CustomProps.SelectedKeys)
		if err != nil {
			return nil, err
		}
		role := Role{Owner: id, ColumnKey: key, Part: "filter-dropdown", PhysicalOwner: base + "-content"}
		custom, err = column.RenderFilterDropdown(filterRoleContext(ctx, role), FilterDropdownProps{PrefixCls: plan.CustomProps.PrefixCls, SelectedKeys: selected, Filters: cloneFilters(column.Filters), Visible: plan.CustomProps.Visible, Ref: NewRef(id).Filter(key)})
		if err != nil {
			return nil, err
		}
	}
	if err = custom.Validate(); err != nil {
		return nil, err
	}
	if custom.IsSet() || column.RenderFilterDropdown != nil {
		builder.custom = filterContentComponent(custom, Role{Owner: id, ColumnKey: key, Part: "filter-dropdown", PhysicalOwner: base + "-content"})
	}
	icon := column.FilterIcon
	if column.RenderFilterIcon != nil {
		role := Role{Owner: id, ColumnKey: key, Part: "filter-icon", PhysicalOwner: base + "-icon"}
		icon, err = column.RenderFilterIcon(filterRoleContext(ctx, role), plan.Filtered)
		if err != nil {
			return nil, err
		}
	}
	if err = icon.Validate(); err != nil {
		return nil, err
	}
	if icon.IsSet() || column.RenderFilterIcon != nil {
		builder.icon = filterContentComponent(icon, Role{Owner: id, ColumnKey: key, Part: "filter-icon", PhysicalOwner: base + "-icon"})
	}
	p := dropdown.Props{}
	if column.FilterDropdownProps != nil {
		p = cloneFilterDropdownConfig(column.FilterDropdownProps).Props
	}
	if p.PopupContainer == "" {
		p.PopupContainer = container
	}
	p.ID = base
	// Table 的原筛选状态是唯一 open owner，实际 Dropdown 使用私有 parent。
	p.Open = option.Value[bool]{}
	p.Bind = state.Binding[bool]{}
	p.RootClass = templ.Classes(rootClass, p.RootClass, prefix+"-css-var").String()
	if p.Trigger == nil {
		p.Trigger = []dropdown.Trigger{dropdown.Click}
	}
	if p.Placement == "" {
		p.Placement = dropdown.BottomRight
		if settings.Direction == config.RTL {
			p.Placement = dropdown.BottomLeft
		}
	}
	if plan.Trigger.Type != "span" {
		return nil, fmt.Errorf("table: original filter trigger is not a span")
	}
	triggerProps := maps.Clone(plan.Trigger.Props)
	triggerClass, err := filterString(triggerProps, "className")
	if err != nil {
		return nil, err
	}
	delete(triggerProps, "className")
	triggerAttrs, err := filterNativeAttrs(triggerProps)
	if err != nil {
		return nil, err
	}
	for name, value := range p.TriggerAttrs {
		if _, owned := triggerAttrs[name]; owned {
			return nil, fmt.Errorf("table: FilterDropdownProps trigger attribute %s is owned", name)
		}
		triggerAttrs[name] = value
	}
	p.TriggerAttrs = triggerAttrs
	p.TriggerClass = templ.Classes(p.TriggerClass, triggerClass).String()
	triggerContent, err := builder.node(plan.Trigger.Children, nil)
	if err != nil {
		return nil, err
	}
	p.RenderTrigger = func(attrs templ.Attributes, _ templ.Component) templ.Component {
		return element.HTML("span")(attrs, triggerContent)
	}
	customRender := p.PopupRender
	if customRender == nil {
		customRender = p.DropdownRender
	}
	p.DropdownRender = nil
	p.PopupRender = func(content.Node) content.Node {
		body := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			cache := func(node *nativeFilterNode, destination *templ.Component, prepared *bool) error {
				if node == nil {
					return nil
				}
				component, err := builder.node(filterNodeValue(*node), nil)
				if err != nil {
					return err
				}
				var bytes bytes.Buffer
				if err = component.Render(ctx, &bytes); err != nil {
					return err
				}
				*destination = templ.Raw(bytes.String())
				*prepared = true
				return nil
			}
			if err := cache(plan.MenuTemplate, &builder.menu, &builder.menuPrepared); err != nil {
				return err
			}
			if err := cache(plan.EmptyTemplate, &builder.empty, &builder.emptyPrepared); err != nil {
				return err
			}
			if plan.Content.Type != "div" {
				return fmt.Errorf("table: original filter wrapper is not a div")
			}
			attrs, err := filterNativeAttrs(plan.Content.Props)
			if err != nil {
				return err
			}
			body, err := builder.node(plan.Content.Children, nil)
			if err != nil {
				return err
			}
			return filterTemplate(filterView{Owner: id, Key: key, Attrs: attrs, Content: body, Menu: builder.menu, Empty: builder.empty}).Render(ctx, w)
		}))
		if customRender != nil {
			return customRender(body)
		}
		return body
	}
	return dropdown.New(p), nil
}

func filterRoleContext(ctx context.Context, role Role) context.Context {
	return render.WithIDNamespace(context.WithValue(control.WithoutField(ctx), roleKey{}, role), role.PhysicalOwner)
}
func filterContentComponent(node content.Node, role Role) templ.Component {
	used := false
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if used {
			return fmt.Errorf("table: filter Go content may render once")
		}
		used = true
		return contents.Render(node, nil).Render(filterRoleContext(ctx, role), w)
	})
}
func filterNodeValue(node nativeFilterNode) any {
	out := map[string]any{"type": node.Type, "props": node.Props}
	if node.Children != nil {
		out["children"] = node.Children
	}
	return out
}
func filterSelectedValue(raw json.RawMessage) (value.Value, error) {
	var values []json.RawMessage
	if len(raw) == 0 {
		return value.Value{}, fmt.Errorf("table: original selected keys are missing")
	}
	if err := json.Unmarshal(raw, &values); err != nil {
		return value.Value{}, err
	}
	array := protocol.ComputedArray{Length: len(values), Items: map[string]protocol.ComputedValue{}}
	for i, raw := range values {
		var plain any
		if err := json.Unmarshal(raw, &plain); err != nil {
			return value.Value{}, err
		}
		node := protocol.ComputedValue{}
		switch plain.(type) {
		case string:
			node.Kind = "string"
			node.Scalar = raw
		case bool:
			node.Kind = "boolean"
			node.Scalar = raw
		case float64:
			node.Kind = "number"
			text := string(raw)
			node.Number = &text
		default:
			return value.Value{}, fmt.Errorf("table: original selected filter key is not scalar")
		}
		array.Items[strconv.Itoa(i)] = node
	}
	wire, err := protocol.Marshal("ComputedValue", protocol.ComputedValue{Kind: "array", Array: &array})
	if err != nil {
		return value.Value{}, err
	}
	var out value.Value
	err = json.Unmarshal(wire, &out)
	return out, err
}
