package steps

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"io"
	"maps"
	"math"
)

func progressDash(prefix string, percent float64) string {
	return "calc(var(" + privateVariable(prefix, "progress-radius") + ") * 2 * " + themeengine.NumberString(math.Pi*percent/100) + ") 9999"
}

func (v view) icon(slot int, props IconProps) content.Node {
	props.Attrs = maps.Clone(props.Attrs)
	props.Style = maps.Clone(props.Style)
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := props.Content.Validate(); err != nil {
			return err
		}
		if err := render.Attributes(props.Attrs, "class", "style"); err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(props.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		source := v.Items[slot].Source
		attrs["class"] = templ.Classes(v.Prefix+"-item-icon", v.partClass(source, "icon"), props.Class).String()
		maps.Copy(attrs, v.partAttrs(source, "icon"))
		attrs["data-antgo-steps-baseclass"] = templ.Classes(v.Prefix+"-item-icon", props.Class).String()
		if len(props.Style) > 0 {
			scope, err := render.FromContext(ctx)
			if err != nil {
				return err
			}
			id, err := scope.InstanceID(ctx, "", "steps-icon", key.Value{})
			if err != nil {
				return err
			}
			basePart := itemPart(source, "icon")
			part := basePart + "-" + id
			states := make([]protocol.SemanticState, 0, len(v.SemanticStates))
			for _, state := range v.SemanticStates {
				var base *protocol.SemanticStyle
				for _, style := range state.Styles {
					if style.Part == basePart {
						copy := style
						base = &copy
						break
					}
				}
				if base == nil {
					return fmt.Errorf("steps: missing icon semantic plan")
				}
				merged := semanticstyles.MergeOrderedStyles(part, *base, semanticstyles.OrderedStyle(part, props.Style))
				states = append(states, protocol.SemanticState{Key: state.Key, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{merged}})
			}
			if err := semanticstyles.Validate(states, part); err != nil {
				return err
			}
			css, err := semanticstyles.OwnedCSSPriority(v.ID, states, ownerWeight+1)
			if err != nil {
				return err
			}
			if err := scope.RegisterStyle(semanticstyles.ID(id), v.ID, css); err != nil {
				return err
			}
			attrs["data-antgo-semantic-part"] = part
			attrs["data-antgo-steps-semantic-source"] = basePart
		}
		return element.HTML("div")(attrs, contents.Render(props.Content, nil)).Render(ctx, w)
	}))
}

func prepareIcon(p Props, v view, slot int, visible bool) (content.Node, bool, error) {
	item := v.Items[slot]
	origin := v.icon(slot, IconProps{Content: content.View(defaultIconContent(v, slot))})
	if !visible {
		return origin, false, nil
	}
	infoItem := cloneItem(item.Item)
	infoItem.Status = Status(item.Status)
	infoItem.Content = itemContent(infoItem)
	result := origin
	custom := false
	if p.IconRender != nil {
		result = p.IconRender(origin, IconRenderInfo{Index: item.Index, Active: item.Active, Item: infoItem, Icon: func(props IconProps) content.Node { return v.icon(slot, props) }})
		custom = true
	} else if render, ok := p.ProgressDot.(ProgressDotRender); ok && render != nil && v.Type == string(Dot) {
		result = render(origin, ProgressDotInfo{Index: item.Index, Status: Status(item.Status), Title: item.Item.Title, Description: item.Item.Description, Content: itemContent(item.Item)})
		custom = true
	}
	return result, custom, result.Validate()
}
