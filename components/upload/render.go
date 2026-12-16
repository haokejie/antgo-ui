package upload

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"sort"
	"strconv"
	"strings"
)

type renderView struct {
	ctx                       context.Context
	scope                     *render.Scope
	id, rootID, prefix, state string
	plan                      value.Value
	children                  templ.Component
	styles                    []protocol.SemanticStyle
	contents                  *contentSet
	progress                  *progress.Props
}
type nativeElement struct {
	tag   string
	attrs templ.Attributes
}

func htmlNode(tag string, attrs templ.Attributes, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		nativeAttrs, err := render.NativeAttributes(attrs)
		if err != nil {
			return err
		}
		if _, err := io.WriteString(w, "<"+tag); err != nil {
			return err
		}
		if err := templ.RenderAttributes(ctx, w, nativeAttrs); err != nil {
			return err
		}
		if _, err := io.WriteString(w, ">"); err != nil {
			return err
		}
		if tag == "input" || tag == "img" {
			return nil
		}
		for _, node := range children {
			if node != nil {
				if err := node.Render(ctx, w); err != nil {
					return err
				}
			}
		}
		_, err = io.WriteString(w, "</"+tag+">")
		return err
	})
}
func (v *renderView) element(part string) (nativeElement, error) {
	node, err := child(v.plan, part)
	if err != nil {
		return nativeElement{}, err
	}
	return v.planned(node, part, "")
}
func (v *renderView) planned(node value.Value, slot, defaultTag string) (nativeElement, error) {
	fields, err := valueFields(node)
	if err != nil {
		return nativeElement{}, err
	}
	tag := defaultTag
	if name, ok := fields["tag"]; ok {
		tag, err = text(name)
		if err != nil {
			return nativeElement{}, err
		}
	}
	if tag != "span" && tag != "div" && tag != "input" && tag != "a" && tag != "img" {
		return nativeElement{}, fmt.Errorf("upload: unsupported native tag %q", tag)
	}
	attrs := templ.Attributes{}
	for name, own := range fields {
		if isNullish(own) || name == "tag" || name == "style" || name == "styleOrder" || name == "children" {
			continue
		}
		attr := name
		switch name {
		case "className":
			attr = "class"
		case "tabIndex":
			attr = "tabindex"
		case "crossOrigin":
			attr = "crossorigin"
		case "referrerPolicy":
			attr = "referrerpolicy"
		}
		allowed := strings.HasPrefix(name, "data-") || strings.HasPrefix(name, "aria-")
		for _, candidate := range []string{"className", "id", "name", "disabled", "type", "accept", "multiple", "capture", "tabIndex", "role", "directory", "webkitdirectory", "title", "href", "target", "rel", "download", "crossOrigin", "referrerPolicy", "src", "alt", "width", "height"} {
			if name == candidate {
				allowed = true
				break
			}
		}
		if !allowed {
			continue
		}
		switch own.Kind() {
		case "string":
			s, e := text(own)
			if e != nil {
				return nativeElement{}, e
			}
			attrs[attr] = s
		case "boolean":
			var b bool
			if e := own.Decode(&b); e != nil {
				return nativeElement{}, e
			}
			if strings.HasPrefix(attr, "aria-") || strings.HasPrefix(attr, "data-") {
				attrs[attr] = strconv.FormatBool(b)
			} else {
				attrs[attr] = b
			}
		case "number":
			n, e := own.Float64()
			if e != nil {
				return nativeElement{}, e
			}
			attrs[attr] = strconv.FormatFloat(n, 'f', -1, 64)
		}
	}
	style, exists, err := node.Lookup("style")
	if err != nil {
		return nativeElement{}, err
	}
	if exists && !isNullish(style) {
		order, err := stringsField(node, "styleOrder")
		if err != nil {
			return nativeElement{}, err
		}
		s, err := nativeStyle(slot, style, order)
		if err != nil {
			return nativeElement{}, err
		}
		v.styles = append(v.styles, s)
	}
	attrs["data-antgo-semantic-part"] = slot
	attrs["data-antgo-semantic-part-owner"] = v.rootID
	return nativeElement{tag, attrs}, nil
}
func nativeStyle(part string, data value.Value, order []string) (protocol.SemanticStyle, error) {
	fields, err := valueFields(data)
	if err != nil {
		return protocol.SemanticStyle{}, err
	}
	if order == nil {
		for name := range fields {
			order = append(order, name)
		}
		sort.Strings(order)
	}
	out := protocol.SemanticStyle{Part: part, Properties: map[string]string{}, Order: []string{}}
	for _, name := range order {
		own, ok := fields[name]
		if !ok {
			return out, fmt.Errorf("upload: missing ordered style %s", name)
		}
		if isNullish(own) {
			continue
		}
		property := cssName(name)
		var css string
		switch own.Kind() {
		case "string":
			css, err = text(own)
		case "number":
			var number float64
			number, err = own.Float64()
			css = strconv.FormatFloat(number, 'f', -1, 64)
			unitless := strings.HasPrefix(property, "--")
			for _, key := range []string{"opacity", "z-index", "font-weight", "line-height", "flex", "flex-grow", "flex-shrink", "order", "zoom", "scale", "stroke-width", "stroke-opacity", "fill-opacity"} {
				unitless = unitless || property == key
			}
			if number != 0 && !unitless {
				css += "px"
			}
		default:
			return out, fmt.Errorf("upload: invalid style value for %s", name)
		}
		if err != nil {
			return out, err
		}
		out.Properties[property] = css
		out.Order = append(out.Order, property)
	}
	return out, nil
}
func (v *renderView) body(fieldAttrs templ.Attributes) (templ.Component, error) {
	trigger, err := v.element("trigger")
	if err != nil {
		return nil, err
	}
	trigger.attrs["data-antgo-upload-trigger"] = ""
	rc, err := v.element("rc")
	if err != nil {
		return nil, err
	}
	// The plan also carries request options. Only the file input owns
	// these attributes, never its interactive wrapper.
	for _, attr := range []string{"accept", "name", "multiple", "capture", "directory", "webkitdirectory", "disabled"} {
		delete(rc.attrs, attr)
	}
	rc.attrs["data-antgo-upload-rc"] = ""
	inputPlan, err := child(v.plan, "inputProps")
	if err != nil {
		return nil, err
	}
	input, err := v.planned(inputPlan, "input", "input")
	if err != nil {
		return nil, err
	}
	input.attrs["data-antgo-upload-input"] = ""
	for name, own := range fieldAttrs {
		input.attrs[name] = own
	}
	children := v.children
	dragContainer, exists, err := v.plan.Lookup("dragContainer")
	if err != nil {
		return nil, err
	}
	if exists && !isNullish(dragContainer) {
		props, err := child(dragContainer, "props")
		if err != nil {
			return nil, err
		}
		attrs, err := v.planned(props, "dragContainer", "div")
		if err != nil {
			return nil, err
		}
		children = htmlNode(attrs.tag, attrs.attrs, children)
	}
	rcNode := htmlNode(rc.tag, rc.attrs, htmlNode("input", input.attrs), children)
	listPlan, err := child(v.plan, "list")
	if err != nil {
		return nil, err
	}
	enabled, err := boolField(listPlan, "enabled")
	if err != nil {
		return nil, err
	}
	triggerNode := htmlNode(trigger.tag, trigger.attrs, rcNode)
	placement, err := optionalText(v.plan, "triggerPlacement")
	if err != nil {
		return nil, err
	}
	if placement != "root" && placement != "list" {
		return nil, fmt.Errorf("upload: missing or invalid trigger placement")
	}
	items := []templ.Component{}
	if placement == "root" {
		items = append(items, triggerNode)
	}
	if enabled {
		list, err := v.planned(listPlan, "list", "div")
		if err != nil {
			return nil, err
		}
		list.attrs["data-antgo-upload-list"] = ""
		rows, err := child(v.plan, "items")
		if err != nil {
			return nil, err
		}
		length, err := rows.Len()
		if err != nil {
			return nil, err
		}
		bodies := []templ.Component{}
		for i := 0; i < length; i++ {
			row, _, err := rows.Lookup(i)
			if err != nil {
				return nil, err
			}
			body, err := v.row(row)
			if err != nil {
				return nil, err
			}
			bodies = append(bodies, body)
		}
		if placement == "list" {
			bodies = append(bodies, triggerNode)
		}
		items = append(items, htmlNode(list.tag, list.attrs, bodies...))
	} else if placement == "list" {
		return nil, fmt.Errorf("upload: trigger requires the declared list outlet")
	}
	prototypes, err := v.prototypes()
	if err != nil {
		return nil, err
	}
	items = append(items, prototypes)
	if v.contents != nil {
		items = append(items, v.contents.templates())
	}
	return render.Group(items...), nil
}
func rowOwner(publicID, uid string) string {
	sum := sha256.Sum256([]byte(uid))
	return publicID + "-file-" + hex.EncodeToString(sum[:12])
}

