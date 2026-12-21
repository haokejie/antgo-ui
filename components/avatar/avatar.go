// Package avatar implements Avatar and the native Avatar.Group overflow contract.
package avatar

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/avatarcontext"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/avatarstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"reflect"
	"slices"
	"strings"
	"unicode/utf16"
)

type Shape string

const (
	Circle Shape = "circle"
	Square Shape = "square"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

// Responsive accepts all seven native breakpoint names, including xxxl.
type Responsive map[string]float64

// ImageError notifies Go/DSL handlers; synchronous native return-false behavior
// is declared by PreserveImageOnError or PreserveImageWhen.
type ImageError struct {
	Src string `json:"src"`
}
type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Style                           semantic.Style
	Events                          event.DOMEvents
	Shape                           Shape
	// Size accepts a native preset, a finite number (including zero), or Responsive.
	Size                          any
	Gap                           option.Value[float64]
	BindGap                       state.Binding[float64]
	Src, Icon, Body               content.Node
	SrcSet, Alt, CrossOrigin      option.Value[string]
	Draggable                     option.Value[bool]
	HasChildren                   option.Value[bool]
	PreserveImageOnError          bool
	PreserveImageWhen             state.Condition
	BindSrc, BindSrcSet, BindText state.Binding[string]
	OnError                       event.Binding[ImageError]
	OnClick                       event.Binding[event.DOMEvent]
}
type avatarNode struct {
	props     Props
	children  []templ.Component
	forwarded templ.Attributes
}

func New(props Props, children ...templ.Component) templ.Component {
	return avatarNode{props: props, children: slices.Clone(children)}
}
func (a avatarNode) Render(ctx context.Context, w io.Writer) error {
	if c, _ := ctx.Value(collectionKey{}).(*collection); c != nil {
		children := slices.Clone(a.children)
		slot := templ.GetChildren(ctx)
		if !isNop(slot) {
			children = append(children, slot)
		}
		a.children = children
		c.nodes = append(c.nodes, logicalNode{body: a})
		return nil
	}
	return a.render(ctx, w)
}

type view struct {
	Hash                                                                              string
	ID, StateKey, Prefix, Theme, CSSVar, Class, Lang, Config, Kind, Mode, LetterClass string
	Attrs                                                                             templ.Attributes
	Body                                                                              templ.Component
	Sources                                                                           []prepared
	Src                                                                               string
	SrcSet, Alt, CrossOrigin                                                          option.Value[string]
	Draggable                                                                         option.Value[bool]
}
type prepared struct {
	Kind string
	Body templ.Component
}

