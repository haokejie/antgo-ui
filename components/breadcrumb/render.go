package breadcrumb

import (
	"context"
	"crypto/sha256"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"maps"
	"slices"
	"strconv"
	"strings"
)

func node(n content.Node) templ.Component { return contents.Render(n, nil) }

type Role struct {
	Index int
	Part  string
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	r, ok := ctx.Value(roleKey{}).(Role)
	return r, ok
}
func role(index int, part string, c templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if c == nil {
			return nil
		}
		return c.Render(context.WithValue(ctx, roleKey{}, Role{index, part}), w)
	})
}

type builder struct {
	ctx                         context.Context
	id, prefix, separatorPrefix string
	semantics                   protocol.SemanticState
	props                       Props
	eval                        *evaluator
	legacy                      bool
	targets                     []protocol.BreadcrumbTarget
}

func (b *builder) part(part string) templ.Attributes {
	attrs := templ.Attributes{"data-antgo-reset": "false"}
	if b.id != "" {
		attrs["data-antgo-semantic-part"] = part
		attrs["data-antgo-semantic-part-owner"] = b.id
	}
	return attrs
}
func (b *builder) separator(index int, n content.Node) templ.Component {
	if n.IsNullish() {
		n = content.Text("/")
	}
	attrs := b.part("separator")
	attrs["class"] = templ.Classes(b.separatorPrefix+"-separator", b.semantics.ClassNames["separator"]).String()
	attrs["aria-hidden"] = "true"
	return element.HTML("li")(attrs, role(index, "separator", node(n)))
}
func (b *builder) rows(rows, original []ItemType) ([]templ.Component, error) {
	result := []templ.Component{}
	paths := []string{}
	params := b.props.Params
	if params == nil {
		params = map[string]any{}
	}
	rootPrefix := b.prefix
	for index, item := range rows {
		b.prefix = rootPrefix
		if b.legacy {
			var err error
			b.prefix, err = config.Prefix(b.ctx, "breadcrumb", item.PrefixCls)
			if err != nil {
				return nil, err
			}
		}
		href := item.Href
		if path, ok := item.Path.Get(); ok {
			merged, err := b.eval.path(path)
			if err != nil {
				return nil, err
			}
			paths = append(paths, merged)
			href = option.Some("#/" + strings.Join(paths, "/"))
		}
		if item.Type == "separator" {
			result = append(result, b.separator(index, item.Separator))
			continue
		}
		var body templ.Component
		var visible bool
		if b.legacy && item.legacyBody != nil {
			body, visible = item.legacyBody, true
		} else if !b.legacy && b.props.ItemRender != nil {
			route, err := snapshot(item)
			if err != nil {
				return nil, err
			}
			all, err := snapshot(original)
			if err != nil {
				return nil, err
			}
			parameters, err := snapshot(params)
			if err != nil {
				return nil, err
			}
			n := b.props.ItemRender(route, parameters, all, slices.Clone(paths))
			if err = n.Validate(); err != nil {
				return nil, err
			}
			body, visible = node(n), !n.IsNullish()
		} else if b.legacy {
			var err error
			body, err = rawTitle(item.Title)
			if err != nil {
				return nil, err
			}
			value, _, opaque, err := scalarTitle(item.Title)
			if err != nil {
				return nil, err
			}
			visible = opaque || value != nil
			if flag, ok := value.(bool); ok && !flag {
				visible = false
			}
			if text, ok := value.(string); ok && text == "" {
				visible = false
			}
		} else {
			var err error
			body, visible, err = b.eval.title(item.Title)
			if err != nil {
				return nil, err
			}
		}
		// A menu is a real element even when its breadcrumb label is absent.
		if item.Menu == nil && !visible {
			continue
		}
		if b.props.ItemRender == nil || b.legacy {
			var err error
			body, err = b.link(index, item, href, body, visible)
			if err != nil {
				return nil, err
			}
		}
		if item.Menu != nil {
			var err error
			icon := b.props.DropdownIcon
			if b.legacy {
				icon = item.DropdownIcon
			}
			body, err = b.dropdown(index, item, href, body, icon)
			if err != nil {
				return nil, err
			}
		}
		attrs := b.part("item")
		attrs["class"] = templ.Classes(b.prefix+"-item", b.semantics.ClassNames["item"]).String()
		result = append(result, element.HTML("li")(attrs, role(index, "item", body)))
		if index != len(rows)-1 && b.props.Separator.Renderable() {
			result = append(result, b.separator(index, b.props.Separator))
		}
	}
	return result, nil
}
func (b *builder) link(index int, item ItemType, href option.Value[string], body templ.Component, visible bool) (templ.Component, error) {
	if !visible {
		return templ.NopComponent, nil
	}
	attrs, err := render.NativeAttributes(item.Attrs)
	if err != nil {
		return nil, err
	}
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	attrs["class"] = templ.Classes(b.prefix+"-link", item.Class).String()
	attrs["data-antgo-reset"] = "false"
	events := event.DOMEvents{}
	if item.OnClick.IsSet() {
		events = append(events, event.DOMListener{Type: event.DOMType("click"), Binding: item.OnClick, PreventDefault: item.ClickOptions.PreventDefault, StopPropagation: item.ClickOptions.StopPropagation})
	}
	if b.id != "" {
		id := b.id + "-link-" + strconv.Itoa(index)
		scope, err := render.FromContext(b.ctx)
		if err != nil {
			return nil, err
		}
		if err = scope.ClaimID(id); err != nil {
			return nil, err
		}
		attrs["id"] = id
		encoded, err := control.DOMEvents(b.ctx, events)
		if err != nil {
			return nil, err
		}
		b.targets = append(b.targets, protocol.BreadcrumbTarget{Id: id, Events: encoded})
	} else if len(events) > 0 {
		tag := "span"
		if h, ok := href.Get(); ok {
			tag = "a"
			attrs["href"] = h
		}
		delete(attrs, "class")
		return element.New(tag, element.Props{Class: templ.Classes(b.prefix+"-link", item.Class).String(), Attrs: attrs, Events: events}, body), nil
	}
	tag := "span"
	if h, ok := href.Get(); ok {
		tag = "a"
		attrs["href"] = h
	}
	return element.HTML(tag)(attrs, body), nil
}
func (b *builder) dropdown(index int, item ItemType, href option.Value[string], body templ.Component, icon content.Node) (templ.Component, error) {
	p := dropdown.Props{}
	if item.DropdownProps != nil {
		copy, err := snapshot(*item.DropdownProps)
		if err != nil {
			return nil, err
		}
		p = copy
	}
	if p.Placement == "" {
		p.Placement = dropdown.Bottom
	}
	mp, err := snapshot(item.Menu.Props)
	if err != nil {
		return nil, err
	}
	if item.Menu.Items != nil {
		mp.Items = make([]menu.Item, len(item.Menu.Items))
		for i, entry := range item.Menu.Items {
			n := entry.Label
			if n.IsNullish() {
				n = entry.Title
			}
			if entry.Path != "" {
				n = content.View(element.HTML("a")(templ.Attributes{"href": href.Or("") + entry.Path, "data-antgo-reset": "false"}, node(n)))
			}
			current := entry.Item
			current.Label = n
			if !current.Key.IsSet() {
				current.Key = key.Int(int64(i))
			}
			if h, ok := entry.Href.Get(); ok {
				current.Attrs = maps.Clone(current.Attrs)
				if current.Attrs == nil {
					current.Attrs = templ.Attributes{}
				}
				current.Attrs["href"] = h
			}
			mp.Items[i] = current
		}
	}
	p.Menu = &mp
	if b.id != "" && p.ID == "" && p.Ref.ID() == "" {
		suffix := strconv.Itoa(index)
		if item.Key.IsSet() {
			suffix = fmt.Sprintf("%x", sha256.Sum256([]byte(item.Key.Canonical())))
		}
		p.ID = b.id + "-dropdown-" + suffix
	}
	if !p.Key.IsSet() {
		p.Key = item.Key
	}
	// Native Breadcrumb owns the actual span child. Other Dropdown capability props remain intact.
	p.Child = content.View(render.Group(body, role(index, "dropdownIcon", node(icon))))
	p.RenderTrigger = element.HTML("span")
	p.TriggerClass = templ.Classes(b.prefix+"-overlay-link", p.TriggerClass).String()
	return dropdown.New(p), nil
}
func standalone(ctx context.Context, w io.Writer, item ItemType) error {
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return err
	}
	prefix, err := config.Prefix(ctx, "breadcrumb", item.PrefixCls)
	if err != nil {
		return err
	}
	p := Props{Separator: item.Separator}
	if p.Separator.IsNullish() {
		p.Separator = content.Text("/")
	}
	eval, err := newEvaluator(ctx, p)
	if err != nil {
		return err
	}
	defer eval.cancel()
	b := builder{ctx: ctx, prefix: prefix, separatorPrefix: settings.PrefixCls + "-breadcrumb", props: p, eval: eval, legacy: true, semantics: protocol.SemanticState{ClassNames: map[string]string{}}}
	if item.Type == "separator" {
		return b.separator(0, item.Separator).Render(ctx, w)
	}
	rows, err := b.rows([]ItemType{item}, nil)
	if err != nil {
		return err
	}
	if len(rows) > 0 && p.Separator.Renderable() {
		rows = append(rows, b.separator(0, p.Separator))
	}
	return render.Group(rows...).Render(ctx, w)
}

