// Package spin displays request-local loading, delayed and progress indicators.
package spin

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"math"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/spinstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Size string

const (
	Small   Size = "small"
	Medium  Size = "medium"
	Large   Size = "large"
	Default Size = "default"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Size                            Size
	Spinning                        option.Value[bool]
	Bind                            state.Binding[bool]
	Delay                           int
	Percent                         option.Value[float64]
	AutoPercent                     bool
	BindPercent                     state.Binding[float64]
	Fullscreen                      bool
	Description, Tip, Body          content.Node
	HasChildren                     option.Value[bool]
	// Indicator selects a registered native root, or a non-element fallback value.
	// RenderIndicator supplies a local native root renderer. Both are mutually exclusive.
	Indicator       content.Node
	RenderIndicator element.Renderer
	EmptyIndicator  bool
	IndicatorAttrs  templ.Attributes
	IndicatorStyle  semantic.Style
	WrapperClass    string
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}
type view struct {
	Hash                                                                    string
	Props                                                                   Props
	ID, Prefix, RootPrefix, Theme, CSSVar, Classes, StateKey, Config, State string
	Active, Nested, HasChildren                                             bool
	Body, Prepared                                                          templ.Component
	Selected                                                                protocol.SemanticState
}

var parts = []string{"root", "section", "indicator", "description", "container", "tip", "mask"}

