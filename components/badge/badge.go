// Package badge provides counts, status dots and corner ribbons.
package badge

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/badgestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode/utf16"
)

type Size string

const (
	Small   Size = "small"
	Medium  Size = "medium"
	Default Size = "default"
)

type Status string

const (
	Success       Status = "success"
	Processing    Status = "processing"
	Error         Status = "error"
	Warning       Status = "warning"
	DefaultStatus Status = "default"
)

type Placement string

const (
	Start Placement = "start"
	End   Placement = "end"
)

type Offset struct{ X, Y any }
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Props struct {
	ID, Class, RootClass, PrefixCls, ScrollNumberPrefixCls string
	Key                                                    key.Value
	Ref                                                    Ref
	Attrs                                                  templ.Attributes
	Events                                                 event.DOMEvents
	Count, Text, Body, Title                               content.Node
	Size                                                   Size
	OverflowCount                                          option.Value[float64]
	Dot, ShowZero, HasChildren                             option.Value[bool]
	Status                                                 option.Value[Status]
	Color                                                  option.Value[string]
	Offset                                                 *Offset
	RenderCount                                            element.Renderer
	CountAttrs                                             templ.Attributes
	CountClass                                             string
	CountStyle                                             semantic.Style
	BindCount, BindText                                    Binding
	BindDot, BindShowZero                                  state.Binding[bool]
	ClassNames                                             semantic.ClassNames
	Styles                                                 semantic.Styles
	Style                                                  semantic.Style
	ResolveSemantic                                        semantic.Resolver
}
type RibbonProps struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Text, Body                      content.Node
	Color                           option.Value[string]
	Placement                       Placement
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Style                           semantic.Style
	ResolveSemantic                 semantic.Resolver
}

var presets = []string{"blue", "purple", "cyan", "green", "magenta", "pink", "red", "orange", "yellow", "volcano", "geekblue", "lime", "gold"}
var parts = []string{"root", "indicator", "content", "custom", "text", "corner"}