// Icon plans contain only the pinned list's native wrappers and default glyphs.
// Plain metadata objects never acquire rendering or component capabilities.
func (v *renderView) iconNode(plan value.Value, slot string, root bool) (templ.Component, error) {
	switch plan.Kind() {
	case "undefined", "null", "boolean":
		return templ.NopComponent, nil
	case "string":
		text, err := text(plan)
		if err != nil {
			return nil, err
		}
		return plainText(text), nil
	case "number":
		number, err := plan.Float64()
		if err != nil {
			return nil, err
		}
		return plainText(strconv.FormatFloat(number, 'f', -1, 64)), nil
	case "array":
		length, err := plan.Len()
		if err != nil {
			return nil, err
		}
		nodes := []templ.Component{}
		for i := 0; i < length; i++ {
			item, exists, err := plan.Lookup(i)
			if err != nil {
				return nil, err
			}
			if !exists {
				continue
			}
			node, err := v.iconNode(item, slot+"-"+strconv.Itoa(i), false)
			if err != nil {
				return nil, err
			}
			nodes = append(nodes, node)
		}
		return render.Group(nodes...), nil
	case "object":
		marker, exists, err := plan.Lookup("__uploadNode")
		if err != nil {
			return nil, err
		}
		var source bool
		if !exists || marker.Decode(&source) != nil || !source {
			return nil, fmt.Errorf("upload: thumbnail requires a native node plan")
		}
		kind, err := optionalText(plan, "type")
		if err != nil {
			return nil, err
		}
		if kind == "AntgoUploadContent" {
			props, err := child(plan, "props")
			if err != nil {
				return nil, err
			}
			source, err := optionalText(props, "source")
			if err != nil {
				return nil, err
			}
			if v.contents == nil || v.contents.bySource[source] == nil {
				return nil, fmt.Errorf("upload: unknown Go content source")
			}
			entry := v.contents.bySource[source]
			return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				body, err := entry.render(ctx)
				if err != nil {
					return err
				}
				_, err = io.WriteString(w, body)
				return err
			}), nil
		}
		if strings.HasSuffix(kind, "Outlined") {
			return glyph(kind, strings.HasPrefix(slot, "action-icon-"))
		}
		if kind != "div" && kind != "span" && kind != "a" && kind != "img" {
			return nil, fmt.Errorf("upload: unsupported thumbnail element %q", kind)
		}
		props, err := child(plan, "props")
		if err != nil {
			return nil, err
		}
		element, err := v.planned(props, slot, kind)
		if err != nil {
			return nil, err
		}
		if root {
			element.attrs["data-antgo-upload-part"] = "icon"
		}
		if kind == "img" {
			element.attrs["data-antgo-upload-part"] = "thumbnail"
		}
		var children templ.Component
		body, exists, err := props.Lookup("children")
		if err != nil {
			return nil, err
		}
		if exists {
			children, err = v.iconNode(body, slot+"-child", false)
			if err != nil {
				return nil, err
			}
		}
		return htmlNode(kind, element.attrs, children), nil
	default:
		return nil, fmt.Errorf("upload: unsupported thumbnail plan")
	}
}