func clone(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.IndicatorAttrs = maps.Clone(p.IndicatorAttrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	p.IndicatorStyle = maps.Clone(p.IndicatorStyle)
	if p.Styles != nil {
		m := semantic.Styles{}
		for k, v := range p.Styles {
			m[k] = maps.Clone(v)
		}
		p.Styles = m
	}
	return p
}
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(props)
		if math.Abs(float64(p.Delay)) > 9007199254740991 {
			return fmt.Errorf("spin: unsafe delay")
		}
		if p.Spinning.IsNull() || p.Percent.IsNull() || p.HasChildren.IsNull() {
			return fmt.Errorf("spin: null option")
		}
		if p.Bind.IsSet() && p.Spinning.IsSet() {
			return fmt.Errorf("spin: Bind and Spinning are exclusive")
		}
		if p.AutoPercent && (p.Percent.IsSet() || p.BindPercent.IsSet()) || p.BindPercent.IsSet() && p.Percent.IsSet() {
			return fmt.Errorf("spin: percent owners are exclusive")
		}
		if p.EmptyIndicator && (p.RenderIndicator != nil || p.Indicator.IsSet()) {
			return fmt.Errorf("spin: empty indicator is exclusive")
		}
		if p.RenderIndicator != nil && p.Indicator.IsSet() {
			return fmt.Errorf("spin: indicator owners are exclusive")
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		if err := render.Attributes(p.IndicatorAttrs, "class", "style", "percent"); err != nil {
			return err
		}
		var attrErr error
		p.Attrs, attrErr = render.NativeAttributes(p.Attrs)
		if attrErr != nil {
			return attrErr
		}
		p.IndicatorAttrs, attrErr = render.NativeAttributes(p.IndicatorAttrs)
		if attrErr != nil {
			return attrErr
		}
		for _, n := range []content.Node{p.Description, p.Tip, p.Body, p.Indicator} {
			if err := n.Validate(); err != nil {
				return err
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Spin
		if defaults == nil {
			defaults = &config.SpinConfig{}
		}
		if (p.AutoPercent || p.BindPercent.IsSet()) && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("spin: continuous percent needs declarative styles, not a Go semantic callback")
		}
		if p.Size == "" {
			p.Size = Size(settings.ComponentSize)
		}
		if p.Size == "middle" || p.Size == "" {
			p.Size = Medium
		}
		if p.Size != Small && p.Size != Medium && p.Size != Large && p.Size != Default {
			return fmt.Errorf("spin: invalid size")
		}
		spinning := p.Spinning.Or(true)
		var binding, percentBinding *protocol.ValueBinding
		if p.Bind.IsSet() {
			raw, v, e := p.Bind.Source(ctx)
			if e != nil {
				return e
			}
			spinning = v
			binding, err = decodeBinding(raw)
			if err != nil {
				return err
			}
		}
		percent := p.Percent.Or(0)
		if p.BindPercent.IsSet() {
			raw, v, e := p.BindPercent.Source(ctx)
			if e != nil {
				return e
			}
			percent = v
			percentBinding, err = decodeBinding(raw)
			if err != nil {
				return err
			}
			if err = validatePercentBinding(ctx, percentBinding); err != nil {
				return err
			}
		}
		if math.IsNaN(percent) || math.IsInf(percent, 0) || math.Abs(percent) > 9007199254740991 {
			return fmt.Errorf("spin: invalid finite percent")
		}
		prefix, err := config.Prefix(ctx, "spin", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("spin: ID and Ref disagree")
			}
			p.ID = p.Ref.id
			stable = p.ID
		}
		id, err := scope.InstanceID(ctx, p.ID, "spin", p.Key)
		if err != nil {
			return err
		}
		indicator := p.Indicator
		renderer := p.RenderIndicator
		ref := content.Ref{}
		emptyIndicator := p.EmptyIndicator
		if renderer == nil && !emptyIndicator {
			if indicator.IsNullish() {
				indicator, emptyIndicator = defaults.Indicator, defaults.EmptyIndicator
				if indicator.IsNullish() && !emptyIndicator {
					indicator, emptyIndicator = configuration.SpinDefault(ctx)
				}
			}
			if indicator.Kind() == "ref" {
				ref = indicator.Reference()
			} else if indicator.Kind() == "view" || indicator.Kind() == "builtin" {
				return fmt.Errorf("spin: use RenderIndicator or a registered native root")
			}
		}
		if ref != (content.Ref{}) {
			if err := contents.Registry(ctx).ValidateRoot(ref); err != nil {
				return err
			}
		}
		custom := renderer != nil || ref != (content.Ref{}) || emptyIndicator
		for _, slot := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, {ClassNames: p.ClassNames, Styles: p.Styles}, {Styles: semantic.Styles{"root": p.Style, "indicator": p.IndicatorStyle}}} {
			if err := semanticstyles.ValidateSlots(slot, parts...); err != nil {
				return err
			}
		}
		ctx, nodes := render.Children(ctx, children)
		// Prepare known children once; opaque empty templ presence can be declared explicitly.
		var body bytes.Buffer
		if !p.HasChildren.IsSet() || p.HasChildren.Or(false) {
			if err := contents.Render(p.Body, nil).Render(ctx, &body); err != nil {
				return err
			}
			if err := render.Group(nodes...).Render(ctx, &body); err != nil {
				return err
			}
		}
		hasChildren := p.HasChildren.Or(p.Body.IsSet() || children != nil || body.Len() > 0)
		nested := hasChildren || p.Fullscreen

		states := []protocol.SemanticState{}
		for _, active := range []bool{false, true} {
			normalized := clone(p)
			normalized.Spinning = option.Some(active)
			normalized.Percent = p.Percent
			if p.BindPercent.IsSet() {
				normalized.Percent = option.Some(percent)
			}
			if p.AutoPercent {
				normalized.Percent = option.Some(float64(0))
			}
			normalized.Description = description(p)
			normalized.Tip = normalized.Description
			normalized.HasChildren = option.Some(hasChildren)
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
				if err := semanticstyles.ValidateSlots(s, parts...); err != nil {
					return err
				}
			}
			styles := semantic.Styles{}
			for _, part := range parts {
				styles[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part])
			}
			styles["root"] = semanticstyles.MergeStyle(defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"])
			if !nested {
				styles["root"] = semanticstyles.MergeStyle(styles["root"], styles["section"])
			}
			if p.Fullscreen {
				styles["root"] = semanticstyles.MergeStyle(styles["root"], styles["mask"])
			}
			styles["root"] = semanticstyles.MergeStyle(styles["root"], p.Style)
			styles["description"] = semanticstyles.MergeStyle(styles["tip"], styles["description"])
			styles["indicator"] = semanticstyles.MergeStyle(p.IndicatorStyle, styles["indicator"])
			states = append(states, protocol.SemanticState{Key: stateKey(active), ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: semanticstyles.EncodeStyles(styles)})
		}
		if err := semanticstyles.Validate(states, parts...); err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSS(id, states)
		if err != nil {
			return err
		}
		hasPercent := p.Percent.IsSet() || p.AutoPercent || p.BindPercent.IsSet()
		css = percentCSS(css, id, hasPercent, percent)
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		hash, err := spinstyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		active := spinning && p.Delay == 0
		selected := states[0]
		if active {
			selected = states[1]
		}
		listeners, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		warnings := []protocol.DevWarning{}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warn := func(on bool, old, next string) {
			if on {
				warnings = append(warnings, devwarning.Add(ctx, "Spin", "deprecated", "`"+old+"` is deprecated. Please use `"+next+"` instead.", strict)...)
			}
		}
		warn(p.Size == Default, "size=\"default\"", "size=\"medium\"")
		warn(truthy(p.Tip), "tip", "description")
		warn(p.WrapperClass != "", "wrapperClassName", "classNames.root")
		for _, v := range states {
			warn(v.ClassNames["tip"] != "" || len(stylePart(v, "tip")) > 0, "classNames.tip and styles.tip", "classNames.description and styles.description")
			warn(v.ClassNames["mask"] != "" || len(stylePart(v, "mask")) > 0, "classNames.mask and styles.mask", "classNames.root and styles.root")
		}
		busyOverride, liveOverride := false, false
		for name := range p.Attrs {
			if strings.EqualFold(name, "aria-busy") {
				busyOverride = true
			}
			if strings.EqualFold(name, "aria-live") {
				liveOverride = true
			}
		}
		if p.Attrs == nil {
			p.Attrs = templ.Attributes{}
		}
		if !liveOverride {
			p.Attrs["aria-live"] = "polite"
		}
		if !busyOverride {
			p.Attrs["aria-busy"] = fmt.Sprint(active)
		}
		wire := protocol.SpinConfig{EmptyIndicator: emptyIndicator, AriaBusyOverride: busyOverride, Spinning: spinning, Delay: float64(p.Delay), Percent: percent, HasPercent: hasPercent, Auto: p.AutoPercent, Binding: binding, PercentBinding: percentBinding, HasChildren: hasChildren, Fullscreen: p.Fullscreen, CustomIndicator: custom, Semantics: states, Events: listeners, Warnings: warnings}
		encoded, err := protocol.Marshal("SpinConfig", wire)
		if err != nil {
			return err
		}
		// A finite indicator is prepared once, then mounted only while spinning.
		var prepared bytes.Buffer
		attrs := maps.Clone(p.IndicatorAttrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["class"] = templ.Classes(prefix+"-dot", selected.ClassNames["indicator"]).String()
		attrs["data-antgo-spin-custom"] = id
		attrs["data-antgo-semantic-part"] = "indicator"
		attrs["data-antgo-semantic-part-owner"] = id
		if wire.HasPercent {
			attrs["percent"] = percent
		}
		var customNode templ.Component
		if emptyIndicator {
			customNode = templ.NopComponent
		}
		if renderer != nil {
			customNode = renderer(attrs, nil)
			if customNode == nil {
				return fmt.Errorf("spin: nil indicator renderer")
			}
		}
		if ref != (content.Ref{}) {
			customNode, err = contents.Registry(ctx).RenderRoot(ref, attrs)
			if err != nil {
				return err
			}
		}
		if err = indicatorTemplate(id, prefix, selected, customNode, percent, description(p)).Render(ctx, &prepared); err != nil {
			return err
		}
		classes := templ.Classes(prefix, p.Class, p.RootClass, defaults.Class, templ.KV(prefix+"-sm", p.Size == Small), templ.KV(prefix+"-lg", p.Size == Large), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-fullscreen", p.Fullscreen), templ.KV(prefix+"-spinning", active)).String()
		scope.Require("spin")
		return template(view{Hash: hash, Props: p, ID: id, Prefix: prefix, RootPrefix: settings.PrefixCls, Theme: themeID, CSSVar: settings.CSSVar.Key, Classes: classes, StateKey: render.StateKey(stable, p.Key), Config: string(encoded), State: stateKey(active), Active: active, Nested: nested, HasChildren: hasChildren, Body: cached(body.Bytes()), Prepared: cached(prepared.Bytes()), Selected: selected}).Render(ctx, w)
	})
}
func description(p Props) content.Node {
	if p.Description.IsNullish() {
		return p.Tip
	}
	return p.Description
}
func cached(b []byte) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := w.Write(b); return err })
}
func stateKey(active bool) string {
	if active {
		return "spinning"
	}
	return "idle"
}
func decodeBinding(raw []byte) (*protocol.ValueBinding, error) {
	var v protocol.ValueBinding
	err := json.Unmarshal(raw, &v)
	return &v, err
}
func stylePart(s protocol.SemanticState, part string) map[string]string {
	for _, v := range s.Styles {
		if v.Part == part {
			return v.Properties
		}
	}
	return nil
}

func truthy(n content.Node) bool {
	switch n.Kind() {
	case "", "null":
		return false
	case "bool":
		return n.BoolValue()
	case "text":
		return n.TextValue() != ""
	case "number":
		return n.NumberValue() != 0
	default:
		return true
	}
}

func validatePercentBinding(ctx context.Context, b *protocol.ValueBinding) error {
	return control.ValidateNumberBinding(ctx, b, "spin")
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return spinstyles.Sheet.Styles(prefixes...)
}
