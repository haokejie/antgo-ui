package menu

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
	"strconv"
)

type IconProps struct {
	Class   string
	Attrs   templ.Attributes
	Style   semantic.Style
	Content content.Node
}
type iconKey struct{}
type iconContext struct {
	View   *view
	Index  int
	Expand bool
}

func iconAttrs(ctx context.Context) (templ.Attributes, error) {
	info, ok := ctx.Value(iconKey{}).(iconContext)
	if !ok {
		return nil, fmt.Errorf("menu: Icon must be rendered in an icon role")
	}
	v := info.View
	if info.Expand {
		return templ.Attributes{"class": v.Prefix + "-submenu-expand-icon"}, nil
	}
	attrs := v.part(info.Index, "icon")
	attrs["class"] = templ.Classes(v.Prefix+"-item-icon", v.partClass(info.Index, "icon")).String()
	return attrs, nil
}

// Icon 把菜单类名和语义样式交给真实根元素，不包装或复制调用者的 Go DOM。
func Icon(renderer element.Renderer, p IconProps) content.Node {
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if renderer == nil {
			return fmt.Errorf("menu: Icon needs a renderer")
		}
		if err := render.Attributes(p.Attrs, "class", "style"); err != nil {
			return err
		}
		attrs, err := iconAttrs(ctx)
		if err != nil {
			return err
		}
		maps.Copy(attrs, p.Attrs)
		attrs["class"] = templ.Classes(attrs["class"], p.Class).String()
		if len(p.Style) > 0 {
			info := ctx.Value(iconKey{}).(iconContext)
			v := info.View
			scope, err := render.FromContext(ctx)
			if err != nil {
				return err
			}
			id, err := scope.InstanceID(ctx, "", "menu-icon", key.Value{})
			if err != nil {
				return err
			}
			part := itemPart(info.Index, "icon")
			custom := part + "-" + id
			states := make([]protocol.SemanticState, 0, len(v.States))
			for _, state := range v.States {
				base := protocol.SemanticStyle{Part: part}
				for _, style := range state.Styles {
					if style.Part == part {
						base = style
						break
					}
				}
				states = append(states, protocol.SemanticState{Key: state.Key, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.MergeOrderedStyles(custom, base, semanticstyles.OrderedStyle(custom, p.Style))}})
			}
			css, err := semanticstyles.MenuCSS(v.ID, states, ownerWeight+1)
			if err != nil {
				return err
			}
			if err = scope.RegisterStyle(semanticstyles.ID(id), v.ID, css); err != nil {
				return err
			}
			attrs["data-antgo-semantic-part"] = custom
			attrs["data-antgo-menu-part"] = custom
			attrs["data-antgo-menu-semantic-source"] = part
		}
		return renderer(attrs, contents.Render(p.Content, nil)).Render(ctx, w)
	}))
}
func (v *view) iconBody(index int, node content.Node, expand bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = context.WithValue(ctx, iconKey{}, iconContext{v, index, expand})
		return v.body(index, map[bool]string{true: "expandIcon", false: "icon"}[expand], node).Render(ctx, w)
	})
}

func (v *view) deferredIcon(index int, node content.Node, expand bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		restore := scope.DeferStyles()
		defer restore()
		return v.iconBody(index, node, expand).Render(ctx, w)
	})
}
func (v *view) leaf(index int) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := v.initialize(index); err != nil {
			return err
		}
		if err := v.prepareTooltip(ctx, index); err != nil {
			return err
		}
		return leaf(v, index).Render(ctx, w)
	})
}
func (v *view) prepareTooltip(ctx context.Context, index int) error {
	item := &v.Items[index]
	if item.Tooltip != nil {
		return nil
	}
	item.Tooltip = templ.NopComponent
	if disabled, ok := v.Props.Tooltip.(bool); ok && !disabled {
		return nil
	}

	tip := tooltip.Props{}
	if custom, ok := v.Props.Tooltip.(tooltip.Props); ok {
		tip = cloneTooltip(custom)
	}
	if tip.RenderTrigger != nil {
		return fmt.Errorf("menu: Tooltip trigger is owned by Menu")
	}
	tip.ID = v.ID + "-tooltip-" + strconv.Itoa(index)
	tip.DefaultOpen = option.Some(false)
	if !v.TooltipPossible {
		tip.Title = content.Null()
	} else if !tip.Title.IsSet() {
		if item.Prepared.Item.Title.IsSet() {
			if text, ok := item.Prepared.Item.Title.Get(); ok {
				tip.Title = content.Text(text)
			} else {
				tip.Title = content.Null()
			}
		} else if item.Prepared.Level == 1 {
			tip.Title = content.View(v.body(index, "tooltip", item.Prepared.Item.Label))
		} else {
			tip.Title = content.Text("")
		}
	}
	if tip.Placement == "" {
		tip.Placement = tooltip.Right
		if v.Props.rtl {
			tip.Placement = tooltip.Left
		}
	}
	tip.ClassNames = maps.Clone(tip.ClassNames)
	if tip.ClassNames == nil {
		tip.ClassNames = semantic.ClassNames{}
	}
	tip.ClassNames["root"] = templ.Classes(v.Prefix+"-inline-collapsed-tooltip", tip.ClassNames["root"]).String()
	if id, ok := item.Attrs["id"].(string); ok && id != "" {
		tip.TriggerID = id
	} else {
		tip.TriggerID = v.ID + "-item-" + strconv.Itoa(index)
	}
	tip.RenderTrigger = func(attrs templ.Attributes, _ templ.Component) templ.Component {
		maps.Copy(item.Attrs, attrs)
		return templ.NopComponent
	}
	var buffer bytes.Buffer
	if err := tooltip.New(tip).Render(ctx, &buffer); err != nil {
		return err
	}
	raw := templ.Raw(buffer.String())
	item.Tooltip = raw
	v.Sources = append(v.Sources, tooltipSource(index, raw))
	return nil
}
func (v *view) queue(index int) error {
	item := &v.Items[index]
	if err := v.initialize(index); err != nil {
		return err
	}
	if item.Initialized {
		return nil
	}
	item.Initialized = true
	v.Sources = append(v.Sources, source(v, index))
	return nil
}
func (v *view) popupShell(index int) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		item := &v.Items[index]
		renderer := item.Prepared.Item.PopupRender
		if renderer == nil {
			renderer = v.Props.PopupRender
		}
		item.Adopts = true
		if renderer == nil {
			return originMarker(index).Render(ctx, w)
		}
		count := 0
		origin := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			count++
			if count > 1 {
				return fmt.Errorf("menu: PopupRender Origin may be rendered once")
			}
			return originMarker(index).Render(ctx, w)
		}))
		keys := slices.Clone(item.Prepared.Path)

		node := renderer(origin, PopupInfo{Item: item.Prepared.Item, Keys: keys})
		if err := node.Validate(); err != nil {
			return err
		}
		if err := v.body(index, "popup", node).Render(ctx, w); err != nil {
			return err
		}
		item.Adopts = count == 1
		return nil
	})
}
func (v *view) source(index int) templ.Component { return source(v, index) }
func (v *view) listMode() Mode                   { return effectiveMode(v.Props.Mode, v.Collapsed) }
func (v *view) listVisible(index int) bool {
	return v.listMode() == Inline && slices.Contains(v.Open, v.Items[index].Prepared.Key)
}

func (v *view) initialize(index int) error {
	item := &v.Items[index]
	if item.IconsReady {
		return nil
	}
	if item.Initialize != nil {
		if err := item.Initialize(); err != nil {
			return err
		}
	}
	item.IconsReady = true
	return nil
}
