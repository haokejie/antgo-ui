// Package card groups content, metadata and grids in a bordered surface.
package card

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/cardstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
	"strconv"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Variant = config.CardVariant

const (
	Outlined   Variant = "outlined"
	Borderless Variant = "borderless"
)

type Size string

const (
	Medium  Size = "medium"
	Small   Size = "small"
	Default Size = "default"
)

type Type string

const Inner Type = "inner"

type Props struct {
	ID, Class, RootClass, PrefixCls   string
	Ref                               Ref
	Key                               key.Value
	Attrs                             templ.Attributes
	Events                            event.DOMEvents
	Title, Extra, Cover, Body         content.Node
	Actions                           []content.Node
	Loading, Hoverable                bool
	Size                              Size
	Type                              Type
	Variant                           Variant
	Bordered                          option.Value[bool]
	HeadStyle, BodyStyle              semantic.Style
	ClassNames                        semantic.ClassNames
	Styles                            semantic.Styles
	Style                             semantic.Style
	ResolveSemantic                   semantic.Resolver
	TabList                           []TabItem
	ActiveTabKey, DefaultActiveTabKey option.Value[string]
	// TabBarExtraContent accepts content.Node or tabs.Extra for left/right slots.
	TabBarExtraContent any
	TabProps           *tabs.Props
	OnTabChange        event.Binding[TabChange]
}
type GridProps struct {
	ID, Class, PrefixCls string
	Ref                  Ref
	Key                  key.Value
	Attrs                templ.Attributes
	Events               event.DOMEvents
	Hoverable            option.Value[bool]
	Style                semantic.Style
}
type MetaProps struct {
	ID, Class, PrefixCls       string
	Ref                        Ref
	Key                        key.Value
	Attrs                      templ.Attributes
	Events                     event.DOMEvents
	Avatar, Title, Description content.Node
	ClassNames                 semantic.ClassNames
	Styles                     semantic.Styles
	Style                      semantic.Style
	ResolveSemantic            semantic.Resolver
}

type cardNode struct {
	kind     string
	props    Props
	grid     GridProps
	meta     MetaProps
	children []templ.Component
}

func New(p Props, children ...templ.Component) templ.Component {
	return cardNode{kind: "card", props: cloneProps(p), children: slices.Clone(children)}
}
func Grid(p GridProps, children ...templ.Component) templ.Component {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	return cardNode{kind: "grid", grid: p, children: slices.Clone(children)}
}
func Meta(p MetaProps) templ.Component { return cardNode{kind: "meta", meta: cloneMeta(p)} }
func (n cardNode) Render(ctx context.Context, w io.Writer) error {
	if c, _ := ctx.Value(collectionKey{}).(*collection); c != nil {
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		if !isNop(slot) {
			n.children = append(slices.Clone(n.children), slot)
		}
		c.nodes = append(c.nodes, logicalNode{body: n, grid: n.kind == "grid"})
		return nil
	}
	switch n.kind {
	case "card":
		return n.renderCard(ctx, w)
	case "grid":
		return n.renderGrid(ctx, w)
	case "meta":
		return n.renderMeta(ctx, w)
	}
	return fmt.Errorf("card: invalid kind")
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Actions = slices.Clone(p.Actions)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	p.Style = maps.Clone(p.Style)
	p.HeadStyle = maps.Clone(p.HeadStyle)
	p.BodyStyle = maps.Clone(p.BodyStyle)
	p.TabList = slices.Clone(p.TabList)
	for i := range p.TabList {
		p.TabList[i].Style = maps.Clone(p.TabList[i].Style)
	}
	if p.TabProps != nil {
		tabs := p.TabProps.Clone()
		p.TabProps = &tabs
	}
	return p
}
func cloneMeta(p MetaProps) MetaProps {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	p.Style = maps.Clone(p.Style)
	return p
}
func cloneStyles(m semantic.Styles) semantic.Styles {
	if m == nil {
		return nil
	}
	result := semantic.Styles{}
	for k, v := range m {
		result[k] = maps.Clone(v)
	}
	return result
}

var cardParts = []string{"root", "header", "body", "extra", "title", "actions", "cover"}
var metaParts = []string{"root", "section", "avatar", "title", "description"}

type base struct {
	hash                                                                    string
	id, prefix, theme, cssvar, classes, stateKey, wire, kind, callerClasses string
	attrs                                                                   templ.Attributes
	semantics                                                               protocol.SemanticState
}

