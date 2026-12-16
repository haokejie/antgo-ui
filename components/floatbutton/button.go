package floatbutton

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/floatbuttonstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"reflect"
	"strconv"
)

type buttonControl struct{ TriggerOwner, BackTopOwner string }

var buttonParts = []string{"root", "icon", "content"}

func mergedContent(p Props) content.Node {
	if !p.Content.IsNullish() {
		return p.Content
	}
	return p.Description
}
func mergedIcon(p Props) content.Node {
	icon := p.Icon
	if !mergedContent(p).Renderable() && !icon.Truthy() {
		return content.View(icons.Builtin("file-text", nil))
	}
	return icon
}

func buttonSemantics(ctx context.Context, p Props, frame *groupFrame, prefix string) (semantic.ClassNames, []protocol.SemanticStyle, error) {
	local := semantic.Slots{}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(p)}))
	}
	for _, slots := range []semantic.Slots{{ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err := semanticstyles.ValidateSlots(slots, buttonParts...); err != nil {
			return nil, nil, err
		}
	}
	parent := semantic.ClassNames{}
	inherited := []protocol.SemanticStyle{}
	if frame != nil {
		parent = frame.ClassNames
		inherited = frame.Styles
	}
	classes := semanticstyles.MergeClasses(semantic.ClassNames{"icon": prefix + "-icon", "content": prefix + "-content"}, parent, p.ClassNames, local.ClassNames)
	styles := []protocol.SemanticStyle{}
	for _, part := range buttonParts {
		styles = append(styles, semanticstyles.MergeOrderedStyles(part, partStyle(inherited, part), semanticstyles.OrderedStyle(part, p.Styles[part], local.Styles[part])))
	}
	state := protocol.SemanticState{Key: "static", ClassNames: classes, Styles: styles}
	return classes, styles, semanticstyles.Validate([]protocol.SemanticState{state}, buttonParts...)
}

func validateProps(p Props) error {
	if p.Type != "" && p.Type != Default && p.Type != Primary {
		return fmt.Errorf("floatbutton: Type must be default or primary")
	}
	if p.Shape != "" && p.Shape != Circle && p.Shape != Square {
		return fmt.Errorf("floatbutton: Shape must be circle or square")
	}
	if p.Disabled.IsNull() {
		return fmt.Errorf("floatbutton: Disabled cannot be null")
	}
	for _, node := range []content.Node{p.Icon, p.Content, p.Description} {
		if err := node.Validate(); err != nil {
			return err
		}
	}
	return render.Attributes(p.Attrs, "id", "class", "style")
}

