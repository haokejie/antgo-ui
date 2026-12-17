package splitter

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/splitterstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/splittereval"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

func someBool(value bool) option.Value[bool] { return option.Some(value) }
func orientation(p Props) Orientation {
	if p.Orientation != "" {
		return p.Orientation
	}
	if vertical, ok := p.Vertical.Get(); ok {
		if vertical {
			return Vertical
		}
		return Horizontal
	}
	if p.Layout != "" {
		return p.Layout
	}
	return Horizontal
}
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("splitter-static")
		return nil
	})
}

type bar struct {
	Resizable        bool   `json:"resizable"`
	StartCollapsible bool   `json:"startCollapsible"`
	EndCollapsible   bool   `json:"endCollapsible"`
	ShowStart        string `json:"showStart"`
	ShowEnd          string `json:"showEnd"`
	Now, Min, Max    float64
}
type plan struct {
	Sizes []protocol.ComputedValue `json:"sizes"`
	Bars  []bar                    `json:"bars"`
}
type panelView struct {
	Index     int
	Class     string
	Body      templ.Component
	Source    bool
	Collapsed bool
}
type barView struct {
	Index                                              int
	Info                                               bar
	Dragger, Start, End                                templ.Component
	CustomDragger, CustomStart, CustomEnd, HasCollapse bool
}
type view struct {
	ID, Prefix, RootPrefix, Theme, CSSVar, Hash, Class, Caller, Config, StateKey string
	Consumer                                                                     bool
	Props                                                                        Props
	Attrs                                                                        templ.Attributes
	State                                                                        protocol.SemanticState
	Panels                                                                       []panelView
	Bars                                                                         []barView
}