func clone(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.CountAttrs = maps.Clone(p.CountAttrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	if p.Styles != nil {
		p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	}
	p.Style = maps.Clone(p.Style)
	p.CountStyle = maps.Clone(p.CountStyle)
	if p.Offset != nil {
		v := *p.Offset
		p.Offset = &v
	}
	return p
}
func classes(v ...any) string { return templ.Classes(v...).String() }
func part(id, name, class string) templ.Attributes {
	return templ.Attributes{"class": class, "data-antgo-semantic-part": name, "data-antgo-semantic-part-owner": id, "data-antgo-reset": "false"}
}
func cached(b []byte) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, e := w.Write(b); return e })
}
func keyState(status, dot, zero bool) string { return fmt.Sprintf("%t-%t-%t", status, dot, zero) }
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(props)
		for _, n := range []content.Node{p.Count, p.Text, p.Body, p.Title} {
			if e := n.Validate(); e != nil {
				return e
			}
		}
		if p.Dot.IsNull() || p.ShowZero.IsNull() || p.HasChildren.IsNull() || p.OverflowCount.IsNull() {
			return fmt.Errorf("badge: null option")
		}
		if p.RenderCount != nil && p.Count.IsSet() {
			return fmt.Errorf("badge: count owners are exclusive")
		}
		if p.BindCount.source != nil && (p.Count.IsSet() || p.RenderCount != nil) || p.BindText.source != nil && p.Text.IsSet() || p.BindDot.IsSet() && p.Dot.IsSet() || p.BindShowZero.IsSet() && p.ShowZero.IsSet() {
			return fmt.Errorf("badge: binding and static prop are exclusive")
		}
		if p.Size == "" {
			p.Size = Medium
		}
		if p.Size != Small && p.Size != Medium && p.Size != Default {
			return fmt.Errorf("badge: invalid size")
		}
		if p.Title.IsSet() && p.Title.Kind() != "text" && p.Title.Kind() != "null" && !(p.Title.Kind() == "bool" && !p.Title.BoolValue()) {
			return fmt.Errorf("badge: title must be text, null or false")
		}
		if e := render.Attributes(p.Attrs, "id", "class", "style"); e != nil {
			return e
		}
		if e := render.Attributes(p.CountAttrs, "class", "style"); e != nil {
			return e
		}
		var err error
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		p.CountAttrs, err = render.NativeAttributes(p.CountAttrs)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Badge
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		if (p.BindCount.source != nil || p.BindText.source != nil) && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("badge: scalar bindings need declarative semantic styles")
		}
		prefix, err := config.Prefix(ctx, "badge", p.PrefixCls)
		if err != nil {
			return err
		}
		scroll, err := config.Prefix(ctx, "scroll-number", p.ScrollNumberPrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.id != "" {
			if stable != "" && stable != p.Ref.id {
				return fmt.Errorf("badge: ID and Ref disagree")
			}
			stable = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, stable, "badge", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		c := protocol.BadgeConfig{Kind: "badge", CustomStyle: semanticstyles.MergeStyle(p.CountStyle), Count: nodeValue(p.Count), Text: nodeValue(p.Text), Title: nodeValue(p.Title), Size: string(p.Size), OverflowCount: p.OverflowCount.Or(99), Dot: p.Dot.Or(false), ShowZero: p.ShowZero.Or(false), Placement: "end", ScrollPrefix: scroll, AntPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls}
		if math.IsNaN(c.OverflowCount) || math.IsInf(c.OverflowCount, 0) || math.Abs(c.OverflowCount) > 9007199254740991 {
			return fmt.Errorf("badge: unsafe overflow count")
		}
		if p.Status.IsSet() && !p.Status.IsNull() {
			s := string(p.Status.Or(""))
			if s != "" && !slices.Contains([]string{"success", "processing", "default", "error", "warning"}, s) {
				return fmt.Errorf("badge: invalid status")
			}
			c.Status = &s
		}
		if p.Color.IsSet() && !p.Color.IsNull() {
			v := p.Color.Or("")
			c.Color = &v
		}
		if p.BindCount.source != nil {
			c.Binding, c.Count, err = p.BindCount.source(ctx)
			if err != nil {
				return err
			}
		}
		if p.BindText.source != nil {
			c.TextBinding, c.Text, err = p.BindText.source(ctx)
			if err != nil {
				return err
			}
		}
		for _, b := range []struct {
			binding state.Binding[bool]
			wire    **protocol.ValueBinding
			value   *bool
		}{{p.BindDot, &c.DotBinding, &c.Dot}, {p.BindShowZero, &c.ZeroBinding, &c.ShowZero}} {
			if b.binding.IsSet() {
				raw, v, e := b.binding.Source(ctx)
				if e != nil {
					return e
				}
				var desc protocol.ValueBinding
				if e = json.Unmarshal(raw, &desc); e != nil {
					return e
				}
				*b.wire = &desc
				*b.value = v
			}
		}
		ctx, nodes := render.Children(ctx, children)
		var body bytes.Buffer
		if err = contents.Render(p.Body, nil).Render(ctx, &body); err != nil {
			return err
		}
		if err = render.Group(nodes...).Render(ctx, &body); err != nil {
			return err
		}
		c.HasChildren = p.HasChildren.Or(truthy(nodeValue(p.Body)) || children != nil || body.Len() > 0 && !p.Body.IsSet())
		offset, err := offsetStyle(p.Offset)
		if err != nil {
			return err
		}
		color := semantic.Style{}
		if c.Color != nil && *c.Color != "" && !slices.Contains(presets, *c.Color) {
			color["background"] = *c.Color
		}
		c.CustomRoot = p.RenderCount != nil
		if p.Count.Kind() == "ref" {
			registry := contents.Registry(ctx)
			if err = registry.Validate(p.Count.Reference()); err != nil {
				return err
			}
			c.CustomRoot = slices.Contains(registry.Roots(), p.Count.Reference().Name)
		}
		if c.CustomRoot {
			c.Count = protocol.BadgeValue{Kind: "content"}
		}
		for _, d := range []bool{false, true} {
			for _, z := range []bool{false, true} {
				normalized := clone(p)
				normalized.OverflowCount = option.Some(c.OverflowCount)
				normalized.Dot = option.Some(d)
				normalized.ShowZero = option.Some(z)
				provider, local := semantic.Slots{}, semantic.Slots{}
				if defaults.Resolve.IsSet() {
					provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(normalized)})
					if err != nil {
						return err
					}
				}
				if p.ResolveSemantic != nil {
					local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(normalized)}))
				}
				for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
					if err = semanticstyles.ValidateSlots(s, "root", "indicator"); err != nil {
						return err
					}
				}
				for _, status := range []bool{false, true} {
					styles := semantic.Styles{}
					for _, name := range []string{"root", "indicator"} {
						styles[name] = semanticstyles.MergeStyle(defaults.Styles[name], provider.Styles[name], p.Styles[name], local.Styles[name])
					}
					slot := "indicator"
					if status {
						slot = "root"
					}
					styles[slot] = semanticstyles.MergeStyle(defaults.Styles[slot], provider.Styles[slot], defaults.Style, p.Styles[slot], local.Styles[slot], p.Style)
					styles[slot] = semanticstyles.MergeStyle(offset, styles[slot])
					indicatorColor := maps.Clone(color)
					if status && color["background"] != "" {
						indicatorColor["color"] = color["background"]
					}
					styles["indicator"] = semanticstyles.MergeStyle(styles["indicator"], indicatorColor)
					if bc := styles["indicator"]["border-color"]; bc != "" && !status {
						styles["indicator"]["box-shadow"] = "0 0 0 1px " + bc + " inset"
					}
					styles["custom"] = semanticstyles.MergeStyle(offset, defaults.Style, p.Style, p.CountStyle)
					if status {
						styles["text"] = semantic.Style{"color": styles["root"]["color"]}
					}
					c.Semantics = append(c.Semantics, protocol.SemanticState{Key: keyState(status, d, z), ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: badgeStyles(styles, color["background"] != "")})
				}
			}
		}
		c.Events, err = control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		c.Warnings = []protocol.DevWarning{}
		if p.Size == Default {
			c.Warnings = devwarning.Add(ctx, "Badge", "deprecated", "`size=\"default\"` is deprecated. Please use `size=\"medium\"` instead.", settings.Warning == nil || settings.Warning.Strict.Or(true))
		}
		hash, err := register(ctx, id, prefix, c)
		if err != nil {
			return err
		}
		d := resolve(c)
		s := selectState(c, d.status, c.Dot, c.ShowZero)
		var prepared bytes.Buffer
		var custom templ.Component = templ.NopComponent
		if c.Count.Kind == "content" {
			if c.CustomRoot {
				attrs := maps.Clone(p.CountAttrs)
				if attrs == nil {
					attrs = templ.Attributes{}
				}
				attrs["class"] = classes(scroll+"-custom-component", p.CountClass)
				attrs["data-antgo-badge-custom"] = id
				attrs["data-antgo-semantic-part"] = "custom"
				attrs["data-antgo-semantic-part-owner"] = id
				attrs["data-antgo-reset"] = "false"
				if p.RenderCount != nil {
					custom = p.RenderCount(attrs, nil)
					if custom == nil {
						return fmt.Errorf("badge: nil count renderer")
					}
				} else {
					custom, err = contents.Registry(ctx).RenderRoot(p.Count.Reference(), attrs)
					if err != nil {
						return err
					}
				}
			} else {
				custom = contents.Render(p.Count, nil)
			}
			if err = custom.Render(ctx, &prepared); err != nil {
				return err
			}
		}
		if c.Count.Kind == "content" && !c.CustomRoot && prepared.Len() > 0 {
			return fmt.Errorf("badge: nonempty Count content needs RenderCount or a registered native root")
		}
		var text bytes.Buffer
		if err = contents.Render(p.Text, nil).Render(ctx, &text); err != nil {
			return err
		}
		if p.BindText.source != nil {
			text.Reset()
			if err = contents.Render(valueNode(c.Text), nil).Render(ctx, &text); err != nil {
				return err
			}
		}
		encoded, err := protocol.Marshal("BadgeConfig", c)
		if err != nil {
			return err
		}
		base := classes(prefix, p.Class, p.RootClass, defaults.Class, templ.KV(prefix+"-rtl", settings.Direction == config.RTL))
		v := view{Hash: hash, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Base: base, StateKey: render.StateKey(stable, p.Key), Config: string(encoded), Attrs: p.Attrs, State: s.Key, Classes: rootClasses(c, d, prefix, base, s), Body: cached(body.Bytes()), Source: cached(prepared.Bytes()), Text: cached(text.Bytes()), Indicator: indicator(c, d, id, prefix, s, cached(prepared.Bytes())), TextVisible: d.text, Status: d.status, Selected: s, Kind: "badge"}
		scope.Require("badge")
		return template(v).Render(ctx, w)
	})
}
func selectState(c protocol.BadgeConfig, status, dot, zero bool) protocol.SemanticState {
	key := keyState(status, dot, zero)
	for _, s := range c.Semantics {
		if s.Key == key {
			return s
		}
	}
	panic("badge: missing state")
}
func rootClasses(c protocol.BadgeConfig, d display, prefix, base string, s protocol.SemanticState) string {
	has := (c.Status != nil || c.Color != nil) && (c.Count.Kind == "null" || c.Count.Kind == "undefined" || d.zero && !c.ShowZero)
	return classes(base, s.ClassNames["root"], templ.KV(prefix+"-status", has), templ.KV(prefix+"-not-a-wrapper", !c.HasChildren))
}
func indicator(c protocol.BadgeConfig, d display, id, prefix string, s protocol.SemanticState, custom templ.Component) templ.Component {
	if d.status {
		class := classes(prefix+"-status-dot", templ.KV(prefix+"-status-"+ptr(c.Status), c.Status != nil && *c.Status != ""), templ.KV(prefix+"-color-"+ptr(c.Color), c.Color != nil && slices.Contains(presets, *c.Color)), s.ClassNames["indicator"])
		return element.HTML("span")(part(id, "indicator", class), nil)
	}
	if d.hidden {
		return templ.NopComponent
	}
	if d.original.Kind == "content" {
		return custom
	}
	class := classes(c.ScrollPrefix, templ.KV(prefix+"-status-"+ptr(c.Status), c.Status != nil && *c.Status != ""), templ.KV(prefix+"-dot", d.dot), templ.KV(prefix+"-count", !d.dot), templ.KV(prefix+"-count-sm", c.Size == "small"), templ.KV(prefix+"-multiple-words", !d.dot && truthy(d.count) && len(utf16.Encode([]rune(valueText(d.count)))) > 1), templ.KV(prefix+"-color-"+ptr(c.Color), c.Color != nil && slices.Contains(presets, *c.Color)), s.ClassNames["indicator"])
	attrs := part(id, "indicator", class)
	attrs["data-show"] = "true"
	if title, ok := title(c.Title, d.original); ok {
		attrs["title"] = title
	}
	return element.HTML("sup")(attrs, numberContent(c, d.count, id))
}
func title(explicit, original protocol.BadgeValue) (string, bool) {
	if explicit.Kind == "null" || explicit.Kind == "bool" {
		return "", false
	}
	if explicit.Kind == "text" {
		return *explicit.Text, true
	}
	if original.Kind == "text" || original.Kind == "number" {
		return valueText(original), true
	}
	return "", false
}
func numberContent(c protocol.BadgeConfig, v protocol.BadgeValue, id string) templ.Component {
	n := jsNumber(v)
	if truthy(v) && !math.IsNaN(n) && !math.IsInf(n, 0) && math.Mod(n, 1) == 0 {
		digits := []templ.Component{}
		for _, r := range valueText(v) {
			t := string(r)
			digits = append(digits, element.HTML("span")(templ.Attributes{"class": c.ScrollPrefix + "-only", "data-antgo-badge-digit": id, "data-antgo-reset": "false", "data-antgo-badge-static": "true", "data-antgo-badge-shift": "0"}, element.HTML("span")(templ.Attributes{"class": c.ScrollPrefix + "-only-unit current", "data-antgo-reset": "false"}, contents.Render(content.Text(t), nil))))
		}
		return element.HTML("bdi")(nil, render.Group(digits...))
	}
	return contents.Render(valueNode(v), nil)
}
func ptr(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

var floatPrefix = regexp.MustCompile(`^[\t\n\r ]*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?`)

func offsetStyle(o *Offset) (semantic.Style, error) {
	out := semantic.Style{}
	if o == nil {
		return out, nil
	}
	var x string
	switch v := o.X.(type) {
	case string:
		x = v
	case int:
		x = strconv.Itoa(v)
	case float64:
		if math.IsNaN(v) || math.IsInf(v, 0) || math.Abs(v) > 9007199254740991 {
			return nil, fmt.Errorf("badge: unsafe offset X")
		}
		x = themeengine.NumberString(v)
	default:
		return nil, fmt.Errorf("badge: offset X needs a number or string")
	}
	match := floatPrefix.FindString(trimJS(x))
	if match != "" {
		v, e := strconv.ParseFloat(strings.TrimSpace(match), 64)
		if e == nil && !math.IsInf(v, 0) {
			out["inset-inline-end"] = themeengine.NumberString(-v) + "px"
		}
	}
	switch v := o.Y.(type) {
	case string:
		out["margin-top"] = v
	case int:
		out["margin-top"] = strconv.Itoa(v) + "px"
	case float64:
		if math.IsNaN(v) || math.IsInf(v, 0) || math.Abs(v) > 9007199254740991 {
			return nil, fmt.Errorf("badge: invalid offset")
		}
		out["margin-top"] = themeengine.NumberString(v) + "px"
	default:
		return nil, fmt.Errorf("badge: offset Y needs a number or string")
	}
	return out, nil
}
func register(ctx context.Context, id, prefix string, c protocol.BadgeConfig) (string, error) {
	if err := semanticstyles.Validate(c.Semantics, parts...); err != nil {
		return "", err
	}
	css, err := semanticstyles.OwnedCSS(id, c.Semantics)
	if err != nil {
		return "", err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return "", err
	}
	if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
		return "", err
	}
	sheet := badgestyles.Sheet
	if c.Kind == "ribbon" {
		sheet = badgestyles.RibbonSheet
	}
	return sheet.Prepare(ctx, prefix)
}

func badgeStyles(styles semantic.Styles, lastBackground bool) []protocol.SemanticStyle {
	out := semanticstyles.EncodeStyles(styles)
	if lastBackground {
		for i := range out {
			if out[i].Part == "indicator" {
				names := make([]string, 0, len(out[i].Properties))
				for name := range out[i].Properties {
					if name != "background" {
						names = append(names, name)
					}
				}
				slices.Sort(names)
				names = append(names, "background")
				out[i].Order = names
			}
		}
	}
	return out
}

// Styles supplies Badge and Ribbon. A custom Ribbon prefix uses RibbonStyles.
func Styles(prefixes ...string) templ.Component {
	if len(prefixes) == 0 {
		return templ.Join(badgestyles.Sheet.Styles(), badgestyles.RibbonSheet.Styles())
	}
	return badgestyles.Sheet.Styles(prefixes...)
}

// RibbonStyles supplies Ribbon rules for custom prefixes in ZeroRuntime.
func RibbonStyles(prefixes ...string) templ.Component {
	return badgestyles.RibbonSheet.Styles(prefixes...)
}