func prepare(ctx context.Context, kind, id string, ref Ref, k key.Value, prefix string, attrs templ.Attributes, events event.DOMEvents, defaults *semantic.Config, local semantic.Slots, ordinary semantic.Style, resolver semantic.Resolver, props any, parts []string, legacy map[string]semantic.Style, warnings []protocol.DevWarning, variantSource *protocol.VariantSource) (base, error) {
	b := base{kind: kind}
	var err error
	if err = render.Attributes(attrs, "id", "class", "style"); err != nil {
		return b, err
	}
	b.attrs, err = render.NativeAttributes(attrs)
	if err != nil {
		return b, err
	}
	if ref.id != "" {
		if id != "" && id != ref.id {
			return b, fmt.Errorf("card: ID and Ref disagree")
		}
		id = ref.id
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return b, err
	}
	b.id, err = scope.InstanceID(ctx, id, "card", k)
	if err != nil {
		return b, err
	}
	b.stateKey = render.StateKey(id, k)
	b.prefix, err = config.Prefix(ctx, "card", prefix)
	if err != nil {
		return b, err
	}
	b.theme, err = render.ThemeID(ctx)
	if err != nil {
		return b, err
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return b, err
	}
	b.cssvar = settings.CSSVar.Key
	if defaults == nil {
		defaults = &semantic.Config{}
	}

	states := []protocol.SemanticState{}
	keys := []string{"static"}
	var effective *string
	if variantSource != nil {
		value := string(props.(Props).Variant)
		effective = &value
		if variantSource.Explicit == "" && !variantSource.Borderless && (variantSource.FormOwner != nil || settings.Card == nil || settings.Card.Variant == "") {
			keys = []string{"outlined", "borderless", "filled", "underlined"}
		}
	}
	actionCount := 0
	var initial protocol.SemanticState
	for _, stateKey := range keys {
		stateProps := props
		if stateKey != "static" {
			p := cloneProps(props.(Props))
			p.Variant = Variant(stateKey)
			stateProps = p
		}
		provider, dynamic := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneSemanticProps(stateProps)})
			if err != nil {
				return b, err
			}
		}
		if resolver != nil {
			dynamic = semantic.Clone(resolver(semantic.Info{Props: cloneSemanticProps(stateProps)}))
		}
		for _, v := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, local, dynamic} {
			if err = semanticstyles.ValidateSlots(v, parts...); err != nil {
				return b, err
			}
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range parts {
			layers := []semantic.Style{legacy[part], defaults.Styles[part], provider.Styles[part]}
			if part == "root" {
				layers = append(layers, defaults.Style)
			}
			layers = append(layers, local.Styles[part], dynamic.Styles[part])
			if part == "root" {
				layers = append(layers, ordinary)
			}
			styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
		}
		b.semantics = protocol.SemanticState{Key: stateKey, ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, local.ClassNames, dynamic.ClassNames), Styles: styles}
		if err = semanticstyles.Validate([]protocol.SemanticState{b.semantics}, parts...); err != nil {
			return b, err
		}
		actionCount = 0
		if p, ok := stateProps.(Props); ok && kind == "card" {
			actionCount = len(p.Actions)
		}
		if actionCount > 0 {
			width := strconv.FormatFloat(100/float64(actionCount), 'f', -1, 64) + "%"
			for i := 0; i < actionCount; i++ {
				b.semantics.Styles = append(b.semantics.Styles, semanticstyles.OrderedStyle("action-"+strconv.Itoa(i), semantic.Style{"width": width}))
			}
		}

		states = append(states, b.semantics)
		if stateKey == "static" || effective != nil && stateKey == *effective {
			initial = b.semantics
		}
	}
	b.semantics = initial
	css, err := semanticstyles.OwnedCSS(b.id, states)
	if err != nil {
		return b, err
	}
	if err = scope.RegisterStyle(semanticstyles.ID(b.id), b.id, css); err != nil {
		return b, err
	}
	if kind == "card" {
		if b.hash, err = cardstyles.Sheet.Prepare(ctx, b.prefix); err != nil {
			return b, err
		}
	}
	listeners, err := control.DOMEvents(ctx, events)
	if err != nil {
		return b, err
	}
	raw, err := protocol.Marshal("CardConfig", protocol.CardConfig{Kind: kind, ActionCount: actionCount, Semantics: states, VariantSource: variantSource, Variant: effective, Events: listeners, Warnings: warnings, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls})
	if err != nil {
		return b, err
	}
	b.wire = string(raw)
	scope.Require("card")
	return b, nil
}
func (n cardNode) renderCard(ctx context.Context, w io.Writer) error {
	p := cloneProps(n.props)
	if p.Size != "" && p.Size != Small && p.Size != Medium && p.Size != "middle" && p.Size != Default {
		return fmt.Errorf("card: invalid size")
	}
	if p.Type != "" && p.Type != Inner {
		return fmt.Errorf("card: invalid type")
	}
	if p.Variant != "" && p.Variant != Outlined && p.Variant != Borderless {
		return fmt.Errorf("card: invalid variant")
	}
	if p.Bordered.IsNull() {
		return fmt.Errorf("card: bordered cannot be null")
	}
	for _, v := range append([]content.Node{p.Title, p.Extra, p.Cover, p.Body}, p.Actions...) {
		if e := v.Validate(); e != nil {
			return e
		}
	}
	settings, e := config.CurrentConfig(ctx)
	if e != nil {
		return e
	}
	defaults := settings.Card
	if defaults == nil {
		defaults = &config.CardConfig{}
	}
	merged := cloneProps(p)
	if merged.Size == "" {
		merged.Size = Size(settings.ComponentSize)
	}
	merged.Variant = Variant(variantcontext.Resolve(ctx, variantcontext.Variant(p.Variant), p.Bordered, variantcontext.Variant(defaults.Variant), settings.Variant))
	strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
	warnings := []protocol.DevWarning{}
	if p.Size == Default {
		warnings = append(warnings, devwarning.Add(ctx, "Card", "deprecated", "`size=\"default\"` is deprecated. Please use `size=\"medium\"` instead.", strict)...)
	}
	for _, v := range []struct {
		present   bool
		old, next string
	}{{p.HeadStyle != nil, "headStyle", "styles.header"}, {p.BodyStyle != nil, "bodyStyle", "styles.body"}, {p.Bordered.IsSet(), "bordered", "variant"}} {
		if v.present {
			warnings = append(warnings, devwarning.Add(ctx, "Card", "deprecated", "`"+v.old+"` is deprecated. Please use `"+v.next+"` instead.", strict)...)
		}
	}
	variantSource := variantcontext.Source(ctx, variantcontext.Variant(p.Variant), p.Bordered)
	b, e := prepare(ctx, "card", p.ID, p.Ref, p.Key, p.PrefixCls, p.Attrs, p.Events, &defaults.Config, semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, p.Style, p.ResolveSemantic, merged, cardParts, map[string]semantic.Style{"header": p.HeadStyle, "body": p.BodyStyle}, warnings, &variantSource)
	if e != nil {
		return e
	}
	slot := templ.GetChildren(ctx)
	ctx = templ.ClearChildren(ctx)
	items, e := collect(ctx, n.children, slot)
	if e != nil {
		return e
	}
	if logicalPresence(p.Body) {
		items = append([]logicalNode{{value: &p.Body}}, items...)
	}
	hasGrid := false
	children := []templ.Component{}
	for _, item := range items {
		hasGrid = hasGrid || item.grid
		children = append(children, item)
	}
	b.callerClasses = templ.Classes(defaults.Class, p.Class, p.RootClass).String()
	b.classes = templ.Classes(b.prefix, defaults.Class, p.Class, p.RootClass, b.semantics.ClassNames["root"], templ.KV(b.prefix+"-loading", p.Loading), templ.KV(b.prefix+"-bordered", merged.Variant != Borderless), templ.KV(b.prefix+"-hoverable", p.Hoverable), templ.KV(b.prefix+"-contain-grid", hasGrid), templ.KV(b.prefix+"-contain-tabs", len(p.TabList) > 0), templ.KV(b.prefix+"-small", merged.Size == Small), templ.KV(b.prefix+"-type-inner", p.Type == Inner), templ.KV(b.prefix+"-rtl", settings.Direction == config.RTL)).String()
	headTabs, e := composeTabs(p, merged.Size, b)
	if e != nil {
		return e
	}
	var body templ.Component = render.Group(children...)
	if p.Loading {
		body = skeleton.New(skeleton.Props{Active: true, Title: false, Paragraph: skeleton.ParagraphConfig{Rows: option.Some(4)}})
	}
	return cardTemplate(b, p, headTabs, body, p.Loading || len(items) > 0).Render(ctx, w)
}
func (n cardNode) renderGrid(ctx context.Context, w io.Writer) error {
	p := n.grid
	if p.Hoverable.IsNull() {
		return fmt.Errorf("card: Grid.hoverable cannot be null")
	}
	b, e := prepare(ctx, "grid", p.ID, p.Ref, p.Key, p.PrefixCls, p.Attrs, p.Events, nil, semantic.Slots{}, p.Style, nil, p, []string{"root"}, nil, []protocol.DevWarning{}, nil)
	if e != nil {
		return e
	}
	b.classes = templ.Classes(b.prefix+"-grid", p.Class, templ.KV(b.prefix+"-grid-hoverable", p.Hoverable.Or(true))).String()
	ctx, children := render.Children(ctx, n.children)
	return gridTemplate(b, render.Group(children...)).Render(ctx, w)
}
func (n cardNode) renderMeta(ctx context.Context, w io.Writer) error {
	p := cloneMeta(n.meta)
	for _, v := range []content.Node{p.Avatar, p.Title, p.Description} {
		if e := v.Validate(); e != nil {
			return e
		}
	}
	settings, e := config.CurrentConfig(ctx)
	if e != nil {
		return e
	}
	b, e := prepare(ctx, "meta", p.ID, p.Ref, p.Key, p.PrefixCls, p.Attrs, p.Events, settings.CardMeta, semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, p.Style, p.ResolveSemantic, cloneMeta(p), metaParts, nil, []protocol.DevWarning{}, nil)
	if e != nil {
		return e
	}
	defaultsClass := ""
	if settings.CardMeta != nil {
		defaultsClass = settings.CardMeta.Class
	}
	b.classes = templ.Classes(b.prefix+"-meta", p.Class, defaultsClass, b.semantics.ClassNames["root"]).String()
	return metaTemplate(b, p).Render(ctx, w)
}

func cloneSemanticProps(p any) any {
	switch v := p.(type) {
	case Props:
		return cloneProps(v)
	case MetaProps:
		return cloneMeta(v)
	default:
		return p
	}
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return cardstyles.Sheet.Styles(prefixes...)
}