func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := clone(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		if p.Items == nil {
			items, err := collect(ctx, nodes, slot)
			if err != nil {
				return err
			}
			p.Items = items
		}
		for _, o := range []Orientation{p.Orientation, p.Layout} {
			if o != "" && o != Horizontal && o != Vertical {
				return fmt.Errorf("splitter: invalid orientation %q", o)
			}
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if err = render.Attributes(attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		consumer, err := configuration.TokenConsumer(ctx, "Splitter")
		if err != nil {
			return err
		}
		defaults := settings.Splitter
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		state, err := semanticState(ctx, p, defaults)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "splitter", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("splitter: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, stable, "splitter", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		wirePanels := make([]protocol.SplitterPanel, len(p.Items))
		for index, item := range p.Items {
			if err = item.Content.Validate(); err != nil {
				return err
			}
			start, end, show, e := collapsePanel(item.Collapsible)
			if e != nil {
				return e
			}
			encoded := make([]protocol.ComputedValue, 4)
			for at, raw := range []any{item.Size, item.DefaultSize, item.Min, item.Max} {
				encoded[at], err = size(raw)
				if err != nil {
					return err
				}
			}
			wirePanels[index] = protocol.SplitterPanel{Size: encoded[0], DefaultSize: encoded[1], Min: encoded[2], Max: encoded[3], Resizable: item.Resizable.Or(true), CollapseStart: start, CollapseEnd: end, ShowCollapseIcon: show, DestroyOnHidden: item.DestroyOnHidden.Or(p.DestroyOnHidden)}
			if item.BindResizable.IsSet() {
				enabled, _, binding, err := control.Resolve(control.WithoutField(ctx), item.Resizable, option.Value[bool]{}, item.BindResizable, true)
				if err != nil {
					return err
				}
				if err = control.ValidateBooleanBinding(ctx, binding, "splitter"); err != nil {
					return err
				}
				wirePanels[index].Resizable = enabled
				wirePanels[index].ResizableBinding = binding
			}
		}
		binding, valueCodec, err := bind(ctx, p, wirePanels)
		if err != nil {
			return err
		}
		reverse := orientation(p) != Vertical && settings.Direction == config.RTL
		input, err := json.Marshal(struct {
			Panels  []protocol.SplitterPanel `json:"panels"`
			Reverse bool                     `json:"reverse"`
		}{wirePanels, reverse})
		if err != nil {
			return err
		}
		output, err := splittereval.Plan(ctx, input)
		if err != nil {
			return err
		}
		var initial plan
		if err = json.Unmarshal(output, &initial); err != nil {
			return err
		}
		if len(initial.Sizes) != len(p.Items) || len(initial.Bars) != max(0, len(p.Items)-1) {
			return fmt.Errorf("splitter: invalid initial size plan")
		}
		for index, wireSize := range initial.Sizes {
			part := fmt.Sprintf("panel-%d", index)
			basis, grow, err := basis(wireSize)
			if err != nil {
				return err
			}
			for at, style := range state.Styles {
				if style.Part == part {
					state.Styles[at] = semanticstyles.MergeOrderedStyles(part, style, semanticstyles.OrderedStyle(part, semantic.Style{"flex-basis": basis, "flex-grow": grow}))
				}
			}
		}
		if p.Lazy {
			for index := range initial.Bars {
				part := fmt.Sprintf("preview-%d", index)
				state.Styles = append(state.Styles, semanticstyles.OrderedStyle(part, semantic.Style{"--" + settings.PrefixCls + "-splitter-bar-preview-offset": "0px"}))
			}
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(splitterstyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls), splitterstyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls)); err != nil {
				return err
			}
		}
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{state}, 8)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		start, err := control.Event(ctx, p.OnResizeStart)
		if err != nil {
			return err
		}
		resize, err := control.Event(ctx, p.OnResize)
		if err != nil {
			return err
		}
		end, err := control.Event(ctx, p.OnResizeEnd)
		if err != nil {
			return err
		}
		collapse, err := control.Event(ctx, p.OnCollapse)
		if err != nil {
			return err
		}
		double, err := control.Event(ctx, p.OnDraggerDoubleClick)
		if err != nil {
			return err
		}
		iconsConfig := p.CollapsibleIcon
		if p.Collapsible != nil && p.Collapsible.Icon != nil {
			iconsConfig = p.Collapsible.Icon
		}
		customStart, customEnd := iconsConfig != nil && iconsConfig.Start.IsSet(), iconsConfig != nil && iconsConfig.End.IsSet()
		wire := protocol.SplitterConfig{Panels: wirePanels, Orientation: string(orientation(p)), Rtl: settings.Direction == config.RTL, Lazy: p.Lazy, CollapseMotion: p.Collapsible != nil && p.Collapsible.Motion, DestroyOnHidden: p.DestroyOnHidden, RootPrefix: settings.PrefixCls, HashClass: hash, ZeroRuntime: zero, Semantics: []protocol.SemanticState{state}, Events: events, Binding: binding, ValueCodec: valueCodec, OnResizeStart: start, OnResize: resize, OnResizeEnd: end, OnCollapse: collapse, OnDraggerDoubleClick: double, CustomDraggerIcon: p.DraggerIcon.IsSet(), CustomStartIcon: customStart, CustomEndIcon: customEnd, Warnings: []protocol.DevWarning{}}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		for _, entry := range []struct {
			on        bool
			old, next string
		}{{p.Layout != "", "layout", "orientation"}, {p.CollapsibleIcon != nil, "collapsibleIcon", "collapsible.icon"}} {
			if entry.on {
				wire.Warnings = append(wire.Warnings, devwarning.Add(ctx, "Splitter", "deprecated", "`"+entry.old+"` is deprecated. Please use `"+entry.next+"` instead.", strict)...)
			}
		}
		specified, unspecified := false, false
		for _, item := range wirePanels {
			if item.Size.Kind == "undefined" {
				unspecified = true
			} else {
				specified = true
			}
		}
		if p.BindReset.IsSet() {
			if specified || p.Bind.IsSet() {
				return fmt.Errorf("splitter: BindReset conflicts with Bind or Panel.Size")
			}
			_, _, reset, err := control.Resolve(control.WithoutField(ctx), option.Value[bool]{}, option.Value[bool]{}, p.BindReset, false)
			if err != nil {
				return err
			}
			if err = control.ValidateBooleanBinding(ctx, reset, "splitter"); err != nil {
				return err
			}
			wire.ResetBinding = reset
		}
		if specified && unspecified && resize == nil && binding == nil {
			wire.Warnings = append(wire.Warnings, devwarning.Add(ctx, "Splitter", "usage", "When part of `Splitter.Panel` has `size`, `onResize` is required or change `size` to `defaultSize`.", strict)...)
		}
		encoded, err := protocol.Marshal("SplitterConfig", wire)
		if err != nil {
			return err
		}
		base := strings.TrimSpace(strings.Join([]string{prefix, p.Class, prefix + "-" + string(orientation(p)), p.RootClass, defaults.Class}, " "))
		if settings.Direction == config.RTL {
			base += " " + prefix + "-rtl"
		}
		v := view{ID: id, Prefix: prefix, RootPrefix: settings.PrefixCls, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Class: base, Caller: strings.TrimSpace(p.Class + " " + p.RootClass + " " + defaults.Class + " " + state.ClassNames["root"]), Props: p, Attrs: attrs, State: state, Config: string(encoded), StateKey: render.StateKey(stable, p.Key), Consumer: consumer}
		for index, item := range p.Items {
			collapsed, err := collapsed(initial.Sizes[index])
			if err != nil {
				return err
			}
			hidden := collapsed && wirePanels[index].DestroyOnHidden
			var body bytes.Buffer
			done := func() {}
			if hidden {
				done = scope.DeferStyles()
			}
			err = renderNode(id, "panel", index, item.Content).Render(ctx, &body)
			done()
			if err != nil {
				return err
			}
			v.Panels = append(v.Panels, panelView{Index: index, Class: strings.TrimSpace(state.ClassNames["panel"] + " " + item.Class), Body: raw(body.String()), Source: hidden, Collapsed: collapsed})
		}
		for index, info := range initial.Bars {
			startName, endName := "left", "right"
			if orientation(p) == Vertical {
				startName, endName = "up", "down"
			}
			startNode, endNode := content.View(icons.Builtin(startName, nil)), content.View(icons.Builtin(endName, nil))
			if customStart {
				startNode = iconsConfig.Start
			}
			if customEnd {
				endNode = iconsConfig.End
			}
			for _, node := range []content.Node{p.DraggerIcon, startNode, endNode} {
				if err = node.Validate(); err != nil {
					return err
				}
			}
			v.Bars = append(v.Bars, barView{Index: index, Info: info, Dragger: renderNode(id, "dragger", index, p.DraggerIcon), Start: renderNode(id, "collapse.start", index, startNode), End: renderNode(id, "collapse.end", index, endNode), CustomDragger: p.DraggerIcon.IsSet(), CustomStart: customStart, CustomEnd: customEnd, HasCollapse: wirePanels[index].CollapseEnd || wirePanels[index+1].CollapseStart})
		}
		scope.Require("splitter")
		return template(v).Render(ctx, w)
	})
}