func (v *renderView) row(plan value.Value) (templ.Component, error) {
	uid, err := optionalText(plan, "uid")
	if err != nil {
		return nil, err
	}
	owner := rowOwner(v.id, uid)
	outerClass, err := optionalText(plan, "rootClass")
	if err != nil {
		return nil, err
	}
	class, err := optionalText(plan, "className")
	if err != nil {
		return nil, err
	}
	namePlan, err := child(plan, "nameProps")
	if err != nil {
		return nil, err
	}
	name, err := v.planned(namePlan, "name-"+owner, "")
	if err != nil {
		return nil, err
	}
	name.attrs["data-antgo-upload-part"] = "name"
	displayName, err := optionalText(plan, "displayName")
	if err != nil {
		return nil, err
	}
	iconPlan, err := child(plan, "icon")
	if err != nil {
		return nil, err
	}
	icon, err := v.iconNode(iconPlan, "icon-"+owner, true)
	if err != nil {
		return nil, err
	}
	nameChildren := []templ.Component{plainText(displayName)}
	if extra, exists, e := plan.Lookup("extra"); e != nil {
		return nil, e
	} else if exists && !isNullish(extra) {
		node, e := v.iconNode(extra, "extra-"+owner, false)
		if e != nil {
			return nil, e
		}
		nameChildren = append(nameChildren, node)
	}
	body := []templ.Component{icon, htmlNode(name.tag, name.attrs, nameChildren...)}
	actionsPlan, err := child(plan, "actions")
	if err != nil {
		return nil, err
	}
	if !isNullish(actionsPlan) {
		actions, err := v.planned(actionsPlan, "actions-"+owner, "span")
		if err != nil {
			return nil, err
		}
		actions.attrs["data-antgo-upload-part"] = "actions"
		order, err := stringsField(plan, "actionOrder")
		if err != nil {
			return nil, err
		}
		controls := []templ.Component{}
		for _, role := range order {
			if role == "preview" {
				previewPlan, err := child(plan, "previewLink")
				if err != nil {
					return nil, err
				}
				link, err := v.planned(previewPlan, "preview-"+owner, "a")
				if err != nil {
					return nil, err
				}
				if link.tag != "a" {
					return nil, fmt.Errorf("upload: preview action requires the native link")
				}
				link.attrs["data-antgo-upload-control"] = "preview"
				link.attrs["data-antgo-upload-part"] = "preview"
				previewIcon, err := child(previewPlan, "children")
				if err != nil {
					return nil, err
				}
				eye, err := v.iconNode(previewIcon, "preview-icon-"+owner, false)
				if err != nil {
					return nil, err
				}
				controls = append(controls, htmlNode("a", link.attrs, eye))
			} else if role == "download" || role == "remove" {
				props, err := child(plan, role+"ButtonProps")
				if err != nil {
					return nil, err
				}
				control, err := v.actionButton(owner+"-"+role+"-button", role, props)
				if err != nil {
					return nil, err
				}
				controls = append(controls, control)
			} else {
				return nil, fmt.Errorf("upload: unknown native action %q", role)
			}
		}
		body = append(body, htmlNode(actions.tag, actions.attrs, controls...))
	}
	show, err := boolField(plan, "showProgress")
	if err != nil {
		return nil, err
	}
	if show {
		props, err := child(plan, "progressProps")
		if err != nil {
			return nil, err
		}
		node, err := v.progressNode(owner+"-progress", props)
		if err != nil {
			return nil, err
		}
		body = append(body, htmlNode("div", templ.Attributes{"class": v.prefix + "-list-item-progress", "data-antgo-upload-part": "progress"}, node))
	}
	innerAttrs := templ.Attributes{"class": class, "data-antgo-upload-part": "item", "data-antgo-semantic-part": "item", "data-antgo-semantic-part-owner": v.rootID}
	style, exists, err := plan.Lookup("style")
	if err != nil {
		return nil, err
	}
	innerStyle := semantic.Style{}
	if exists && !isNullish(style) {
		order, err := stringsField(plan, "styleOrder")
		if err != nil {
			return nil, err
		}
		s, err := nativeStyle("item-"+owner, style, order)
		if err != nil {
			return nil, err
		}
		v.styles = append(v.styles, s)
		innerStyle = semantic.Style(s.Properties)
		innerAttrs["data-antgo-semantic-part"] = "item-" + owner
	}
	var inner templ.Component = htmlNode("div", innerAttrs, body...)
	title, exists, err := plan.Lookup("tooltipTitle")
	if err != nil {
		return nil, err
	}
	if exists && !isNullish(title) {
		node, err := scalarContent(title)
		if err != nil {
			return nil, err
		}
		inner = errorTooltip(owner+"-error", node, class, innerStyle, render.Group(body...))
	}
	if v.contents != nil {
		for _, source := range v.contents.sources {
			if source.wire.Uid != uid || source.wire.Role != "item" {
				continue
			}
			origin := inner
			inner = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				custom, err := source.render(ctx)
				if err != nil {
					return err
				}
				var marker bytes.Buffer
				if err = originOutlet(source.role.PhysicalOwner).Render(ctx, &marker); err != nil {
					return err
				}
				outlet := marker.String()
				if count := strings.Count(custom, outlet); count > 1 {
					return fmt.Errorf("upload: ItemRender Origin can be rendered once")
				} else if count == 1 {
					var rendered bytes.Buffer
					if err = origin.Render(ctx, &rendered); err != nil {
						return err
					}
					custom = strings.Replace(custom, outlet, rendered.String(), 1)
				}
				_, err = io.WriteString(w, custom)
				return err
			})
			break
		}
	}
	return htmlNode("div", templ.Attributes{"id": owner, "class": outerClass, "data-antgo-upload-uid": uid}, inner), nil
}
func (v *renderView) prototypes() (templ.Component, error) {
	removeProps, err := child(v.plan, "prototypeRemoveButtonProps")
	if err != nil {
		return nil, err
	}
	remove, err := v.actionButton(v.id+"-prototype-remove-button", "remove", removeProps)
	if err != nil {
		return nil, err
	}
	downloadProps, err := child(v.plan, "prototypeDownloadButtonProps")
	if err != nil {
		return nil, err
	}
	download, err := v.actionButton(v.id+"-prototype-download-button", "download", downloadProps)
	if err != nil {
		return nil, err
	}
	progressProps, err := child(v.plan, "prototypeProgressProps")
	if err != nil {
		return nil, err
	}
	progress, err := v.progressNode(v.id+"-prototype-progress", progressProps)
	if err != nil {
		return nil, err
	}
	error := errorTooltip(v.id+"-prototype-error", content.Text(""), v.prefix+"-list-item", nil, htmlNode("template", templ.Attributes{"data-antgo-upload-outlet": "", "data-antgo-upload-error-outlet": ""}))
	result := []templ.Component{htmlNode("template", templ.Attributes{"data-antgo-upload-prototype": "remove"}, remove), htmlNode("template", templ.Attributes{"data-antgo-upload-prototype": "download"}, download), htmlNode("template", templ.Attributes{"data-antgo-upload-prototype": "error"}, error), htmlNode("template", templ.Attributes{"data-antgo-upload-prototype": "progress"}, progress)}
	for _, name := range []string{"LoadingOutlined", "PaperClipOutlined", "EyeOutlined", "PictureOutlined", "FileOutlined", "DeleteOutlined", "DownloadOutlined"} {
		icon, err := glyph(name, false)
		if err != nil {
			return nil, err
		}
		result = append(result, htmlNode("template", templ.Attributes{"data-antgo-upload-icon": name}, icon))
	}
	return render.Group(result...), nil
}
func plainText(text string) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		_, err := io.WriteString(w, templ.EscapeString(text))
		return err
	})
}
func glyph(name string, action bool) (templ.Component, error) {
	var attrs templ.Attributes
	if action {
		attrs = templ.Attributes{"tabindex": "-1"}
	}
	switch name {
	case "LoadingOutlined":
		return icons.Builtin("loading", attrs), nil
	case "PaperClipOutlined":
		return icons.Builtin("paper-clip", attrs), nil
	case "DeleteOutlined":
		return icons.Builtin("delete", attrs), nil
	case "DownloadOutlined":
		return icons.Builtin("download", attrs), nil
	case "EyeOutlined":
		return icons.Builtin("eye", attrs), nil
	case "PictureOutlined":
		return icons.Builtin("picture", attrs), nil
	case "FileOutlined":
		return icons.Builtin("file", attrs), nil
	default:
		return nil, fmt.Errorf("upload: unsupported native glyph %q", name)
	}
}
func (v *renderView) actionButton(id, role string, props value.Value) (templ.Component, error) {
	t, err := optionalText(props, "type")
	if err != nil {
		return nil, err
	}
	size, err := optionalText(props, "size")
	if err != nil {
		return nil, err
	}
	class, err := optionalText(props, "className")
	if err != nil {
		return nil, err
	}
	disabled, err := boolField(props, "disabled")
	if err != nil {
		return nil, err
	}
	title, err := optionalText(props, "title")
	if err != nil {
		return nil, err
	}
	var icon, children templ.Component
	iconPlan, hasIcon, err := props.Lookup("icon")
	if err != nil {
		return nil, err
	}
	if hasIcon && !isNullish(iconPlan) {
		icon, err = v.iconNode(iconPlan, "action-icon-"+id, false)
		if err != nil {
			return nil, err
		}
	}
	if body, exists, e := props.Lookup("children"); e != nil {
		return nil, e
	} else if exists {
		children, err = v.iconNode(body, "action-child-"+id, false)
		if err != nil {
			return nil, err
		}
	}
	attrs := templ.Attributes{"title": title}
	label, exists, err := props.Lookup("aria-label")
	if err != nil {
		return nil, err
	}
	if exists && !isNullish(label) {
		s, err := text(label)
		if err != nil {
			return nil, err
		}
		attrs["aria-label"] = s
	}
	node := button.New(button.Props{ID: id, Type: button.Type(t), Size: button.Size(size), Class: class, Disabled: option.Some(disabled), Attrs: attrs, Icon: icon}, children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return node.Render(buttonfamily.With(ctx, buttonfamily.Frame{Component: "button", TransientDisabled: true, Attributes: templ.Attributes{"data-antgo-upload-control": role}}), w)
	}), nil
}
func errorTooltip(id string, title content.Node, class string, style semantic.Style, body templ.Component) templ.Component {
	trigger := func(attrs templ.Attributes, children templ.Component) templ.Component {
		attrs["data-antgo-upload-part"] = "item"
		attrs["data-antgo-upload-error-trigger"] = ""
		return element.HTML("div")(attrs, children)
	}
	return tooltip.New(tooltip.Props{ID: id, TriggerID: id + "-trigger", ContentID: id + "-content", Title: title, PopupContainer: "#" + themestyle.Escape(strings.TrimSuffix(id, "-error")), RenderTrigger: trigger, TriggerClass: class, TriggerStyle: style}, body)
}
func scalarContent(v value.Value) (content.Node, error) {
	switch v.Kind() {
	case "string":
		s, e := text(v)
		return content.Text(s), e
	case "number":
		n, e := v.Float64()
		return content.Number(n), e
	case "null", "undefined":
		return content.Null(), nil
	case "boolean":
		var b bool
		e := v.Decode(&b)
		return content.Bool(b), e
	default:
		return content.Node{}, fmt.Errorf("upload: unsupported scalar tooltip title")
	}
}
func (v *renderView) progressNode(id string, props value.Value) (templ.Component, error) {
	if isNullish(props) {
		return nil, fmt.Errorf("upload: missing native Progress props")
	}
	p, err := progress.PropsFromNative(props)
	if v.progress != nil {
		p, err = progress.OverlayNative(*v.progress, props)
	}
	if err != nil {
		return nil, err
	}
	p.ID, p.Ref = id, progress.Ref{}
	return progress.NewParent(p), nil
}
