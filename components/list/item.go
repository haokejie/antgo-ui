package list

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
	"strings"
)

func tag(name string, attrs templ.Attributes, children ...templ.Component) templ.Component {
	return element.HTML(name)(attrs, render.Group(children...))
}
func join(words ...string) string { return templ.Classes(words).String() }
func cloneStyles(styles semantic.Styles) semantic.Styles {
	if styles == nil {
		return nil
	}
	out := semantic.Styles{}
	for k, v := range styles {
		out[k] = maps.Clone(v)
	}
	return out
}
func Item(p ItemProps, children ...templ.Component) templ.Component {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Actions = slices.Clone(p.Actions)
	p.Style = maps.Clone(p.Style)
	p.ColStyle = maps.Clone(p.ColStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	children = slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, nodes := render.Children(ctx, children)
		frame, _ := ctx.Value(listKey{}).(listContext)
		prefix, err := config.Prefix(ctx, "list", p.PrefixCls)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := &semantic.Config{}
		if settings.List != nil && settings.List.Item != nil {
			defaults = settings.List.Item
		}
		if err = semanticstyles.ValidateSlots(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, "actions", "extra"); err != nil {
			return err
		}
		if err = p.Extra.Validate(); err != nil {
			return err
		}
		for _, n := range p.Actions {
			if err = n.Validate(); err != nil {
				return err
			}
		}
		id, attrs, err := nativeIdentity(ctx, p.ID, p.Ref, p.Key, p.Attrs, "list-item")
		if err != nil {
			return err
		}
		innerID := id
		if frame.grid {
			innerID = id + "-item"
			scope, _ := render.FromContext(ctx)
			if err = scope.ClaimID(innerID); err != nil {
				return err
			}
		}
		classes := semanticstyles.MergeClasses(defaults.ClassNames, p.ClassNames)
		state := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{
			semanticstyles.OrderedStyle("root", p.Style),
			semanticstyles.MergeOrderedStyles("actions", semanticstyles.OrderedStyle("", defaults.Styles["actions"]), semanticstyles.OrderedStyle("", p.Styles["actions"])),
			semanticstyles.MergeOrderedStyles("extra", semanticstyles.OrderedStyle("", defaults.Styles["extra"]), semanticstyles.OrderedStyle("", p.Styles["extra"])),
		}}
		if err = ownCSS(ctx, innerID, []protocol.SemanticState{state}); err != nil {
			return err
		}
		count, text := childFacts(nodes)
		flex := !(text && count > 1)
		if frame.layout == Vertical {
			flex = p.Extra.Renderable()
		}
		attrs["class"] = join(prefix+"-item", p.Class)
		if !flex {
			attrs["class"] = join(fmt.Sprint(attrs["class"]), prefix+"-item-no-flex")
		}
		attrs["data-antgo-semantic-owner"], attrs["data-antgo-semantic-state"] = innerID, "static"
		attrs["data-antgo-semantic-part"], attrs["data-antgo-semantic-part-owner"] = "root", innerID
		var actions templ.Component = templ.NopComponent
		if len(p.Actions) > 0 {
			items := []templ.Component{}
			for i, n := range p.Actions {
				body := []templ.Component{contents.Render(n, nil)}
				if i < len(p.Actions)-1 {
					body = append(body, tag("em", templ.Attributes{"class": prefix + "-item-action-split"}))
				}
				items = append(items, tag("li", nil, body...))
			}
			actions = tag("ul", templ.Attributes{"class": join(prefix+"-item-action", classes["actions"]), "data-antgo-semantic-part": "actions", "data-antgo-semantic-part-owner": innerID}, items...)
		}
		body := []templ.Component{}
		if frame.layout == Vertical && p.Extra.Renderable() {
			body = append(body, tag("div", templ.Attributes{"class": prefix + "-item-main"}, render.Group(nodes...), actions), tag("div", templ.Attributes{"class": join(prefix+"-item-extra", classes["extra"]), "data-antgo-semantic-part": "extra", "data-antgo-semantic-part-owner": innerID}, contents.Render(p.Extra, nil)))
		} else {
			body = append(body, render.Group(nodes...), actions, contents.Render(p.Extra, nil))
		}
		name := "li"
		if frame.grid {
			name = "div"
		}
		child := eventTag(name, innerID, attrs, p.Events, body...)
		if frame.grid {
			child = grid.Col(grid.ColProps{ID: id, Flex: 1, Style: maps.Clone(p.ColStyle)}, child)
			child = render.ForwardIdentity(id, child)
		}
		return child.Render(ctx, w)
	})
}
func Meta(p MetaProps) templ.Component {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		for _, n := range []content.Node{p.Avatar, p.Title, p.Description} {
			if e := n.Validate(); e != nil {
				return e
			}
		}
		prefix, err := config.Prefix(ctx, "list", p.PrefixCls)
		if err != nil {
			return err
		}
		id, attrs, err := nativeIdentity(ctx, p.ID, p.Ref, p.Key, p.Attrs, "list-meta")
		if err != nil {
			return err
		}
		if err = ownCSS(ctx, id, []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", p.Style)}}}); err != nil {
			return err
		}
		attrs["class"] = join(prefix+"-item-meta", p.Class)
		attrs["data-antgo-semantic-owner"], attrs["data-antgo-semantic-state"] = id, "static"
		attrs["data-antgo-semantic-part"], attrs["data-antgo-semantic-part-owner"] = "root", id
		body := []templ.Component{}
		if p.Avatar.Renderable() {
			body = append(body, tag("div", templ.Attributes{"class": prefix + "-item-meta-avatar"}, contents.Render(p.Avatar, nil)))
		}
		text := []templ.Component{}
		if p.Title.Renderable() {
			text = append(text, tag("h4", templ.Attributes{"class": prefix + "-item-meta-title"}, contents.Render(p.Title, nil)))
		}
		if p.Description.Renderable() {
			text = append(text, tag("div", templ.Attributes{"class": prefix + "-item-meta-description"}, contents.Render(p.Description, nil)))
		}
		if len(text) > 0 {
			body = append(body, tag("div", templ.Attributes{"class": prefix + "-item-meta-content"}, text...))
		}
		return eventTag("div", id, attrs, p.Events, body...).Render(ctx, w)
	})
}
func nativeIdentity(ctx context.Context, id string, ref Ref, k key.Value, raw templ.Attributes, kind string) (string, templ.Attributes, error) {
	if err := render.Attributes(raw, "id", "class", "style"); err != nil {
		return "", nil, err
	}
	attrs, err := render.NativeAttributes(raw)
	if err != nil {
		return "", nil, err
	}
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	if ref.id != "" {
		if id != "" && id != ref.id {
			return "", nil, fmt.Errorf("list: ID and Ref disagree")
		}
		id = ref.id
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return "", nil, err
	}
	id, err = scope.InstanceID(ctx, id, kind, k)
	if err != nil {
		return "", nil, err
	}
	attrs["id"] = id
	return id, attrs, nil
}
func ownCSS(ctx context.Context, id string, states []protocol.SemanticState) error {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	css, err := semanticstyles.OwnedCSSPriority(id, states, 8)
	if err != nil {
		return err
	}
	return scope.RegisterStyle(semanticstyles.ID(id+"-list-parts"), id, css)
}

func eventTag(name, id string, attrs templ.Attributes, events event.DOMEvents, body ...templ.Component) templ.Component {
	raw := maps.Clone(attrs)
	class, _ := raw["class"].(string)
	delete(raw, "id")
	delete(raw, "class")
	for k := range raw {
		if strings.HasPrefix(k, "data-antgo-") {
			delete(raw, k)
		}
	}
	return render.ForwardIdentity(id, element.New(name, element.Props{ID: id, Class: class, Attrs: raw, Events: events}, body...))
}