func renderNode(id, kind string, index int, node content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if strings.HasPrefix(kind, "collapse.") {
			scope, err := render.FromContext(ctx)
			if err != nil {
				return err
			}
			done := scope.DeferStyles()
			defer done()
		}
		return contents.Render(node, nil).Render(context.WithValue(ctx, roleKey{}, Role{Owner: id, Kind: kind, Index: index}), w)
	})
}
func barOrientation(v view) string {
	if orientation(v.Props) == Vertical {
		return "horizontal"
	}
	return "vertical"
}
func raw(html string) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := io.WriteString(w, html); return err })
}
func basis(size protocol.ComputedValue) (string, string, error) {
	switch size.Kind {
	case "undefined":
		return "auto", "1", nil
	case "null":
		return "", "0", nil
	case "string":
		var s string
		err := json.Unmarshal(size.Scalar, &s)
		return s, "0", err
	case "number":
		n, err := computedNumber(size)
		if err != nil {
			return "", "", err
		}
		return themeengine.NumberString(n) + "px", "0", nil
	}
	return "", "", fmt.Errorf("splitter: invalid prepared size")
}
func computedNumber(size protocol.ComputedValue) (float64, error) {
	if size.Number == nil {
		return 0, fmt.Errorf("splitter: missing number")
	}
	v, err := strconv.ParseFloat(*size.Number, 64)
	if err != nil || math.IsInf(v, 0) || math.IsNaN(v) {
		return 0, fmt.Errorf("splitter: invalid size number")
	}
	return v, nil
}
func collapsed(size protocol.ComputedValue) (bool, error) {
	if size.Kind == "number" {
		number, err := computedNumber(size)
		return number == 0, err
	}
	if size.Kind == "string" {
		var text string
		if err := json.Unmarshal(size.Scalar, &text); err != nil {
			return false, err
		}
		return parseFloatZero(text), nil
	}
	return false, nil
}
func bind(ctx context.Context, p Props, panels []protocol.SplitterPanel) (*protocol.ValueBinding, *protocol.Codec, error) {
	if !p.Bind.IsSet() {
		return nil, nil, nil
	}
	for _, panel := range panels {
		if panel.Size.Kind != "undefined" {
			return nil, nil, fmt.Errorf("splitter: Bind and Panel.Size are exclusive")
		}
	}
	raw, values, err := p.Bind.Source(ctx)
	if err != nil {
		return nil, nil, err
	}
	if len(values) != len(panels) {
		return nil, nil, fmt.Errorf("splitter: bound sizes must match panel count")
	}
	binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return nil, nil, err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return nil, nil, err
	}
	model, err := scope.Model(binding.Model)
	if err != nil {
		return nil, nil, err
	}
	data, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return nil, nil, err
	}
	path := make([]any, len(binding.Path))
	for index, part := range binding.Path {
		if err = json.Unmarshal(part, &path[index]); err != nil {
			return nil, nil, err
		}
	}
	shape, initial, present, err := codec.At(model.Codec, data, path)
	if err != nil {
		return nil, nil, err
	}
	if shape.Kind != "array" || shape.Items == nil || shape.Items.Kind != "number" || !present || initial == nil {
		return nil, nil, fmt.Errorf("splitter: Bind requires a present number[]")
	}
	for index, value := range values {
		panels[index].Size, err = size(value)
		if err != nil {
			return nil, nil, err
		}
	}
	return &binding, &shape, nil
}

var numericPrefix = regexp.MustCompile(`^[\s\x{000b}\x{00a0}\x{1680}\x{2000}-\x{200a}\x{2028}\x{2029}\x{202f}\x{205f}\x{3000}\x{feff}]*([+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?)`)

func parseFloatZero(text string) bool {
	match := numericPrefix.FindStringSubmatch(text)
	if len(match) != 2 {
		return false
	}
	number, err := strconv.ParseFloat(match[1], 64)
	return err == nil && number == 0
}
