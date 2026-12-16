package element

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/searchcontrol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"reflect"
	"slices"
	"strings"

	"github.com/a-h/templ"
)

// Props describes a native container or input with owned CSP styles and DOM events.
// Disabled and DisabledWhen apply to a native button or input; its HTML type is left to
// Attrs and retains the browser's submit default when omitted.
type Props struct {
	ID, Class    string
	Attrs        templ.Attributes
	Style        semantic.Style
	Events       event.DOMEvents
	Disabled     option.Value[bool]
	DisabledWhen state.Condition
}

type nativeElement struct {
	name          string
	props         Props
	children      []templ.Component
	legacy        bool
	buttonContent *buttonfamily.ContentPart
}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.Events = slices.Clone(p.Events)
	return p
}

// New retains a declarative element identity, including lazy Go/templ children.
// Input.Search can clone a native button declaration without parsing its HTML.
func New(name string, props Props, children ...templ.Component) templ.Component {
	return &nativeElement{name: name, props: cloneProps(props), children: slices.Clone(children)}
}

// AntGoWithRootClass clones the declaration, keeping the original element and
// its children available for independent renders.
func (node *nativeElement) AntGoWithRootClass(class string) templ.Component {
	next := *node
	next.props = cloneProps(node.props)
	if next.legacy {
		if next.props.Attrs == nil {
			next.props.Attrs = templ.Attributes{}
		}
		next.props.Attrs["class"] = class
	} else {
		next.props.Class = class
	}
	return &next
}

// AntGoButtonContent leaves the caller's native element reusable in other slots.
func (node *nativeElement) AntGoButtonContent(part buttonfamily.ContentPart) templ.Component {
	next := *node
	next.buttonContent = &part
	return &next
}

func (node *nativeElement) AntGoSearchClone(override searchcontrol.Override) (searchcontrol.Clone, bool, error) {
	if node.name != "button" {
		return searchcontrol.Clone{}, false, nil
	}
	p := cloneProps(node.props)
	if p.Disabled.IsNull() {
		return searchcontrol.Clone{}, true, fmt.Errorf("element: disabled cannot be null")
	}
	if node.legacy {
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return searchcontrol.Clone{}, true, err
		}
		p.Attrs = maps.Clone(attrs)
		owned := map[string]bool{}
		for name, value := range attrs {
			lower := strings.ToLower(name)
			if lower != "id" && lower != "class" && lower != "disabled" {
				continue
			}
			if owned[lower] {
				return searchcontrol.Clone{}, true, fmt.Errorf("element: duplicate native %s attribute", lower)
			}
			owned[lower] = true
			if name != lower {
				delete(p.Attrs, name)
				p.Attrs[lower] = value
			}
		}
		if value, exists := p.Attrs["id"]; exists {
			var ok bool
			p.ID, ok = value.(string)
			if !ok {
				return searchcontrol.Clone{}, true, fmt.Errorf("element: cloned button id must be a string")
			}
			delete(p.Attrs, "id")
		}
		if value, exists := p.Attrs["class"]; exists {
			p.Class = templ.Classes(value).String()
			delete(p.Attrs, "class")
		}
		if value, exists := p.Attrs["disabled"]; exists {
			flag, err := nativeBooleanAttribute(value)
			if err != nil {
				return searchcontrol.Clone{}, true, err
			}
			p.Disabled = option.Some(flag)
			delete(p.Attrs, "disabled")
		}
	}
	if p.ID == "" {
		p.ID = override.ID
	}
	p.Disabled = option.Some(override.Disabled || p.Disabled.Or(false) || override.Loading)
	p.DisabledWhen = searchcontrol.Condition(override.DisabledWhen, p.DisabledWhen)
	return searchcontrol.Clone{Component: New("button", p, node.children...), ID: p.ID, Kind: "native"}, true, nil
}

func nativeBooleanAttribute(value any) (bool, error) {
	if value == nil {
		return false, nil
	}
	switch value := value.(type) {
	case bool:
		return value, nil
	case *bool:
		return value != nil && *value, nil
	case templ.KeyValue[string, bool]:
		return value.Value, nil
	case templ.KeyValue[bool, bool]:
		return value.Key && value.Value, nil
	case func() bool:
		return value(), nil
	case string, int, int8, int16, int32, int64, uint, uint8, uint16, uint32, uint64, uintptr, float32, float64, complex64, complex128:
		return true, nil
	case *string, *int, *int8, *int16, *int32, *int64, *uint, *uint8, *uint16, *uint32, *uint64, *uintptr, *float32, *float64, *complex64, *complex128:
		return !reflect.ValueOf(value).IsNil(), nil
	default:
		return false, fmt.Errorf("element: unsupported native disabled attribute %T", value)
	}
}

