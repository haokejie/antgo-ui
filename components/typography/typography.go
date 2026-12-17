package typography

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/typographystyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"net/url"
	"slices"
	"strings"
)

type prepared struct {
	id, owner, prefix, theme, cssVar, hash, normalClass, editClass, tag, kind string
	props                                                                     BlockProps
	state                                                                     protocol.SemanticState
	attrs                                                                     templ.Attributes
	nodes                                                                     []content.Node
	measurement                                                               map[int]content.Node
	copy                                                                      *CopyConfig
	edit                                                                      *EditConfig
	ellipsis                                                                  *EllipsisConfig
	copyIcons, copyTitles, symbols                                            []content.Node
	ellipsisTitle                                                             content.Node
	ellipsisTooltip                                                           any
	locale                                                                    map[string]string
	wire                                                                      map[string]any
	editing, expanded                                                         bool
	seed                                                                      string
}

func New(p Props, children ...templ.Component) templ.Component {
	return makeComponent("article", BlockProps{Props: p}, option.Value[float64]{}, nil, children)
}
func Text(p TextProps, children ...templ.Component) templ.Component {
	return makeComponent("text", p, option.Value[float64]{}, nil, children)
}
func Paragraph(p ParagraphProps, children ...templ.Component) templ.Component {
	return makeComponent("paragraph", p, option.Value[float64]{}, nil, children)
}
func Title(p TitleProps, children ...templ.Component) templ.Component {
	return makeComponent("title", p.BlockProps, p.Level, nil, children)
}
func Link(p LinkProps, children ...templ.Component) templ.Component {
	return makeComponent("link", p.BlockProps, option.Value[float64]{}, &p, children)
}

