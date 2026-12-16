package pagination

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"

	"github.com/a-h/templ"
)

func prepareItem(ctx context.Context, p Props, v view, item itemPlan) (templ.Component, bool, error) {
	number, err := itemNumber(item.Page)
	if err != nil {
		return nil, false, err
	}
	attributes := templ.Attributes{}
	if item.Type == "prev" || item.Type == "next" {
		attributes["disabled"] = item.ButtonDisabled
		attributes["data-antgo-pagination-control"] = item.Type
		attributes["data-antgo-pagination-owner"] = v.ID
	}
	adopted := false
	original := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if adopted {
			return fmt.Errorf("pagination: Original may only be rendered once")
		}
		adopted = true
		return defaultItem(p, v, item, attributes).Render(ctx, w)
	}))
	node := original
	if p.renderer != nil && p.renderer.config.ItemRender != nil {
		node, err = p.renderer.config.ItemRender(ctx, ItemRenderInfo{Page: number, Type: ItemType(item.Type), Original: original, Attributes: attributes})
		if err != nil {
			return nil, false, err
		}
	} else if p.ItemRender != nil {
		node = p.ItemRender(ItemRenderInfo{Page: number, Type: ItemType(item.Type), Original: original, Attributes: attributes})
	}
	if err = node.Validate(); err != nil {
		return nil, false, err
	}
	if !node.Truthy() {
		return templ.NopComponent, false, nil
	}
	body, err := capture(ctx, node)
	return body, true, err
}
func defaultItem(p Props, v view, item itemPlan, attributes templ.Attributes) templ.Component {
	if item.Type == "page" {
		return element.HTML("a")(templ.Attributes{"rel": "nofollow"}, contents.Render(content.Text(item.Page), nil))
	}
	var custom content.Node
	switch item.Type {
	case "prev":
		custom = p.PrevIcon
	case "next":
		custom = p.NextIcon
	case "jump-prev":
		custom = p.JumpPrevIcon
	case "jump-next":
		custom = p.JumpNextIcon
	}
	if custom.IsSet() {
		if custom.Truthy() {
			return contents.Render(custom, nil)
		}
		attrs := templ.Attributes{"type": "button", "class": v.Prefix + "-item-link", "aria-label": map[string]string{"prev": "prev page", "next": "next page", "jump-prev": "prev page", "jump-next": "next page"}[item.Type]}
		for name, value := range attributes {
			attrs[name] = value
		}
		return element.HTML("button")(attrs, nil)
	}
	if item.Type == "prev" || item.Type == "next" {
		name := "left"
		if item.Type == "next" {
			name = "right"
		}
		if v.RTL {
			if name == "left" {
				name = "right"
			} else {
				name = "left"
			}
		}
		attrs := templ.Attributes{"type": "button", "class": v.Prefix + "-item-link", "tabindex": "-1"}
		for name, value := range attributes {
			attrs[name] = value
		}
		return element.HTML("button")(attrs, icons.Builtin(name, nil))
	}
	name := "double-left"
	if item.Type == "jump-next" {
		name = "double-right"
	}
	if v.RTL {
		if name == "double-left" {
			name = "double-right"
		} else {
			name = "double-left"
		}
	}
	return element.HTML("a")(templ.Attributes{"class": v.Prefix + "-item-link"}, element.HTML("div")(templ.Attributes{"class": v.Prefix + "-item-container"}, render.Group(icons.Builtin(name, templ.Attributes{"class": v.Prefix + "-item-link-icon"}), element.HTML("span")(templ.Attributes{"class": v.Prefix + "-item-ellipsis"}, icons.Builtin("ellipsis", nil)))))
}
func itemClass(prefix string, state protocol.SemanticState, item itemPlan) string {
	if item.Type == "page" {
		return templ.Classes(prefix+"-item", prefix+"-item-"+item.Page, templ.KV(prefix+"-item-active", item.Active), templ.KV(prefix+"-item-disabled", item.DisabledClass), templ.KV(prefix+"-item-after-jump-prev", item.AfterJump), templ.KV(prefix+"-item-before-jump-next", item.BeforeJump), state.ClassNames["item"]).String()
	}
	if item.Type == "jump-prev" || item.Type == "jump-next" {
		return prefix + "-" + item.Type + " " + prefix + "-" + item.Type + "-custom-icon"
	}
	return templ.Classes(prefix+"-"+item.Type, state.ClassNames["item"], templ.KV(prefix+"-disabled", item.Disabled)).String()
}
func itemAttributes(p Props, v view, item itemPlan) templ.Attributes {
	attrs := templ.Attributes{"data-antgo-pagination-slot": item.Key, "data-antgo-pagination-kind": item.Type, "data-antgo-pagination-page": item.Page, "data-antgo-pagination-owner": v.ID}
	if item.Type == "page" {
		attrs["tabindex"] = "0"
		if p.ShowTitle.Or(true) {
			attrs["title"] = item.Page
		}
		attrs["data-antgo-semantic-part"], attrs["data-antgo-semantic-part-owner"] = "item", v.ID
		return attrs
	}
	if item.Type == "prev" || item.Type == "next" {
		if item.TabIndex != nil {
			attrs["tabindex"] = "0"
		}
		attrs["aria-disabled"] = fmt.Sprint(item.Disabled)
		if p.ShowTitle.Or(true) {
			attrs["title"] = v.Locale[item.Type+"_page"]
		}
		attrs["data-antgo-semantic-part"], attrs["data-antgo-semantic-part-owner"] = "item", v.ID
		return attrs
	}
	attrs["tabindex"] = "0"
	if p.ShowTitle.Or(true) {
		suffix := "5"
		if p.ShowLessItems {
			suffix = "3"
		}
		direction := "prev"
		if item.Type == "jump-next" {
			direction = "next"
		}
		attrs["title"] = v.Locale[direction+"_"+suffix]
	}
	return attrs
}

