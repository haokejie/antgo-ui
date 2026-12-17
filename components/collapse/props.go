package collapse

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"reflect"
	"strconv"
)

func optionBoolean(value option.Value[bool], fallback bool) option.Value[bool] {
	return option.Some(value.Or(fallback))
}
func reflectCloneSlice(raw any) any {
	value := reflect.ValueOf(raw)
	if value.Kind() != reflect.Slice {
		return nil
	}
	if value.IsNil() {
		return raw
	}
	copy := reflect.MakeSlice(value.Type(), value.Len(), value.Len())
	reflect.Copy(copy, value)
	return copy.Interface()
}
func semanticState(ctx context.Context, p Props, defaults *config.CollapseConfig, panels []panelView) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(p)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(p)}))
	}
	for _, slot := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slot, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	classes := semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames)
	state := protocol.SemanticState{Key: "static", ClassNames: map[string]string{"root": classes["root"]}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style)}}
	owned := []string{"root"}
	for _, panel := range panels {
		if err = semanticstyles.ValidateSlots(semantic.Slots{ClassNames: panel.Item.ClassNames, Styles: panel.Item.Styles}, "header", "title", "body", "icon"); err != nil {
			return state, err
		}
		rootPart := itemPart(panel.Index, "root")
		owned = append(owned, rootPart)
		state.Styles = append(state.Styles, semanticstyles.OrderedStyle(rootPart, panel.Item.Style))
		for _, part := range []string{"header", "title", "body", "icon"} {
			name := itemPart(panel.Index, part)
			owned = append(owned, name)
			styles := semantic.Style{}
			class := ""
			if !panel.Legacy {
				styles = panel.Item.Styles[part]
				class = panel.Item.ClassNames[part]
			}
			state.ClassNames[name] = templ.Classes(classes[part], class).String()
			state.Styles = append(state.Styles, semanticstyles.OrderedStyle(name, defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part], styles))
		}
	}
	return state, semanticstyles.Validate([]protocol.SemanticState{state}, owned...)
}
func expandInfo(v view, panel panelView, active bool) ExpandIconInfo {
	item := cloneItem(panel.Item)
	classes := semantic.ClassNames{}
	styles := semantic.Styles{}
	for _, part := range []string{"root", "header", "title", "body", "icon"} {
		name := "root"
		if part != "root" {
			name = itemPart(panel.Index, part)
		}
		classes[part] = v.State.ClassNames[name]
		for _, style := range v.State.Styles {
			if style.Part == name {
				styles[part] = maps.Clone(style.Properties)
			}
		}
	}
	return ExpandIconInfo{IsActive: active, Index: panel.Index, Key: panel.Wire.Key, Header: item.Label, Class: v.Prefix + "-arrow", ClassName: templ.Classes(templ.KV(v.Prefix+"-no-arrow", panel.Legacy && !panel.Wire.ShowArrow), item.Class).String(), HeaderClass: item.HeaderClass, Style: maps.Clone(item.Style), ShowArrow: panel.Wire.ShowArrow, ForceRender: item.ForceRender, Extra: item.Extra, Collapsible: item.Collapsible, ClassNames: classes, Styles: styles, Icon: func(renderer element.Renderer, attrs templ.Attributes, body content.Node) content.Node {
		copied := maps.Clone(attrs)
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if renderer == nil {
				return fmt.Errorf("collapse: icon renderer is nil")
			}
			if err := render.Attributes(copied, "style"); err != nil {
				return err
			}
			attributes, err := render.NativeAttributes(copied)
			if err != nil {
				return err
			}
			if attributes == nil {
				attributes = templ.Attributes{}
			}
			attributes["class"] = templ.Classes(v.Prefix+"-arrow", attributes["class"]).String()
			node := renderer(attributes, contents.Render(body, nil))
			if node == nil {
				return fmt.Errorf("collapse: icon renderer returned nil")
			}
			return node.Render(ctx, w)
		}))
	}}
}
func defaultIcon(v view, panel panelView) templ.Component {
	attrs := templ.Attributes{"class": v.Prefix + "-arrow"}
	if panel.Item.Collapsible == Header || panel.Item.Collapsible == Icon {
		state := "collapsed"
		if panel.Active {
			state = "expanded"
		}
		attrs["aria-label"] = state
	} else {
		attrs["aria-hidden"] = "true"
	}
	return icons.Icon("right", attrs, icons.Glyph("right", templ.Attributes{"data-icon": "right", "data-antgo-collapse-arrow": strconv.Itoa(panel.Index), "data-antgo-collapse-owner": v.ID}))
}
func panelID(id string, index int) string { return id + "-panel-" + strconv.Itoa(index) }

func triggerAttrs(v view, panel panelView) templ.Attributes {
	role := "button"
	if v.Props.Accordion {
		role = "tab"
	}
	tabindex := 0
	if panel.Item.Collapsible == Disabled {
		tabindex = -1
	}
	attrs := templ.Attributes{"role": role, "aria-expanded": strconv.FormatBool(panel.Active), "aria-disabled": strconv.FormatBool(panel.Item.Collapsible == Disabled), "tabindex": strconv.Itoa(tabindex), "data-antgo-collapse-trigger": strconv.Itoa(panel.Index), "data-antgo-collapse-trigger-owner": v.ID}
	if panel.Active {
		attrs["aria-controls"] = panelID(v.ID, panel.Index)
	}
	return attrs
}
func headerAttrs(v view, panel panelView) templ.Attributes {
	if panel.Item.Collapsible == Header || panel.Item.Collapsible == Icon {
		return templ.Attributes{}
	}
	return triggerAttrs(v, panel)
}
func iconAttrs(v view, panel panelView) templ.Attributes {
	if panel.Item.Collapsible == Header || panel.Item.Collapsible == Icon {
		return triggerAttrs(v, panel)
	}
	return templ.Attributes{}
}
func titleAttrs(v view, panel panelView) templ.Attributes {
	if panel.Item.Collapsible == Header {
		return triggerAttrs(v, panel)
	}
	return templ.Attributes{}
}

func iconPanel(panel panelView, active bool) panelView { panel.Active = active; return panel }
