package pagination

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
	"io"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

func controlAttrs(v view, item itemPlan) templ.Attributes {
	var label string
	switch item.Type {
	case "page":
		label = strings.TrimSpace(v.Locale["page"] + " " + item.Page)
	case "prev", "next":
		label = v.Locale[item.Type+"_page"]
	default:
		suffix := "_5"
		if v.ShowLessItems {
			suffix = "_3"
		}
		label = v.Locale[strings.TrimPrefix(item.Type, "jump-")+suffix]
	}
	attrs := templ.Attributes{"aria-label": label, "tabindex": strconv.Itoa(item.TabIndex)}
	if item.Active {
		attrs["aria-current"] = "page"
	}
	if item.ControlDisabled {
		attrs["aria-disabled"] = "true"
	}
	return attrs
}

type itemBody struct {
	templ.Component
	delegated bool
}

func prepareItem(ctx context.Context, p Props, v view, item itemPlan) (itemBody, bool, error) {
	number, err := itemNumber(item.Page)
	if err != nil {
		return itemBody{}, false, err
	}
	attributes := controlAttrs(v, item)
	attributes["role"] = "button"
	attributes["data-antgo-pagination-control"] = item.Type
	attributes["data-antgo-pagination-owner"] = v.ID
	if item.Type == "prev" || item.Type == "next" {
		attributes["disabled"] = item.ControlDisabled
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
			return itemBody{}, false, err
		}
	} else if p.ItemRender != nil {
		node = p.ItemRender(ItemRenderInfo{Page: number, Type: ItemType(item.Type), Original: original, Attributes: attributes})
	}
	if err = node.Validate(); err != nil {
		return itemBody{}, false, err
	}
	if !node.Renderable() || item.Type == "page" && !node.Truthy() {
		return itemBody{Component: templ.NopComponent}, false, nil
	}
	var body bytes.Buffer
	if err := contents.Render(node, nil).Render(ctx, &body); err != nil {
		return itemBody{}, false, err
	}
	markup := body.String()
	if strings.Contains(markup, `data-antgo-pagination-control="`+item.Type+`"`) {
		return itemBody{Component: raw(markup)}, true, nil
	}
	// A native item renderer can receive control semantics directly. For text,
	// fragments or other component roots PaginationItem delegates to the li.
	nodes, err := html.ParseFragment(strings.NewReader(markup), &html.Node{Type: html.ElementNode, Data: "li", DataAtom: atom.Li})
	if err != nil {
		return itemBody{}, false, err
	}
	if len(nodes) != 1 || nodes[0].Type != html.ElementNode || nodes[0].Namespace != "" {
		return itemBody{Component: raw(markup), delegated: true}, true, nil
	}
	root := nodes[0]
	for _, attr := range root.Attr {
		if attr.Key == "data-antgo-component" {
			return itemBody{Component: raw(markup), delegated: true}, true, nil
		}
	}
	mergeControl(root, attributes, item.ControlDisabled)
	body.Reset()
	if err = html.Render(&body, root); err != nil {
		return itemBody{}, false, err
	}
	return itemBody{Component: raw(body.String())}, true, nil
}

func mergeControl(root *html.Node, attrs templ.Attributes, disabled bool) {
	existing := map[string]bool{}
	for _, attr := range root.Attr {
		existing[attr.Key] = true
	}
	if existing["href"] {
		delete(attrs, "role")
	}
	if existing["aria-label"] {
		delete(attrs, "aria-label")
	}
	if existing["disabled"] {
		attrs["aria-disabled"] = "true"
		attrs["tabindex"] = "-1"
		attrs["data-antgo-pagination-disabled"] = ""
	}
	if root.Data == "button" {
		if !existing["type"] {
			attrs["type"] = "button"
		}
		attrs["disabled"] = existing["disabled"] || disabled
	} else {
		delete(attrs, "disabled")
	}
	keep := root.Attr[:0]
	for _, attr := range root.Attr {
		_, replaced := attrs[attr.Key]
		if !replaced && attr.Key != "aria-current" && attr.Key != "aria-disabled" && attr.Key != "role" {
			keep = append(keep, attr)
		}
	}
	root.Attr = keep
	for _, key := range []string{"data-antgo-pagination-control", "data-antgo-pagination-owner", "data-antgo-pagination-disabled", "role", "aria-label", "aria-current", "aria-disabled", "tabindex", "type", "disabled"} {
		if val, ok := attrs[key]; ok && val != false {
			root.Attr = append(root.Attr, html.Attribute{Key: key, Val: fmt.Sprint(val)})
		}
	}
}

func defaultItem(p Props, v view, item itemPlan, attributes templ.Attributes) templ.Component {
	if item.Type == "page" {
		attributes["rel"] = "nofollow"
		return element.HTML("a")(attributes, contents.Render(content.Text(item.Page), nil))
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
		if custom.Renderable() {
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
	attributes["class"] = v.Prefix + "-item-link"
	return element.HTML("a")(attributes, element.HTML("div")(templ.Attributes{"class": v.Prefix + "-item-container"}, render.Group(icons.Builtin(name, templ.Attributes{"class": v.Prefix + "-item-link-icon"}), element.HTML("span")(templ.Attributes{"class": v.Prefix + "-item-ellipsis"}, icons.Builtin("ellipsis", nil)))))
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
func itemAttributes(p Props, v view, item itemPlan, delegated bool) templ.Attributes {
	attrs := templ.Attributes{"data-antgo-pagination-slot": item.Key, "data-antgo-pagination-kind": item.Type, "data-antgo-pagination-page": item.Page, "data-antgo-pagination-owner": v.ID}
	if delegated {
		for k, val := range controlAttrs(v, item) {
			attrs[k] = val
		}
	}
	if item.Type == "page" && p.ShowTitle.Or(true) {
		attrs["title"] = item.Page
	}
	if item.Type == "page" || item.Type == "prev" || item.Type == "next" {
		attrs["data-antgo-semantic-part"], attrs["data-antgo-semantic-part-owner"] = "item", v.ID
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
