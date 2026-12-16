package typography

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"maps"
	"slices"
	"strconv"
)

func roleContent(owner, part string, index int, node content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return contents.Render(node, func(name string) templ.Component { return icons.Builtin(name, nil) }).Render(context.WithValue(ctx, roleKey{}, Role{Owner: owner, Part: part, Index: index}), w)
	})
}
func groupContent(owner, part string, nodes []content.Node) templ.Component {
	items := []templ.Component{}
	for i, node := range nodes {
		items = append(items, roleContent(owner, part, i, node))
	}
	return render.Group(items...)
}
func templateRole(owner, part string, body templ.Component) templ.Component {
	return sourceTemplate(templ.Attributes{"data-antgo-typography-owner": owner, "data-antgo-typography-source": part}, body)
}
func (v *prepared) partAttrs(part, class string) templ.Attributes {
	return templ.Attributes{"class": templ.Classes(class, v.state.ClassNames[part]).String(), "data-antgo-typography-part": part, "data-antgo-typography-part-owner": v.owner}
}
func (v *prepared) rootAttrs(edit bool) templ.Attributes {
	attrs := templ.Attributes{}
	base := v.normalClass
	if edit {
		base = v.editClass
	} else {
		attrs = maps.Clone(v.attrs)
		attrs["id"] = v.id
	}
	attrs["class"] = templ.Classes(base, v.state.ClassNames["root"], v.hash, v.cssVar).String()
	attrs["data-antgo-typography-root"] = true
	attrs["data-antgo-typography-owner"] = v.owner
	attrs["data-antgo-typography-owner"] = v.owner
	attrs["data-antgo-typography-state"] = "static"
	attrs["data-antgo-typography-part"] = "root"
	attrs["data-antgo-typography-part-owner"] = v.owner
	attrs["data-antgo-theme"] = v.theme
	attrs["data-antgo-prefix"] = v.prefix
	attrs["data-antgo-reset"] = "false"
	if !edit && v.ellipsis != nil {
		attrs["class"] = templ.Classes(attrs["class"], v.prefix+"-ellipsis").String()
		expanded := v.expanded
		mode := v.wire["ellipsis"].(map[string]any)["expandable"].(string)
		if !expanded || mode == "collapsible" {
			rows := v.wire["ellipsis"].(map[string]any)["rows"].(float64)
			if rows == 1 {
				attrs["class"] = templ.Classes(attrs["class"], v.prefix+"-ellipsis-single-line").String()
			} else if rows > 1 {
				attrs["class"] = templ.Classes(attrs["class"], v.prefix+"-ellipsis-multiple-line").String()
			}
		}
	}
	return attrs
}
func copyIcon(raw content.Node, fallback string) (templ.Component, bool) {
	if !raw.IsSet() || !raw.Truthy() || raw.Kind() == "bool" && raw.BoolValue() {
		return icons.Builtin(fallback, nil), false
	}
	return contents.Render(raw, func(name string) templ.Component { return icons.Builtin(name, nil) }), true
}
func (v *prepared) action(kind string, icon templ.Component, title content.Node, tab option.Value[int]) templ.Component {
	id := v.owner + "-" + kind
	attrs := v.partAttrs("action", v.prefix+"-"+kind)
	attrs["type"] = "button"
	attrs["data-antgo-typography-action"] = kind
	attrs["data-antgo-typography-owner"] = v.owner
	if kind == "copy" && v.wire["copy"].(map[string]any)["iconOnly"] == true {
		attrs["class"] = templ.Classes(attrs["class"], v.prefix+"-copy-icon-only").String()
	}
	if value, ok := tab.Get(); ok {
		attrs["tabindex"] = value
	}
	aria := ""
	if title.Kind() == "text" {
		aria = title.TextValue()
	} else if kind == "copy" {
		aria = v.locale["copy"]
	} else if kind == "edit" {
		aria = v.locale["edit"]
	}
	attrs["aria-label"] = aria
	tooltipTitle := title
	if opaque(title) {
		tooltipTitle = content.View(roleContent(v.id, kind+"-tooltip", 0, title))
	}
	q := tooltip.Props{Ref: tooltip.NewRef(id + "-tooltip"), TriggerID: id, Title: tooltipTitle, RenderTrigger: func(forward templ.Attributes, _ templ.Component) templ.Component {
		merged := maps.Clone(attrs)
		for name, value := range forward {
			if name == "class" {
				merged[name] = templ.Classes(merged[name], value).String()
			} else {
				merged[name] = value
			}
		}
		return element.HTML("button")(merged, icon)
	}}
	return tooltip.New(q)
}
func (v *prepared) normalBody() templ.Component {
	body := []templ.Component{}
	for i, node := range v.nodes {
		display := roleContent(v.id, "content", i, node)
		if v.ellipsis != nil && opaque(node) {
			display = element.HTML("span")(templ.Attributes{
				"data-antgo-typography-content": strconv.Itoa(i),
				"data-antgo-typography-owner":   v.owner,
			}, display)
		}
		body = append(body, display)
	}
	operations := []templ.Component{}
	if v.edit != nil {
		q := v.edit
		triggers := v.wire["edit"].(map[string]any)["triggers"].([]string)
		if slices.Contains(triggers, "icon") {
			icon := q.Icon
			var iconComponent templ.Component
			if !icon.Truthy() {
				iconComponent = icons.Builtin("edit", nil)
			} else {
				iconComponent = roleContent(v.id, "edit-icon", 0, icon)
			}
			title := q.Tooltip
			if !title.Truthy() {
				title = content.Text(v.locale["edit"])
			}
			if q.Tooltip.Kind() == "bool" && !q.Tooltip.BoolValue() {
				title = content.Text("")
			}
			operations = append(operations, v.action("edit", iconComponent, title, q.TabIndex))
		}
	}
	if v.copy != nil {
		raw := content.Node{}
		if len(v.copyIcons) > 0 {
			raw = v.copyIcons[0]
		}
		var icon templ.Component
		icon = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			chosen, _ := copyIcon(raw, "copy")
			return chosen.Render(context.WithValue(ctx, roleKey{}, Role{Owner: v.id, Part: "copy-ready-icon"}), w)
		})
		title := v.copyTitles[0]
		copyButton := v.action("copy", icon, title, v.copy.TabIndex)
		operations = append(operations, copyButton)
	}
	var actions templ.Component = templ.NopComponent
	if len(operations) > 0 {
		attrs := v.partAttrs("actions", v.prefix+"-actions")
		attrs["data-antgo-typography-actions"] = v.owner
		if v.wire["placement"] == "start" {
			attrs["class"] = templ.Classes(attrs["class"], v.prefix+"-actions-start").String()
		}
		actions = element.HTML("span")(attrs, render.Group(operations...))
	}
	children := []templ.Component{}
	if v.wire["placement"] == "start" {
		children = append(children, actions)
	}
	children = append(children, body...)
	if v.ellipsis != nil && v.ellipsis.Suffix.IsSet() {
		children = append(children, contents.Render(content.Text(v.ellipsis.Suffix.Or("")), nil))
	}
	if v.wire["placement"] != "start" {
		children = append(children, actions)
	}
	result := render.Group(children...)
	tags := v.wire["decorations"].([]string)
	for i := len(tags) - 1; i >= 0; i-- {
		result = element.HTML(tags[i])(nil, result)
	}
	return result
}
func computedNode(value protocol.ComputedValue) (content.Node, error) {
	if err := computed.Validate(value, 0); err != nil {
		return content.Node{}, err
	}
	switch value.Kind {
	case "undefined":
		return content.Node{}, nil
	case "null":
		return content.Null(), nil
	case "string":
		var text string
		if err := json.Unmarshal(value.Scalar, &text); err != nil {
			return content.Node{}, err
		}
		return content.Text(text), nil
	case "boolean":
		var flag bool
		if err := json.Unmarshal(value.Scalar, &flag); err != nil {
			return content.Node{}, err
		}
		return content.Bool(flag), nil
	case "number":
		number, err := computed.Number(*value.Number)
		if err != nil {
			return content.Node{}, err
		}
		node := content.Number(number)
		return node, node.Validate()
	default:
		return content.Node{}, fmt.Errorf("typography: tooltip title requires scalar content")
	}
}
func (v *prepared) normal() templ.Component {
	body := v.normalBody()
	attrs := v.rootAttrs(false)
	if v.ellipsisTitle.Truthy() {
		q := v.ellipsisTooltip.(tooltip.Props)
		q.Ref = tooltip.NewRef(v.owner + "-ellipsis-tooltip")
		q.TriggerID = v.id
		q.Title = content.View(roleContent(v.id, "ellipsis-tooltip", 0, v.ellipsisTitle))
		q.Disabled = option.Some(false)
		q.RenderTrigger = func(forward templ.Attributes, _ templ.Component) templ.Component {
			merged := maps.Clone(attrs)
			for name, value := range forward {
				if name == "class" {
					merged[name] = templ.Classes(merged[name], value).String()
				} else {
					merged[name] = value
				}
			}
			return element.HTML(v.tag)(merged, body)
		}
		return tooltip.New(q)
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if err = scope.ClaimID(v.id); err != nil {
			return err
		}
		return element.HTML(v.tag)(attrs, body).Render(ctx, w)
	})
}
func (v *prepared) editor() templ.Component {
	if v.edit == nil {
		return templ.NopComponent
	}
	q := v.edit
	props := input.TextAreaProps{Ref: input.NewRef(v.owner + "-input"), Value: option.Some(v.seed), Rows: option.Some(1), AutoSize: q.AutoSize, MaxLength: q.MaxLength, Class: v.state.ClassNames["textarea"], Style: styleOf(v.state, "textarea")}
	if q.MaxLength.IsNull() {
		props.MaxLength = option.Value[int]{}
	}
	if props.AutoSize == nil {
		props.AutoSize = true
	}
	children := []templ.Component{input.TextArea(props)}
	icon := q.EnterIcon
	if !icon.IsSet() {
		children = append(children, icons.Builtin("enter", templ.Attributes{"class": v.prefix + "-edit-content-confirm"}))
	} else if !icon.IsNullish() {
		children = append(children, v.enterIcon(icon))
	}
	return element.HTML("div")(v.rootAttrs(true), render.Group(children...))
}

