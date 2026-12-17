// Package borderbeam decorates a single existing HTML root with animated beams.
package borderbeam

import (
	"context"
	"crypto/sha256"
	"fmt"
	"html"
	"io"
	"maps"
	"reflect"
	"slices"
	"strconv"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/borderbeamstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

// Item overrides one beam. Omitted values inherit the corresponding Props field.
type Item struct {
	Color                   any
	LineWidth, Outset, Size any
}

type Props struct {
	ID, Class, PrefixCls string
	Key                  key.Value
	Style                semantic.Style
	// Color accepts a string or Gradient. An empty gradient uses theme colors.
	Color           any
	Count, Duration option.Value[float64]
	// Items, when non-nil, determines the number of beams. An empty slice renders none.
	Items []Item
	// Numeric sizes acquire px; strings retain their CSS value, including empty.
	LineWidth, Outset, Size any
}

func cloneColor(raw any) any {
	switch color := raw.(type) {
	case Gradient:
		return slices.Clone(color)
	case []ColorStop:
		return slices.Clone(color)
	}
	return raw
}

func clone(p Props) Props {
	p.Style = maps.Clone(p.Style)
	p.Color = cloneColor(p.Color)
	p.Items = slices.Clone(p.Items)
	for i := range p.Items {
		p.Items[i].Color = cloneColor(p.Items[i].Color)
	}
	return p
}

// New renders Go and templ children once. One HTML root receives the decoration;
// text, SVG, and multiple roots keep their content without a beam. The host must
// provide its own positioning context; its position is never changed here.
func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := clone(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, out io.Writer) error {
		p := clone(frozen)
		ctx, body := render.Children(ctx, nodes)
		body = slices.DeleteFunc(body, func(child templ.Component) bool {
			if child == nil {
				return true
			}
			value := reflect.ValueOf(child)
			return value.Kind() == reflect.Func && value.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer()
		})
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.BorderBeam
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		if defaults.Resolve.IsSet() || len(defaults.ClassNames) != 0 || len(defaults.Styles) != 0 {
			return fmt.Errorf("borderbeam: Provider supports Class and Style only")
		}
		count := len(p.Items)
		var warnings []protocol.DevWarning
		if p.Items == nil {
			count, err = beamCount(p.Count.Or(1))
			if err != nil {
				return err
			}
		} else if _, set := p.Count.Get(); set {
			warnings = devwarning.Add(ctx, "BorderBeam", "usage", "`count` is ignored when `items` is provided.", false)
		}
		base := Item{Color: p.Color, LineWidth: p.LineWidth, Size: p.Size, Outset: p.Outset}
		name := "--" + settings.PrefixCls + "-border-beam-"
		baseStyle := semantic.Style{}
		inset, err := applyItem(baseStyle, name, base)
		if err != nil {
			return err
		}
		if inset == nil {
			baseStyle[name+"inset-offset"] = "-0px -0px -0px -0px"
		}
		duration, validDuration := p.Duration.Get()
		validDuration = validDuration && duration > 0
		mergedDuration := 6.0
		if validDuration {
			mergedDuration = duration
		}
		prefix, err := config.Prefix(ctx, "border-beam", p.PrefixCls)
		if err != nil {
			return err
		}
		if validDuration {
			baseStyle[name+"duration"] = themeengine.NumberString(duration) + "s"
		}
		var fixedInsets []int
		states := make([]protocol.SemanticState, count)
		for i := range states {
			variables := maps.Clone(baseStyle)
			if p.Items != nil {
				item := p.Items[i]
				if item.Color == "" {
					item.Color = nil
				}
				fixed, err := applyItem(variables, name, item)
				if err != nil {
					return fmt.Errorf("borderbeam: Items[%d]: %w", i, err)
				}
				if fixed != nil {
					fixedInsets = append(fixedInsets, i)
				}
			}
			if i > 0 {
				phase := float64(i) / float64(count)
				variables[name+"delay"] = themeengine.NumberString(-mergedDuration*phase) + "s"
			}
			states[i] = protocol.SemanticState{Key: "beam-" + strconv.Itoa(i), ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", defaults.Style, p.Style, variables)}}
		}
		if err = semanticstyles.Validate(states, "root"); err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, p.ID, "borderbeam", p.Key)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(borderbeamstyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls), borderbeamstyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls)); err != nil {
				return err
			}
		}
		css, err := semanticstyles.OwnedCSSPriority(id, states, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		classes := []string{}
		for _, class := range []string{defaults.Class, p.Class} {
			if class != "" {
				classes = append(classes, class)
			}
		}
		wire := protocol.BorderBeamConfig{Prefix: prefix, RootPrefix: settings.PrefixCls, HashClass: hash, ZeroRuntime: zero, CallerClass: strings.Join(classes, " "), SingleChild: len(body) == 1, Semantics: states, Inset: inset, FixedInsets: fixedInsets, Warnings: warnings}
		encoded, err := protocol.Marshal("BorderBeamConfig", wire)
		if err != nil {
			return err
		}
		boundary := fmt.Sprintf("%x", sha256.Sum256([]byte(id)))
		scope.Require("borderbeam")
		if _, err = fmt.Fprintf(out, "<!--antgo-borderbeam:%s:start-->", boundary); err != nil {
			return err
		}
		if err = render.Group(body...).Render(ctx, out); err != nil {
			return err
		}
		_, err = fmt.Fprintf(out, "<!--antgo-borderbeam:%s:end--><template id=\"%s\" data-antgo-component=\"borderbeam\" data-antgo-prefix=\"%s\" data-antgo-theme=\"%s\" data-antgo-state-key=\"%s\" data-antgo-borderbeam-boundary=\"%s\" data-antgo-props=\"%s\"></template>", boundary, html.EscapeString(id), html.EscapeString(prefix), html.EscapeString(theme), html.EscapeString(render.StateKey(p.ID, p.Key)), boundary, html.EscapeString(string(encoded)))
		return err
	})
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("borderbeam-static")
		return nil
	})
}