func makeComponent(kind string, raw BlockProps, level option.Value[float64], link *LinkProps, children []templ.Component) templ.Component {
	frozen := cloneBlock(raw)
	children = slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneBlock(frozen)
		ctx, actual := render.Children(ctx, children)
		var err error
		ctx = templ.ClearChildren(ctx)
		list := []templ.Component{}
		for _, node := range actual {
			if hasChild(node) {
				list = append(list, node)
			}
		}
		if p.Content.IsSet() && p.Nodes != nil || len(list) > 0 && (p.Content.IsSet() || p.Nodes != nil) {
			return fmt.Errorf("typography: Content, Nodes and children are mutually exclusive")
		}
		nodes := slices.Clone(p.Nodes)
		array := p.Nodes != nil
		if p.Content.IsSet() {
			nodes = []content.Node{p.Content}
		}
		if len(list) > 0 {
			nodes = []content.Node{content.View(render.Group(list...))}
		}
		if nodes == nil {
			nodes = []content.Node{}
		}
		for _, node := range nodes {
			if err = node.Validate(); err != nil {
				return err
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "typography", p.PrefixCls)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("typography: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id := scope.Identity(ctx, p.ID, "typography", p.Key)
		owner := id + "-source"
		if _, err = scope.InstanceID(ctx, owner, "typography", p.Key); err != nil {
			return err
		}
		if err = render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		direction := p.Direction
		if direction == "" {
			direction = settings.Direction
		}
		if direction != config.LTR && direction != config.RTL {
			return fmt.Errorf("typography: invalid direction")
		}
		p.PrefixCls = prefix
		p.Direction = direction
		tag := "article"
		warnings := []protocol.DevWarning{}
		switch kind {
		case "article":
			if p.Component != "" {
				tag = p.Component
			}
		case "text":
			tag = "span"
		case "paragraph":
			tag = "div"
		case "link":
			tag = "a"
		case "title":
			n := level.Or(1)
			if level.IsNull() || !slices.Contains([]float64{1, 2, 3, 4, 5}, n) {
				warnings = append(warnings, devwarning.Add(ctx, "Typography.Title", "usage", "Title only accept `1 | 2 | 3 | 4 | 5` as `level` value. And `5` need 4.6.0+ version.", false)...)
				n = 1
			}
			tag = fmt.Sprintf("h%d", int(n))
		}
		p.Component = tag
		if !slices.Contains([]Type{"", Secondary, Success, Warning, Danger}, p.Type) {
			return fmt.Errorf("typography: invalid type")
		}
		if p.Title.IsSet() {
			if _, ok := attrs["title"]; ok {
				return fmt.Errorf("typography: Title and title attribute are mutually exclusive")
			}
			if text, ok := p.Title.Get(); ok {
				attrs["title"] = text
			}
		}
		if link != nil {
			for name, value := range map[string]option.Value[string]{"href": link.Href, "target": link.Target, "rel": link.Rel} {
				if value.IsSet() {
					if _, ok := attrs[name]; ok {
						return fmt.Errorf("typography: duplicate %s", name)
					}
					if text, ok := value.Get(); ok {
						attrs[name] = text
					}
				}
			}
			if attrs["target"] == "_blank" {
				if _, ok := attrs["rel"]; !ok && !link.Rel.IsSet() {
					attrs["rel"] = "noopener noreferrer"
				}
			}
			if href, ok := attrs["href"].(string); ok {
				u, e := url.Parse(href)
				if e != nil || strings.ContainsAny(href, "\x00\r\n\t") || u.Scheme != "" && !slices.Contains([]string{"http", "https", "mailto", "tel"}, strings.ToLower(u.Scheme)) {
					return fmt.Errorf("typography: unsupported href")
				}
			}
		}
		copyCfg, err := effectiveCopy(p.Copyable)
		if err != nil {
			return err
		}
		editCfg, err := effectiveEdit(p.Editable)
		if err != nil {
			return err
		}
		ellCfg, err := effectiveEllipsis(p.Ellipsis)
		if err != nil {
			return err
		}
		if kind == "article" {
			copyCfg, editCfg, ellCfg = nil, nil, nil
		}
		if ellCfg != nil && ellCfg.RowsBind.IsSet() && (kind == "text" || kind == "link") {
			return fmt.Errorf("typography: RowsBind requires Paragraph or Title")
		}
		if kind == "text" && ellCfg != nil {
			if ellCfg.Rows.IsSet() || ellCfg.Expandable != nil {
				warnings = append(warnings, devwarning.Add(ctx, "Typography.Text", "usage", "`ellipsis` do not support `expandable` or `rows` props.", false)...)
			}
			q := *ellCfg
			q.Rows = option.Value[float64]{}
			q.Expandable = nil
			ellCfg = &q
		}
		if kind == "link" && ellCfg != nil {
			if _, ok := p.Ellipsis.(bool); !ok {
				warnings = append(warnings, devwarning.Add(ctx, "Typography.Link", "usage", "`ellipsis` only supports boolean value.", false)...)
			}
			ellCfg = &EllipsisConfig{}
		}
		defaults := settings.Typography
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		var info any = cloneBlock(p)
		if kind == "article" {
			info = cloneBase(p.Props)
		}
		state, err := semantics(ctx, p.Props, info, defaults)
		if err != nil {
			return err
		}
		states := []protocol.SemanticState{state}
		shimmer, err := shimmerStyle(ctx, p.Shimmer, settings.PrefixCls, p.Style)
		if err != nil {
			return err
		}
		if shimmer != nil {
			if _, explicit := attrs["aria-busy"]; !explicit {
				attrs["aria-busy"] = fmt.Sprint(!p.Disabled)
			}
			if _, explicit := attrs["aria-disabled"]; p.Disabled && !explicit {
				attrs["aria-disabled"] = "true"
			}
			states = append(states, protocol.SemanticState{Key: "shimmer", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", shimmer)}})
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		locale := map[string]string{}
		for _, name := range []string{"edit", "copy", "copied", "expand", "collapse"} {
			locale[name], err = settings.Locale.Text("Text", name)
			if err != nil {
				return err
			}
		}
		sourceValues := []map[string]any{}
		display := []map[string]any{}
		for index, node := range nodes {
			v, e := sourceValue(node, id, "content", index)
			if e != nil {
				return e
			}
			sourceValues = append(sourceValues, map[string]any{"undefined": node.Kind() == "", "value": v})
			if !node.IsNullish() && node.Kind() != "bool" {
				display = append(display, map[string]any{"index": index, "value": v, "element": slices.Contains([]string{"view", "ref", "builtin"}, node.Kind())})
			}
		}
		var encodedContent struct {
			Children protocol.ComputedValue   `json:"children"`
			Nodes    []protocol.ComputedValue `json:"nodes"`
		}
		if err = evaluate(ctx, "encodeContent", map[string]any{"nodes": sourceValues, "array": array, "absent": len(nodes) == 0 && !array}, &encodedContent); err != nil {
			return err
		}
		childWire := encodedContent.Children
		for _, item := range display {
			index := item["index"].(int)
			item["value"] = encodedContent.Nodes[index]
		}

		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		wire := map[string]any{"rootId": id, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "kind": kind, "tag": tag, "direction": string(direction), "type": string(p.Type), "disabled": p.Disabled, "decorations": []string{}, "children": childWire, "nodes": display, "semantics": states, "events": events, "warnings": warnings, "placement": "end"}
		if text, ok := attrs["title"].(string); ok {
			wire["title"] = text
		}
		if p.Actions != nil && p.Actions.Placement != "" {
			if !slices.Contains([]string{"start", "end"}, p.Actions.Placement) {
				return fmt.Errorf("typography: invalid action placement")
			}
			wire["placement"] = p.Actions.Placement
		}
		var tags []string
		if err = evaluate(ctx, "decorationTags", map[string]bool{"mark": p.Mark, "code": p.Code, "underline": p.Underline, "delete": p.Delete, "strong": p.Strong, "keyboard": p.Keyboard, "italic": p.Italic}, &tags); err != nil {
			return err
		}
		wire["decorations"] = tags
		normalClass := templ.Classes(prefix, p.Class, p.RootClass, templ.KV(prefix+"-rtl", direction == config.RTL), templ.KV(prefix+"-"+string(p.Type), p.Type != ""), templ.KV(prefix+"-disabled", p.Disabled), templ.KV(prefix+"-shimmer", shimmer != nil && !p.Disabled), templ.KV(prefix+"-link", kind == "link")).String()
		editClass := templ.Classes(prefix, p.Class, prefix+"-edit-content", prefix+"-"+tag, templ.KV(prefix+"-rtl", direction == config.RTL)).String()
		v := prepared{id: id, owner: owner, prefix: prefix, theme: theme, cssVar: settings.CSSVar.Key, hash: hash, normalClass: normalClass, editClass: editClass, tag: tag, kind: kind, props: p, state: state, attrs: attrs, nodes: nodes, copy: copyCfg, edit: editCfg, ellipsis: ellCfg, locale: locale, wire: wire}
		if err = v.prepareInteractive(ctx); err != nil {
			return err
		}
		var initial struct {
			CSS      string `json:"css"`
			IconOnly bool   `json:"iconOnly"`
		}
		if err = evaluate(ctx, "prepareSSR", map[string]any{"owner": owner, "config": wire}, &initial); err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(owner), owner, initial.CSS); err != nil {
			return err
		}
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(typographystyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), typographystyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		if _, err = configuration.TokenConsumer(ctx, "Typography"); err != nil {
			return err
		}
		scope.Require("typography")
		return v.render(ctx, w)
	})
}
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err == nil {
			scope.Require("typography-static")
		}
		return err
	})
}