func identity(ctx context.Context, id string, ref Ref, k key.Value) (string, error) {
	if ref.id != "" {
		if id != "" && id != ref.id {
			return "", fmt.Errorf("avatar: ID and Ref disagree")
		}
		id = ref.id
	}
	scope, e := render.FromContext(ctx)
	if e != nil {
		return "", e
	}
	return scope.InstanceID(ctx, id, "avatar", k)
}
func stringBinding(ctx context.Context, b state.Binding[string], value string) (string, *protocol.ValueBinding, error) {
	if !b.IsSet() {
		return value, nil, nil
	}
	raw, initial, e := b.Source(ctx)
	if e != nil {
		return "", nil, e
	}
	v, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if e != nil {
		return "", nil, e
	}
	if e = control.ValidateStringBinding(ctx, &v, "avatar"); e != nil {
		return "", nil, e
	}
	return initial, &v, nil
}
func (a avatarNode) render(ctx context.Context, w io.Writer) error {
	p := a.props
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = semanticstyles.MergeStyle(p.Style)
	nodes := slices.Clone(a.children)
	slot := templ.GetChildren(ctx)
	if !isNop(slot) {
		nodes = append(nodes, slot)
	}
	ctx = templ.ClearChildren(ctx)
	if p.Body.IsSet() && len(nodes) > 0 {
		return fmt.Errorf("avatar: Body and children are exclusive")
	}
	for _, n := range []content.Node{p.Src, p.Icon, p.Body} {
		if e := n.Validate(); e != nil {
			return e
		}
		if n.Kind() == "builtin" {
			return fmt.Errorf("avatar: consumer-owned elements require a Go view or Ref")
		}
	}
	if p.BindSrc.IsSet() && p.Src.IsSet() || p.BindText.IsSet() && (p.Body.IsSet() || len(nodes) > 0) || p.BindSrcSet.IsSet() && p.SrcSet.IsSet() {
		return fmt.Errorf("avatar: each content source has one owner")
	}
	if p.Gap.IsNull() || p.Draggable.IsNull() || p.HasChildren.IsNull() {
		return fmt.Errorf("avatar: null scalar prop")
	}
	gap, _, gapBinding, err := control.Resolve(control.WithoutField(ctx), p.Gap, option.Value[float64]{}, p.BindGap, 4)
	if err != nil {
		return err
	}
	if gapBinding != nil {
		if err = control.ValidateNumberBinding(ctx, gapBinding, "avatar"); err != nil {
			return err
		}
	}
	if !avatarcontext.Safe(gap) {
		return fmt.Errorf("avatar: gap must be finite and safe")
	}
	if p.Shape != "" && p.Shape != Circle && p.Shape != Square {
		return fmt.Errorf("avatar: invalid shape")
	}
	var e error
	p.Attrs, e = render.NativeAttributes(p.Attrs)
	if e != nil {
		return e
	}
	if p.Attrs == nil {
		p.Attrs = templ.Attributes{}
	}
	if e = render.Attributes(p.Attrs, "id", "class", "style", "lang"); e != nil {
		return e
	}
	settings, e := config.CurrentConfig(ctx)
	if e != nil {
		return e
	}
	scope, e := render.FromContext(ctx)
	if e != nil {
		return e
	}
	id := ""
	if a.forwarded != nil {
		id, _ = a.forwarded["id"].(string)
		if id == "" {
			return fmt.Errorf("avatar: missing forwarded root ID")
		}
	} else {
		id, e = identity(ctx, p.ID, p.Ref, p.Key)
		if e != nil {
			return e
		}
	}
	prefix, e := config.Prefix(ctx, "avatar", p.PrefixCls)
	if e != nil {
		return e
	}
	themeID, e := render.ThemeID(ctx)
	if e != nil {
		return e
	}
	resolved, e := configuration.CurrentStyle(ctx)
	if e != nil {
		return e
	}
	if e = gridcontext.ValidateBreakpoints(resolved.Token); e != nil {
		return e
	}
	parent := avatarcontext.Current(ctx)
	size, shape, e := appearance(p, settings, parent)
	if e != nil {
		return e
	}
	srcKind := "absent"
	src := ""
	truth := false
	switch p.Src.Kind() {
	case "text":
		srcKind = "url"
		src = p.Src.TextValue()
		truth = src != ""
	case "view", "ref":
		srcKind = "element"
		truth = true
	case "number":
		srcKind = "other"
		truth = p.Src.NumberValue() != 0
	case "bool":
		srcKind = "other"
		truth = p.Src.BoolValue()
	}
	var srcBind, setBind, textBind *protocol.ValueBinding
	src, srcBind, e = stringBinding(ctx, p.BindSrc, src)
	if e != nil {
		return e
	}
	if srcBind != nil {
		srcKind = "url"
		truth = src != ""
	}
	if srcKind == "url" {
		if _, e = contents.ImageURLProfile(src, true); e != nil {
			return e
		}
	}
	srcSet, setBind, e := stringBinding(ctx, p.BindSrcSet, p.SrcSet.Or(""))
	if e != nil {
		return e
	}
	text, textBind, e := stringBinding(ctx, p.BindText, "")
	if e != nil {
		return e
	}
	if textBind != nil {
		p.Body = content.Text(text)
	}
	hasIcon := p.Icon.Renderable()
	hasChildren := p.Body.Renderable() || len(nodes) > 0
	hasChildren = p.HasChildren.Or(hasChildren)
	mode := "letter"
	if srcKind == "url" {
		mode = "image"
	} else if srcKind == "element" {
		mode = "element"
	} else if hasIcon {
		mode = "icon"
	}
	body := render.Group(nodes...)
	if p.Body.IsSet() {
		body = contents.Render(p.Body, nil)
	}
	candidates := map[string]templ.Component{"letter": body, "icon": contents.Render(p.Icon, nil), "element": contents.Render(p.Src, nil)}
	modes := []string{mode}
	if srcKind == "url" {
		if hasIcon {
			modes = append(modes, "icon")
		} else {
			modes = append(modes, "letter")
		}
	}
	sources := []prepared{}
	var visible templ.Component = templ.NopComponent
	preserve, _, e := control.Condition(ctx, p.PreserveImageWhen)
	if e != nil {
		return e
	}
	onError, e := control.Event(ctx, p.OnError)
	if e != nil {
		return e
	}
	onClick, e := control.Event(ctx, p.OnClick)
	if e != nil {
		return e
	}
	events, e := control.DOMEvents(ctx, p.Events)
	if e != nil {
		return e
	}
	defaults := settings.Avatar
	if defaults == nil {
		defaults = &config.AvatarConfig{}
	}
	base := baseClasses(prefix, shape, defaults, p)
	// Forwarded Popover classes and attributes belong to the same native span.
	if a.forwarded != nil {
		if c, ok := a.forwarded["class"].(string); ok {
			base = mergeForwarded(base, c)
		}
		for k, v := range a.forwarded {
			if k != "id" && k != "class" && k != "data-antgo-reset" && k != "data-antgo-semantic-owner" && k != "data-antgo-semantic-state" {
				p.Attrs[k] = v
			}
		}
	}
	styles := []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", defaults.Style, p.Style)}
	warnings := []protocol.DevWarning{}
	if p.Icon.Kind() == "text" && len(utf16.Encode([]rune(p.Icon.TextValue()))) > 2 {
		warnings = append(warnings, devwarning.Add(ctx, "Avatar", "breaking", "`icon` is using ReactNode instead of string naming in v4. Please check `"+p.Icon.TextValue()+"` at https://ant.design/components/icon", true)...)
	}
	wire := protocol.AvatarConfig{Kind: "avatar", RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, BaseClass: base, Size: size, Shape: shape, Gap: gap, GapBinding: gapBinding, SrcKind: srcKind, Src: src, SrcSet: srcSet, SrcSetPresent: p.BindSrcSet.IsSet() || p.SrcSet.IsSet() && !p.SrcSet.IsNull(), SrcIdentity: sourceIdentity(p.Src), SrcTruthy: truth, HasIcon: hasIcon, HasChildren: hasChildren, PreserveImage: p.PreserveImageOnError, PreserveImageWhen: preserve, SrcBinding: srcBind, SrcSetBinding: setBind, TextBinding: textBind, OnError: onError, OnClick: onClick, Events: events, Styles: styles, Context: parent, Warnings: warnings}
	classes := avatarClasses(prefix, wire)
	css, e := avatarCSS(id, prefix, wire, false, 1)
	if e != nil {
		return e
	}
	hash, e := avatarstyles.Sheet.Prepare(ctx, prefix)
	if e != nil {
		return e
	}
	if e = scope.RegisterStyle(semanticstyles.ID(id)+"-motion-avatar", id+":motion:avatar", css); e != nil {
		return e
	}
	encoded, e := protocol.Marshal("AvatarConfig", wire)
	if e != nil {
		return e
	}
	scope.Require("avatar")
	for _, kind := range modes {
		if kind == "image" {
			continue
		}
		component := candidates[kind]
		var b bytes.Buffer
		if kind != mode {
			e = func() error { restore := scope.DeferStyles(); defer restore(); return component.Render(ctx, &b) }()
		} else {
			e = component.Render(ctx, &b)
		}
		if e != nil {
			return e
		}
		cached := templ.Raw(b.String())
		sources = append(sources, prepared{Kind: kind, Body: cached})
		if kind == mode {
			visible = cached
		}
	}
	return template(view{Hash: hash, ID: id, StateKey: render.StateKey(stableID(p.ID, p.Ref), p.Key), Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Class: classes, Lang: strings.ReplaceAll(settings.Locale.Name(), "_", "-"), Config: string(encoded), Kind: "avatar", Mode: mode, LetterClass: prefix + "-string", Attrs: p.Attrs, Body: visible, Sources: sources, Src: src, SrcSet: srcSetOption(p.SrcSet, p.BindSrcSet.IsSet(), srcSet), Alt: p.Alt, CrossOrigin: p.CrossOrigin, Draggable: p.Draggable}).Render(ctx, w)
}
func stableID(id string, ref Ref) string {
	if ref.id != "" {
		return ref.id
	}
	return id
}
func avatarClasses(prefix string, c protocol.AvatarConfig) string {
	classes := []string{c.BaseClass}
	if c.Size != nil && c.Size.Preset != nil {
		if *c.Size.Preset == "large" {
			classes = append(classes, prefix+"-lg")
		}
		if *c.Size.Preset == "small" {
			classes = append(classes, prefix+"-sm")
		}
	}
	if c.SrcKind == "element" || c.SrcTruthy {
		classes = append(classes, prefix+"-image")
	}
	if c.HasIcon {
		classes = append(classes, prefix+"-icon")
	}
	return strings.TrimSpace(strings.Join(classes, " "))
}
func avatarCSS(id, prefix string, c protocol.AvatarConfig, mounted bool, scale float64) (string, error) {
	parameters := map[string]any{"size": c.Size, "hasIcon": c.HasIcon, "hasChildren": c.HasChildren, "screens": map[string]bool{}}
	raw, e := themeengine.AvatarSizeStyle(parameters)
	if e != nil {
		return "", e
	}
	computed := semantic.Style{}
	if values, ok := raw["styles"].(map[string]any); ok {
		for k, v := range values {
			computed[k] = v.(string)
		}
	}
	style := semanticstyles.MergeOrderedStyles("root", semanticstyles.OrderedStyle("root", computed), c.Styles[0])
	css, e := semanticstyles.OwnedCSS(id, []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{style}}})
	if e != nil {
		return "", e
	}
	selector := `[data-antgo-semantic-owner="` + semanticstyles.Quote(id) + `"][data-antgo-semantic-state="static"] > [data-antgo-avatar-letter="` + semanticstyles.Quote(id) + `"]`
	if mounted {
		css += fmt.Sprintf("%s{transform:scale(%v);}", selector, scale)
	} else {
		css += selector + "{opacity:0;}"
	}
	return css, nil
}