func (node *nativeElement) Render(ctx context.Context, w io.Writer) error {
	if !tagName.MatchString(node.name) {
		return fmt.Errorf("element: invalid HTML tag %q", node.name)
	}
	voidInput := node.name == "input"
	if !voidInput && !strings.Contains(containers, " "+node.name+" ") && !strings.Contains(node.name, "-") {
		return fmt.Errorf("element: %q is not a managed HTML container", node.name)
	}
	if node.legacy {
		ctx = templ.ClearChildren(ctx)
	}
	ctx, children := render.Children(ctx, node.children)
	if voidInput {
		for _, child := range children {
			if child == nil {
				continue
			}
			v := reflect.ValueOf(child)
			if v.Kind() == reflect.Func && v.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer() {
				continue
			}
			return fmt.Errorf("element: input cannot have children")
		}
	}
	p := cloneProps(node.props)
	attrs := p.Attrs
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	if !node.legacy {
		if err := render.Attributes(attrs, "id", "class", "disabled"); err != nil {
			return err
		}
		if p.Disabled.IsNull() || node.name != "button" && node.name != "input" && (p.Disabled.IsSet() || p.DisabledWhen.IsSet()) {
			return fmt.Errorf("element: invalid disabled declaration")
		}
		var search *searchcontrol.Control
		ctx, search = searchcontrol.Consume(ctx)
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, p.ID, "element", key.Value{})
		if err != nil {
			return err
		}
		condition, initialDisabled, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		listeners, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		states := []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": p.Style})}}
		if err := semanticstyles.Validate(states, "root"); err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSS(id, states)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		config := protocol.ElementConfig{Tag: node.name, Disabled: p.Disabled.Or(false), DisabledWhen: condition, Events: listeners, Semantics: states}
		encoded, err := protocol.Marshal("ElementConfig", config)
		if err != nil {
			return err
		}
		attrs["id"], attrs["class"] = id, p.Class
		attrs["data-antgo-component"], attrs["data-antgo-props"] = "element", string(encoded)
		attrs["data-antgo-semantic-owner"], attrs["data-antgo-semantic-state"] = id, "static"
		attrs["data-antgo-state-key"] = render.StateKey(p.ID, key.Value{})
		attrs["data-antgo-reset"] = "false"
		attrs["data-antgo-theme"], err = render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if node.name == "button" || node.name == "input" {
			attrs["disabled"] = p.Disabled.Or(false) || initialDisabled
		}
		for name, value := range search.Attributes() {
			attrs[name] = value
		}
		scope.Require("element")
	}
	if part := node.buttonContent; part != nil {
		own := ""
		if cls := attrs["class"]; cls != nil {
			own = templ.Classes(cls).String()
		}
		fixed := strings.TrimSpace(own + " " + part.FixedClass)
		if cls := strings.TrimSpace(own + " " + part.Class); cls != "" {
			attrs["class"] = cls
		}
		attrs["data-antgo-button-fixed-class"] = fixed
		attrs["data-antgo-button-part"] = "content"
		attrs["data-antgo-button-part-owner"] = part.Owner
		attrs["data-antgo-part"] = "button-content"
		maps.Copy(attrs, compact.SearchPart(part.SearchOwner, "button.content", fixed))
		spaced := false
		if part.AutoSpace && !voidInput {
			var b bytes.Buffer
			if err := render.Group(children...).Render(ctx, &b); err != nil {
				return err
			}
			label, inserted := buttonfamily.SpaceLabel(b.String())
			spaced = inserted
			children = []templ.Component{templ.Raw(label)}
		}
		attrs["data-antgo-btn-spaced"] = fmt.Sprint(spaced)
	}
	nativeAttrs, err := render.NativeAttributes(attrs)
	if err != nil {
		return err
	}
	if _, err = io.WriteString(w, "<"+node.name); err != nil {
		return err
	}
	if err = templ.RenderAttributes(ctx, w, nativeAttrs); err != nil {
		return err
	}
	if _, err = io.WriteString(w, ">"); err != nil {
		return err
	}
	if voidInput {
		return nil
	}
	if err = render.Group(children...).Render(ctx, w); err != nil {
		return err
	}
	_, err = io.WriteString(w, "</"+node.name+">")
	return err
}