func legacyRoutes(items []ItemType) []ItemType {
	rows := make([]ItemType, len(items))
	for i, item := range items {
		if item.Title == nil {
			if title, ok := item.BreadcrumbName.Get(); ok {
				item.Title = title
			}
		}
		if item.Children != nil {
			items := make([]MenuItem, len(item.Children))
			for j, child := range item.Children {
				title := content.Node{}
				if s, ok := child.BreadcrumbName.Get(); ok {
					title = content.Text(s)
				}
				items[j] = MenuItem{Item: menu.Item{Key: child.Key, Class: child.Class, Attrs: child.Attrs}, Title: title, Path: child.Path.Or(""), Href: child.Href}
			}
			item.Menu = &Menu{Items: items}
		}
		rows[i] = item
	}
	return rows
}

func validate(p Props) error {
	if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
		return err
	}
	if err := p.Separator.Validate(); err != nil {
		return err
	}
	if err := p.DropdownIcon.Validate(); err != nil {
		return err
	}
	if _, err := orderedParams(p.Params, p.ParamOrder); err != nil {
		return err
	}
	var check func([]ItemType) error
	check = func(items []ItemType) error {
		for _, item := range items {
			if item.Type != "" && item.Type != "separator" {
				return fmt.Errorf("breadcrumb: unsupported item type")
			}
			if item.Href.IsNull() || item.Path.IsNull() || item.BreadcrumbName.IsNull() {
				return fmt.Errorf("breadcrumb: null item field")
			}
			if _, _, _, err := scalarTitle(item.Title); err != nil {
				return err
			}
			if err := render.Attributes(item.Attrs, "id", "class", "style", "href"); err != nil {
				return err
			}
			for name := range item.Attrs {
				if !strings.HasPrefix(name, "data-") && !strings.HasPrefix(name, "aria-") {
					return fmt.Errorf("breadcrumb: item Attrs only admit data/aria")
				}
			}
			if err := item.Separator.Validate(); err != nil {
				return err
			}
			if err := item.DropdownIcon.Validate(); err != nil {
				return err
			}
			if item.Menu != nil {
				for _, entry := range item.Menu.Items {
					if err := entry.Label.Validate(); err != nil {
						return err
					}
					if err := entry.Title.Validate(); err != nil {
						return err
					}
					if entry.Href.IsNull() {
						return fmt.Errorf("breadcrumb: null menu href")
					}
				}
			}
			if err := check(item.Children); err != nil {
				return err
			}
		}
		return nil
	}
	if err := check(p.Items); err != nil {
		return err
	}
	return check(p.Routes)
}