func stringPointer(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

func New(props Props, _ ...templ.Component) templ.Component { return newButton(props, buttonControl{}) }

func newButton(props Props, control buttonControl) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		p := cloneProps(frozen)
		if err := validateProps(p); err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("floatbutton: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		if p.Type == "" {
			p.Type = Default
		}
		if p.Shape == "" {
			p.Shape = Circle
		}
		frame := currentGroup(ctx)
		individual := true
		if frame != nil {
			p.Shape = Shape(frame.Shape)
			individual = frame.Individual
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "float-btn", p.PrefixCls)
		if err != nil {
			return err
		}
		classes, styles, err := buttonSemantics(ctx, p, frame, prefix)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		warnings := []protocol.DevWarning{}
		if p.Shape == Circle && mergedContent(p).Renderable() {
			warnings = append(warnings, devwarning.Add(ctx, "FloatButton", "usage", "supported only when `shape` is `square`. Due to narrow space for text, short sentence is recommended.", true)...)
		}
		if p.Description.Truthy() {
			warnings = append(warnings, devwarning.Add(ctx, "FloatButton", "deprecated", "`description` is deprecated. Please use `content` instead.", false)...)
		}
		providerClass := ""
		autoSpace := true
		if defaults := configuration.ButtonSemantic(settings.Button); defaults != nil {
			providerClass = defaults.Class
		}
		if settings.Button != nil {
			autoSpace = settings.Button.AutoInsertSpace.Or(true)
		}
		wire := protocol.FloatButtonConfig{Prefix: prefix, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: zero, CallerClass: templ.Classes(p.Class, p.RootClass, classes["root"], providerClass).String(), Warnings: warnings, TriggerOwner: stringPointer(control.TriggerOwner), BackTopOwner: stringPointer(control.BackTopOwner)}
		encoded, err := protocol.Marshal("FloatButtonConfig", wire)
		if err != nil {
			return err
		}
		baseClass := templ.Classes(prefix, prefix+"-css-var", prefix+"-"+string(p.Type), prefix+"-"+string(p.Shape), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-individual", individual), templ.KV(prefix+"-icon-only", !mergedContent(p).Renderable()), p.Class, p.RootClass, hash).String()
		icon := mergedIcon(p)
		var iconComponent templ.Component
		if icon.Truthy() {
			iconComponent = contents.Render(icon, nil)
		}
		body := []templ.Component{contents.Render(mergedContent(p), nil)}
		if p.Badge != nil {
			if p.Badge.BindDot.IsSet() {
				return fmt.Errorf("floatbutton: Badge.BindDot requires a Go Region update")
			}
			b := sanitizedBadge(*p.Badge)
			b.Class = templ.Classes(b.Class, prefix+"-badge", templ.KV(prefix+"-badge-dot", b.Dot.Or(false))).String()
			body = append(body, badge.New(b))
		}
		base := button.Props{ID: p.ID, Key: p.Key, Class: baseClass, Attrs: maps.Clone(p.Attrs), Type: p.Type, Shape: p.Shape, Size: button.Large, Disabled: p.Disabled, OnClick: p.OnClick, HTMLType: p.HTMLType, Href: p.Href, Target: p.Target, Icon: iconComponent, HasContent: option.Some(mergedContent(p).Renderable() || p.Badge != nil), ClassNames: button.Semantic{Root: classes["root"], Icon: classes["icon"], Content: classes["content"]}, Style: maps.Clone(p.Style), Events: p.Events}
		direct := func(forwarded templ.Attributes) templ.Component {
			return templ.ComponentFunc(func(call context.Context, out io.Writer) error {
				props := base
				attrs := maps.Clone(forwarded)
				if attrs == nil {
					attrs = templ.Attributes{}
				}
				if id, ok := attrs["id"].(string); ok {
					if props.ID != "" && props.ID != id {
						return fmt.Errorf("floatbutton: Tooltip trigger ID disagrees")
					}
					props.ID = id
					delete(attrs, "id")
				}
				if class, ok := attrs["class"].(string); ok {
					props.Class = templ.Classes(props.Class, class).String()
					delete(attrs, "class")
				}
				attrs["data-antgo-float-kind"] = "button"
				attrs["data-antgo-float-props"] = string(encoded)
				attrs["data-antgo-button-family"] = "floatbutton"
				attrs["data-antgo-float-auto-space"] = strconv.FormatBool(autoSpace)
				adapter := buttonfamily.Frame{Component: "floatbutton", SkipProviderSemantic: true, Attributes: attrs, OrderedStyles: styles}
				return button.New(props, body...).Render(buttonfamily.With(call, adapter), out)
			})
		}
		tip, err := tooltipProps(p.Tooltip)
		if err != nil {
			return err
		}
		component := direct(nil)
		if tip != nil {
			if p.ID != "" {
				tip.TriggerID = p.ID
				if tip.ID == "" {
					tip.ID = p.ID + "-tooltip"
				}
			}
			tip.RenderTrigger = func(attrs templ.Attributes, _ templ.Component) templ.Component { return direct(attrs) }
			component = tooltip.New(*tip)
		}
		if err = component.Render(ctx, w); err != nil {
			return err
		}
		// FloatButton's -998 structural hook follows Button's -999 hook.
		if !zero && render.FragmentID(ctx) == "" {
			return scope.RegisterSharedStyle(floatbuttonstyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), floatbuttonstyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls))
		}
		return nil
	})
}

func tooltipProps(input any) (*tooltip.Props, error) {
	var node content.Node
	switch tip := input.(type) {
	case nil:
		return nil, nil
	case tooltip.Props:
		copy := cloneTooltip(tip)
		return &copy, nil
	case *tooltip.Props:
		if tip == nil {
			return nil, nil
		}
		copy := cloneTooltip(*tip)
		return &copy, nil
	case content.Node:
		node = tip
	case string:
		node = content.Text(tip)
	case bool:
		node = content.Bool(tip)
	default:
		r := reflect.ValueOf(input)
		switch r.Kind() {
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
			node = content.Number(float64(r.Int()))
		case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
			node = content.Number(float64(r.Uint()))
		case reflect.Float32, reflect.Float64:
			node = content.Number(r.Float())
		default:
			return nil, fmt.Errorf("floatbutton: Tooltip requires tooltip.Props or content")
		}
	}
	if err := node.Validate(); err != nil {
		return nil, err
	}
	if !node.Renderable() {
		return nil, nil
	}
	return &tooltip.Props{Title: node}, nil
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("floatbutton-static")
		return nil
	})
}
