package dropdown

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"

	"github.com/a-h/templ"
)

type triggerSlotKey struct{}
type triggerSlot struct {
	attrs    templ.Attributes
	consumed bool
}
type triggerButton struct {
	props    button.Props
	children []templ.Component
}

// TriggerButton是ButtonsRender中可替换的真实右按钮声明，继承Dropdown的触发属性。
func TriggerButton(props button.Props, children ...templ.Component) templ.Component {
	p := props
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.Events = slices.Clone(p.Events)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	return triggerButton{p, slices.Clone(children)}
}
func (b triggerButton) Render(ctx context.Context, w io.Writer) error {
	slot, _ := ctx.Value(triggerSlotKey{}).(*triggerSlot)
	if slot == nil {
		return button.New(b.props, b.children...).Render(ctx, w)
	}
	if slot.consumed {
		return fmt.Errorf("dropdown: right trigger may render only once")
	}
	slot.consumed = true
	return ButtonTrigger(b.props)(slot.attrs, render.Group(b.children...)).Render(context.WithValue(ctx, triggerSlotKey{}, (*triggerSlot)(nil)), w)
}

// Button复用Space.Compact和两个真实Button。右按钮声明直接接收触发属性；其他Go内容按无ref组件包入真实span。
func Button(props ButtonProps, children ...templ.Component) templ.Component {
	frozen := props
	frozen.Props = cloneProps(props.Props)
	frozen.Attrs = maps.Clone(props.Attrs)
	frozen.Style = maps.Clone(props.Style)
	nodes := slices.Clone(children)
	var declaredMenu Props
	declaredMenu = frozen.Props
	// 在声明边界捕获Menu内容；方向和Compact上下文仍在真实渲染时解析。
	declaredMenu.button = true
	if declaredMenu.Menu != nil && declaredMenu.Menu.Items != nil {
		declaredMenu.preparedMenu = menu.New(*declaredMenu.Menu)
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := frozen
		if p.Type == "" {
			p.Type = button.Default
		}
		if p.Title.IsNull() {
			return fmt.Errorf("dropdown: Button Title cannot be null")
		}
		ctx, actual := render.Children(ctx, nodes)
		if p.Child.IsSet() && slices.ContainsFunc(actual, hasChild) {
			return fmt.Errorf("dropdown: Button Child and children are exclusive")
		}
		body := render.Group(actual...)
		if p.Child.IsSet() {
			body = contents.Render(p.Child, nil)
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "dropdown", p.PrefixCls)
		if err != nil {
			return err
		}
		leftAttrs := templ.Attributes{}
		if title, ok := p.Title.Get(); ok {
			leftAttrs["title"] = title
		}
		left := button.New(button.Props{Type: p.Type, Danger: p.Danger, Disabled: p.Disabled, Loading: p.Loading, OnClick: p.OnClick, HTMLType: p.HTMLType, Href: p.Href, Attrs: leftAttrs}, body)
		icon := p.Icon
		if !icon.IsSet() {
			icon = content.View(icons.Builtin("ellipsis", nil))
		}
		if err = icon.Validate(); err != nil {
			return err
		}
		right := TriggerButton(button.Props{Type: p.Type, Danger: p.Danger, Icon: contents.Render(icon, nil)})
		buttons := []templ.Component{left, right}
		if p.ButtonsRender != nil {
			buttons = p.ButtonsRender(slices.Clone(buttons))
		}
		var renderedLeft, renderedRight templ.Component
		if len(buttons) > 0 {
			renderedLeft = buttons[0]
		}
		if len(buttons) > 1 {
			renderedRight = buttons[1]
		}
		drop := cloneProps(declaredMenu)
		// 固定Dropdown.Button只把此集合传给Dropdown；其余props属于Compact。
		drop.Class = ""
		drop.RootClass = ""
		drop.PrefixCls = ""
		drop.Events = nil
		drop.TriggerAttrs = nil
		drop.TriggerClass = ""
		drop.Child = content.Node{}
		drop.ChildDisabled = option.Value[bool]{}
		drop.ClassNames = semantic.ClassNames{"root": p.OverlayClass.Or("")}
		drop.Styles = semantic.Styles{"root": maps.Clone(p.OverlayStyle)}
		drop.ResolveSemantic = nil
		drop.OverlayClass = option.Value[string]{}
		drop.OverlayStyle = nil
		drop.TransitionName = option.Value[string]{}
		drop.OpenClass = option.Value[string]{}
		drop.AutoAdjustOverflow = option.Value[bool]{}
		drop.Overflow = nil
		drop.ForceRender = false
		if drop.PopupRender == nil {
			drop.PopupRender = drop.DropdownRender
		}
		drop.DropdownRender = nil
		if _, ok := renderedRight.(triggerButton); ok {
			drop.RenderTrigger = func(attrs templ.Attributes, _ templ.Component) templ.Component {
				return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
					slot := &triggerSlot{attrs: maps.Clone(attrs)}
					if err := renderedRight.Render(context.WithValue(ctx, triggerSlotKey{}, slot), w); err != nil {
						return err
					}
					if !slot.consumed {
						return fmt.Errorf("dropdown: missing right trigger declaration")
					}
					return nil
				})
			}
		} else {
			drop.RenderTrigger = nil
			if renderedRight != nil {
				drop.Child = content.View(renderedRight)
			}
		}
		class := templ.Classes(prefix+"-button", compact.Classes(prefix, compact.Current(ctx), settings.Direction == config.RTL), p.Class).String()
		size := p.Size
		if parent := compact.Current(ctx); parent != nil {
			size = config.Size(parent.Size)
		}
		items := []templ.Component{}
		if renderedLeft != nil {
			items = append(items, space.Child(renderedLeft))
		}
		items = append(items, space.Child(New(drop)))
		attrs := maps.Clone(p.Attrs)
		groupID := ""
		if value, exists := attrs["id"]; exists {
			var ok bool
			groupID, ok = value.(string)
			if !ok {
				return fmt.Errorf("dropdown: Button Attrs.id must be a string")
			}
			delete(attrs, "id")
		}
		return space.Compact(space.CompactProps{ID: groupID, Class: class, RootClass: p.RootClass, Size: size, Block: true, Attrs: attrs, Events: p.Events, Style: maps.Clone(p.Style)}, items...).Render(ctx, w)
	})
}