// React clones a supplied element with the confirmation class. Only declared
// roots can receive those props without interpreting arbitrary templ output.
func (v *prepared) enterIcon(icon content.Node) templ.Component {
	class := v.prefix + "-edit-content-confirm"
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = context.WithValue(ctx, roleKey{}, Role{Owner: v.id, Part: "enter-icon"})
		if component, ok := icon.Component().(interface{ AntGoWithRootClass(string) templ.Component }); ok {
			return component.AntGoWithRootClass(class).Render(ctx, w)
		}
		attrs := templ.Attributes{"class": class}
		if icon.Kind() == "ref" && slices.Contains(contents.Registry(ctx).Roots(), icon.Reference().Name) {
			root, err := contents.Registry(ctx).RenderRoot(icon.Reference(), attrs)
			if err != nil {
				return err
			}
			return root.Render(ctx, w)
		}
		return contents.Render(icon, func(name string) templ.Component { return icons.Builtin(name, attrs) }).Render(ctx, w)
	})
}

func (v *prepared) render(ctx context.Context, w io.Writer) error {
	if v.copy != nil {
		v.wire["copy"].(map[string]any)["iconOnly"] = !rawRenderable(v)
	}
	payload, err := protocol.Marshal("TypographyConfig", v.wire)
	if err != nil {
		return err
	}
	normal, editor := v.normal(), v.editor()
	visible, inactive := normal, editor
	inactivePart := "editor"
	if v.editing {
		visible, inactive = editor, normal
		inactivePart = "normal"
	}
	bank := []templ.Component{templateRole(v.owner, inactivePart, inactive), templateRole(v.owner, map[bool]string{true: "editor", false: "normal"}[v.editing], templ.NopComponent)}
	if v.copy != nil {
		raw := content.Node{}
		if len(v.copyIcons) > 1 {
			raw = v.copyIcons[1]
		}
		if copied := v.copyTitles[1]; opaque(copied) {
			bank = append(bank, templateRole(v.owner, "copy-copied-tooltip", roleContent(v.id, "copy-tooltip", 1, copied)))
		}
		success, _ := copyIcon(raw, "check")
		original := success
		success = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			return original.Render(context.WithValue(ctx, roleKey{}, Role{Owner: v.id, Part: "copy-copied-icon"}), w)
		})
		bank = append(bank, templateRole(v.owner, "copy-copied-icon", success), templateRole(v.owner, "copy-loading-icon", icons.Builtin("loading", nil)))
	}
	if v.ellipsis != nil {
		for i, node := range v.symbols {
			bank = append(bank, templateRole(v.owner, fmt.Sprintf("symbol-%d", i), roleContent(v.id, "symbol", i, node)))
		}
		for i := range v.nodes {
			if node, ok := v.measurement[i]; ok {
				bank = append(bank, templateRole(v.owner, fmt.Sprintf("measurement-%d", i), roleContent(v.id, "measurement", i, node)))
			}
		}
	}
	sourceAttrs := templ.Attributes{"id": v.owner, "data-antgo-component": "typography", "data-antgo-token-consumer": "Typography", "data-antgo-prefix": v.prefix, "data-antgo-theme": v.theme, "data-antgo-css-var": v.cssVar, "data-antgo-css-var-caller": v.props.Class, "data-antgo-state-key": render.StateKey(v.props.ID, v.props.Key), "data-antgo-props": string(payload), "data-antgo-typography-source-owner": v.owner, "data-antgo-typography-baseclass": v.normalClass, "data-antgo-typography-editclass": v.editClass}
	sourceAttrs["data-antgo-typography-expand-label"] = v.locale["expand"]
	sourceAttrs["data-antgo-typography-collapse-label"] = v.locale["collapse"]
	sourceAttrs["data-antgo-typography-copy-label"] = v.locale["copy"]
	sourceAttrs["data-antgo-typography-copied-label"] = v.locale["copied"]
	if v.copy != nil {
		raw := content.Node{}
		if len(v.copyIcons) > 0 {
			raw = v.copyIcons[0]
		}
		_, custom := copyIcon(raw, "copy")
		if custom {
			sourceAttrs["data-antgo-typography-custom-copy-icon"] = "true"
		}
	}
	return render.Group(visible, sourceTemplate(sourceAttrs, render.Group(bank...))).Render(ctx, w)
}

func rawRenderable(v *prepared) bool {
	if v.props.Nodes != nil {
		return true
	}
	if len(v.nodes) == 0 {
		return false
	}
	node := v.nodes[0]
	return node.Kind() != "null" && node.IsSet() && !(node.Kind() == "bool" && !node.BoolValue()) && !(node.Kind() == "text" && node.TextValue() == "")
}