// 可见兄弟节点由有序组件组装，模板分支不向原生DOM加入分隔空白。
func rootChildren(v view) templ.Component {
	nodes := []templ.Component{sourceTemplate(v)}
	if !v.Plan.Hidden {
		nodes = append(nodes, listTemplate(v))
	}
	return render.Group(nodes...)
}
func sourceChildren(v view) templ.Component {
	nodes := make([]templ.Component, 0, len(v.Sources)+3)
	for _, source := range v.Sources {
		nodes = append(nodes, contentSourceTemplate(v, source.Key, source.Body))
	}
	if v.HasGo {
		nodes = append(nodes, contentSourceTemplate(v, "go", goContent(v)))
	}
	if v.Plan.Changer {
		nodes = append(nodes, contentSourceTemplate(v, "select", v.Select))
	}
	nodes = append(nodes, listSourceTemplate(v))
	return render.Group(nodes...)
}
func listChildren(v view) templ.Component {
	nodes := []templ.Component{}
	if v.HasTotal {
		nodes = append(nodes, totalTemplate(v))
	}
	simpleAdded := false
	for _, item := range v.Items {
		if v.Simple && !simpleAdded && item.Plan.Type != "prev" {
			nodes = append(nodes, simpleTemplate(v))
			simpleAdded = true
		}
		nodes = append(nodes, itemTemplate(item))
	}
	if v.Simple && !simpleAdded {
		nodes = append(nodes, simpleTemplate(v))
	}
	if v.Plan.Changer || v.Plan.Quick {
		nodes = append(nodes, optionsTemplate(v))
	}
	return render.Group(nodes...)
}
func text(value string) templ.Component { return contents.Render(content.Text(value), nil) }
func simpleChildren(v view) templ.Component {
	var current templ.Component
	if v.ReadOnly {
		current = text(v.CurrentText)
	} else {
		current = simpleInputTemplate(v)
	}
	return render.Group(current, slashTemplate(v), text(v.Plan.AllPages))
}
func optionsChildren(v view) templ.Component {
	nodes := []templ.Component{}
	if v.Plan.Changer {
		nodes = append(nodes, v.Select)
	}
	if v.Plan.Quick {
		nodes = append(nodes, quickTemplate(v))
	}
	return render.Group(nodes...)
}
func quickChildren(v view) templ.Component {
	return render.Group(text(v.Locale["jump_to"]), quickInputTemplate(v), text(v.Locale["page"]), quickGo(v))
}
func quickGo(v view) templ.Component {
	if !v.HasGo {
		return templ.NopComponent
	}
	if v.Simple {
		return simpleGoTemplate(v)
	}
	return goContent(v)
}
func goContent(v view) templ.Component {
	if v.GoBoolean {
		return goButtonTemplate(v)
	}
	return goNodeTemplate(v)
}