func isNop(c templ.Component) bool {
	if c == nil {
		return true
	}
	v := reflect.ValueOf(c)
	return v.Kind() == reflect.Func && v.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer()
}

func sourceIdentity(n content.Node) string {
	if n.Kind() == "view" {
		return "element"
	}
	b, e := json.Marshal(n)
	if e != nil {
		panic(e)
	}
	return string(b)
}
func srcSetOption(v option.Value[string], bound bool, text string) option.Value[string] {
	if bound {
		return option.Some(text)
	}
	return v
}

func appearance(p Props, settings config.Resolved, parent *protocol.AvatarContext) (*protocol.AvatarSize, string, error) {
	size, e := avatarcontext.Size(p.Size)
	if e != nil {
		return nil, "", e
	}
	if size == nil && parent != nil {
		size = avatarcontext.CloneSize(parent.Size)
	}
	if size == nil {
		preset := settings.ComponentSize
		if preset == "" {
			preset = config.Medium
		}
		size, e = avatarcontext.Size(string(preset))
		if e != nil {
			return nil, "", e
		}
	}
	shape := string(p.Shape)
	if shape == "" && parent != nil {
		shape = parent.Shape
	}
	if shape == "" {
		shape = "circle"
	}
	return size, shape, nil
}
func baseClasses(prefix, shape string, defaults *config.AvatarConfig, p Props) string {
	contextClass := ""
	if defaults != nil {
		contextClass = defaults.Class
	}
	return strings.TrimSpace(strings.Join([]string{prefix, prefix + "-" + shape, contextClass, p.Class, p.RootClass}, " "))
}
func mergeForwarded(base, forwarded string) string {
	seen := map[string]bool{}
	for _, name := range strings.Fields(base) {
		seen[name] = true
	}
	for _, name := range strings.Fields(forwarded) {
		if !seen[name] {
			base = strings.TrimSpace(base + " " + name)
			seen[name] = true
		}
	}
	return base
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return avatarstyles.Sheet.Styles(prefixes...)
}
