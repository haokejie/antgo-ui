// Package affix pins content to the viewport while preserving its layout space.
package affix

import (
	"context"
	"fmt"
	"io"
	"maps"
	"math"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/affixstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

// Ref describes the imperative updatePosition handle. It does not return a DOM
// node to Go; ID addresses the owned placeholder for command validation.
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }
func (r Ref) UpdatePosition() event.Command {
	return event.NewCommand[any]("affix.position", r.id, nil)
}

type Change struct {
	Affixed bool `json:"affixed"`
}
type Props struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Style                           semantic.Style
	OffsetTop, OffsetBottom         option.Value[float64]
	BindOffsetTop, BindOffsetBottom state.Binding[float64]
	Target                          container.Ref
	OnChange                        event.Binding[Change]
	Events                          event.DOMEvents
}
type view struct {
	Props                               Props
	ID, Theme, Prefix, StateKey, Config string
	Content                             templ.Component
	Track                               bool
}

// New creates an immutable declaration and consumes Go/templ children once.
// Target resolves an element ID at measurement time; an absent ID returns null.
func New(props Props, children ...templ.Component) templ.Component {
	props.Attrs = maps.Clone(props.Attrs)
	props.Style = maps.Clone(props.Style)
	props.Events = slices.Clone(props.Events)
	children = slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := props
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		for _, offset := range []option.Value[float64]{p.OffsetTop, p.OffsetBottom} {
			if offset.IsNull() {
				return fmt.Errorf("affix: offset cannot be null")
			}
			if n, ok := offset.Get(); ok && (math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991) {
				return fmt.Errorf("affix: offset must be finite and safe")
			}
		}
		target, err := configuration.EncodeContainer(p.Target)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "affix", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("affix: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "affix", p.Key)
		if err != nil {
			return err
		}
		if err = scope.ClaimID(id + "-fixed"); err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		var providerStyle semantic.Style
		if settings.Affix != nil {
			p.Class = strings.Trim(p.Class+" "+settings.Affix.Class, " \t\r\n\f")
			providerStyle = settings.Affix.Style
		}
		styles := []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", providerStyle, p.Style)}}}
		if err = semanticstyles.Validate(styles, "root"); err != nil {
			return err
		}
		css, err := semanticstyles.CSS(id, styles)
		if err != nil {
			return err
		}
		if css != "" {
			if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
				return err
			}
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(affixstyles.ID(prefix, hash, settings.CSSVar.Prefix), affixstyles.CSS(prefix, hash, settings.CSSVar.Prefix)); err != nil {
				return err
			}
		}
		descriptor := protocol.AffixConfig{Target: target, HashClass: hash, RootClass: p.RootClass, ZeroRuntime: zero, Semantics: styles}
		offset := func(value option.Value[float64], bind state.Binding[float64]) (*float64, *protocol.ValueBinding, error) {
			if !value.IsSet() && !bind.IsSet() {
				return nil, nil, nil
			}
			n, _, b, err := control.Resolve(control.WithoutField(ctx), value, option.Value[float64]{}, bind, 0)
			if err != nil {
				return nil, nil, err
			}
			if b != nil {
				if err = control.ValidateNumberBinding(ctx, b, "affix"); err != nil {
					return nil, nil, err
				}
			}
			if math.Abs(n) > 9007199254740991 {
				return nil, nil, fmt.Errorf("affix: offset must be finite and safe")
			}
			return &n, b, nil
		}
		descriptor.OffsetTop, descriptor.OffsetTopBinding, err = offset(p.OffsetTop, p.BindOffsetTop)
		if err != nil {
			return err
		}
		descriptor.OffsetBottom, descriptor.OffsetBottomBinding, err = offset(p.OffsetBottom, p.BindOffsetBottom)
		if err != nil {
			return err
		}
		descriptor.OnChange, err = control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		descriptor.Events, err = control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		encoded, err := protocol.Marshal("AffixConfig", descriptor)
		if err != nil {
			return err
		}
		scope.Require("affix")
		ctx, merged := render.Children(ctx, children)
		// A stable wrapper lets the browser follow the scroll edge without
		// reparenting live controls. Keep the original DOM for caller-owned layout.
		scrollTarget := p.Target
		if !scrollTarget.IsSet() {
			scrollTarget = settings.TargetContainer
		}
		track := scrollTarget != container.None() && p.Class == "" && p.RootClass == "" &&
			len(providerStyle) == 0 && len(p.Style) == 0 && !(descriptor.OffsetTop != nil && descriptor.OffsetBottom != nil)
		return template(view{Props: p, ID: id, Theme: themeID, Prefix: prefix, StateKey: render.StateKey(p.ID, p.Key), Config: string(encoded), Content: render.Group(merged...), Track: track}).Render(ctx, w)
	})
}

// Styles explicitly loads the default-prefix structural CSS for zero-runtime.
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("affix-static")
		return nil
	})
}
