// Package progress displays line, circle, dashboard and segmented progress.
package progress

import (
	"bytes"
	"context"
	"crypto/sha256"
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
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/progressstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Type string

const (
	Line      Type = "line"
	Circle    Type = "circle"
	Dashboard Type = "dashboard"
)

type Status string

const (
	Normal    Status = "normal"
	Exception Status = "exception"
	Active    Status = "active"
	Success   Status = "success"
)

type RoundingMode string

const (
	Round RoundingMode = "round"
	Floor RoundingMode = "floor"
	Ceil  RoundingMode = "ceil"
)

type ColorStop struct{ Position, Color string }

// Gradient preserves object insertion order, which circular gradients observe.
// Position accepts percentages and the line-only from/to/direction keys.
type Gradient []ColorStop
type SizeBox struct{ Width, Height option.Value[float64] }
type SizePair struct {
	Width  any
	Height option.Value[float64]
}
type StepOptions struct {
	Count float64
	Gap   option.Value[float64]
}
type SuccessOptions struct {
	Percent     option.Value[float64]
	Bind        state.Binding[float64]
	StrokeColor string
}
type PercentPosition struct{ Align, Type string }
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Type                            Type
	Percent                         option.Value[float64]
	Bind                            state.Binding[float64]
	Status                          Status
	ShowInfo                        option.Value[bool]
	// Size accepts presets, a number, SizePair, []any, or SizeBox.
	Size          any
	StrokeWidth   option.Value[float64]
	StrokeLinecap string
	// StrokeColor accepts a CSS color, []string or ordered Gradient.
	StrokeColor           any
	RailColor, TrailColor option.Value[string]
	Width                 option.Value[float64]
	GapDegree             option.Value[float64]
	BindGapDegree         state.Binding[float64]
	BindGapPlacement      state.Binding[string]
	BindStepCount         state.Binding[float64]
	BindStepGap           state.Binding[float64]
	GapPlacement          string
	GapPosition           option.Value[string]
	Steps                 option.Value[float64]
	StepOptions           *StepOptions
	Success               *SuccessOptions
	PercentPosition       PercentPosition
	// Go callbacks execute on each real Go render, including Region updates.
	// They are not serialized as client functions. Bind uses named local rules.
	Format          func(percent, successPercent float64) content.Node
	FormatTemplate  option.Value[string]
	Rounding        func(step float64) float64
	RoundingMode    RoundingMode
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}

type pathView struct {
	Kind     string            `json:"kind"`
	Active   bool              `json:"active"`
	Gradient bool              `json:"gradient"`
	Opacity  float64           `json:"opacity"`
	Style    map[string]string `json:"style"`
}
type layout struct {
	Percent, Success, Aria                                   float64
	Status                                                   string
	Suffixes, InfoClasses                                    []string
	Icon, BodyClass, Conic, Linear, Radius, StrokeWidth, Cap string
	Tooltip, CircleGradient                                  bool
	Styles                                                   map[string]map[string]string
	Paths                                                    []pathView
}
type view struct {
	Hash                                                                   string
	Props                                                                  Props
	ID, Prefix, CSSVar, Theme, StateKey, Classes, Base, Config, GradientID string
	Layout                                                                 layout
	Selected                                                               protocol.SemanticState
	IndicatorConfig                                                        string
	Indicator, SmallBody                                                   templ.Component
	BodyExtra                                                              string
}

var parts = []string{"root", "body", "rail", "track", "indicator"}

func clone(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	if p.Success != nil {
		v := *p.Success
		p.Success = &v
	}
	if p.StepOptions != nil {
		v := *p.StepOptions
		p.StepOptions = &v
	}
	switch v := p.StrokeColor.(type) {
	case []string:
		p.StrokeColor = slices.Clone(v)
	case Gradient:
		p.StrokeColor = slices.Clone(v)
	}
	if v, ok := p.Size.([]any); ok {
		p.Size = slices.Clone(v)
	}
	return p
}
func finite(n float64) bool { return !math.IsNaN(n) && !math.IsInf(n, 0) }
func number(v any) (float64, bool) {
	switch n := v.(type) {
	case int:
		return float64(n), true
	case float64:
		return n, true
	case float32:
		return float64(n), true
	case int64:
		return float64(n), true
	case json.Number:
		f, e := n.Float64()
		return f, e == nil
	}
	return 0, false
}
func input(p Props) (protocol.ProgressParameters, error) {
	v := protocol.ProgressParameters{Type: string(p.Type), Status: string(p.Status), Percent: p.Percent.Or(0), ShowInfo: p.ShowInfo.Or(true), Linecap: p.StrokeLinecap, SizeKind: "undefined", LegacyWidth: p.Width.Or(120), StepsKind: "undefined", StepsGap: 2, Rounding: string(p.RoundingMode), RailColor: p.RailColor.Or(""), Colors: []string{}, Stops: []protocol.ProgressStop{}, InfoAlign: p.PercentPosition.Align, InfoPosition: p.PercentPosition.Type, GapPlacement: p.GapPlacement, GradientFrom: "#1677ff", GradientTo: "#1677ff"}
	if v.Type == "" {
		v.Type = "line"
	}
	if v.Linecap == "" {
		v.Linecap = "round"
	}
	if v.InfoAlign == "" {
		v.InfoAlign = "end"
	}
	if v.InfoPosition == "" {
		v.InfoPosition = "outer"
	}
	if !p.RailColor.IsSet() || p.RailColor.IsNull() {
		v.RailColor = p.TrailColor.Or("")
	}
	if v.GapPlacement == "" {
		v.GapPlacement = p.GapPosition.Or("")
	}
	if !slices.Contains([]string{"line", "circle", "dashboard"}, v.Type) || !slices.Contains([]string{"", "normal", "exception", "active", "success"}, v.Status) || !slices.Contains([]string{"round", "butt", "square"}, v.Linecap) || !slices.Contains([]string{"start", "center", "end"}, v.InfoAlign) || !slices.Contains([]string{"inner", "outer"}, v.InfoPosition) || !slices.Contains([]string{"", "top", "bottom", "left", "right", "start", "end"}, v.GapPlacement) || !slices.Contains([]string{"", "round", "floor", "ceil"}, v.Rounding) {
		return v, fmt.Errorf("progress: invalid enum")
	}
	for _, o := range []option.Value[float64]{p.Percent, p.StrokeWidth, p.Width, p.GapDegree, p.Steps} {
		if o.IsNull() {
			return v, fmt.Errorf("progress: null numeric option")
		}
		if n, ok := o.Get(); ok && !finite(n) {
			return v, fmt.Errorf("progress: unsafe number")
		}
	}
	if p.ShowInfo.IsNull() || p.FormatTemplate.IsNull() {
		return v, fmt.Errorf("progress: null option")
	}
	if p.Bind.IsSet() && p.Percent.IsSet() {
		return v, fmt.Errorf("progress: Bind and Percent are exclusive")
	}
	if p.Format != nil && p.FormatTemplate.IsSet() {
		return v, fmt.Errorf("progress: format owners are exclusive")
	}
	if p.Rounding != nil && p.RoundingMode != "" {
		return v, fmt.Errorf("progress: rounding owners are exclusive")
	}
	v.CustomFormat = p.Format != nil || p.FormatTemplate.IsSet()
	if n, ok := p.StrokeWidth.Get(); ok {
		v.HasStrokeWidth = true
		v.StrokeWidth = n
	}
	if n, ok := p.GapDegree.Get(); ok {
		v.HasGap = true
		v.GapDegree = n
	}
	if p.Success != nil {
		if p.Success.Percent.IsNull() || p.Success.Bind.IsSet() && p.Success.Percent.IsSet() {
			return v, fmt.Errorf("progress: invalid success owner")
		}
		if n, ok := p.Success.Percent.Get(); ok {
			if !finite(n) {
				return v, fmt.Errorf("progress: unsafe success")
			}
			v.HasSuccess = true
			v.SuccessPercent = n
		}
		v.SuccessColor = p.Success.StrokeColor
	}
	if n, ok := p.Steps.Get(); ok {
		v.StepsKind = "number"
		v.StepsCount = n
	}
	if p.StepOptions != nil {
		if p.Steps.IsSet() || p.StepOptions.Gap.IsNull() {
			return v, fmt.Errorf("progress: step owners are exclusive")
		}
		v.StepsKind = "object"
		v.StepsCount = p.StepOptions.Count
		v.StepsGap = p.StepOptions.Gap.Or(2)
	}
	if !finite(v.StepsCount) || v.StepsCount < 0 || !finite(v.StepsGap) {
		return v, fmt.Errorf("progress: invalid step count/gap")
	}
	if v.Type != "line" && math.Trunc(v.StepsCount) != v.StepsCount {
		return v, fmt.Errorf("progress: circle step count must be an integer")
	}
	setWidth := func(value any) error {
		if text, ok := value.(string); ok {
			if _, err := themeCSS(text); err != nil {
				return err
			}
			v.SizeWidthIsString = true
			v.SizeWidthText = text
			v.HasSizeWidth = true
			return nil
		}
		if value == nil {
			return nil
		}
		n, ok := number(value)
		if !ok || !finite(n) {
			return fmt.Errorf("progress: invalid size width")
		}
		v.SizeWidth = n
		v.HasSizeWidth = true
		return nil
	}
	switch s := p.Size.(type) {
	case nil:
	case string:
		if !slices.Contains([]string{"small", "medium", "default"}, s) {
			return v, fmt.Errorf("progress: invalid size preset")
		}
		v.SizeKind = "preset"
		v.SizePreset = s
	case SizeBox:
		v.SizeKind = "object"
		if s.Width.IsNull() || s.Height.IsNull() {
			return v, fmt.Errorf("progress: null size")
		}
		if n, ok := s.Width.Get(); ok {
			if err := setWidth(n); err != nil {
				return v, err
			}
		}
		if n, ok := s.Height.Get(); ok {
			v.SizeHeight = n
			v.HasSizeHeight = true
		}
	case SizePair:
		v.SizeKind = "pair"
		if err := setWidth(s.Width); err != nil {
			return v, err
		}
		if s.Height.IsNull() {
			return v, fmt.Errorf("progress: null height")
		}
		if n, ok := s.Height.Get(); ok {
			v.SizeHeight = n
			v.HasSizeHeight = true
		}
	case []any:
		if len(s) > 2 {
			return v, fmt.Errorf("progress: size pair has at most two values")
		}
		v.SizeKind = "pair"
		if len(s) > 0 {
			if err := setWidth(s[0]); err != nil {
				return v, err
			}
		}
		if len(s) > 1 && s[1] != nil {
			n, ok := number(s[1])
			if !ok {
				return v, fmt.Errorf("progress: invalid size height")
			}
			v.SizeHeight = n
			v.HasSizeHeight = true
		}
	default:
		n, ok := number(s)
		if !ok || !finite(n) {
			return v, fmt.Errorf("progress: invalid size")
		}
		v.SizeKind = "number"
		v.SizeWidth = n
	}
	if !finite(v.SizeHeight) {
		return v, fmt.Errorf("progress: unsafe height")
	}
	switch color := p.StrokeColor.(type) {
	case nil:
	case string:
		v.ColorKind = "solid"
		v.Color = color
	case []string:
		v.ColorKind = "list"
		v.Colors = slices.Clone(color)
		if len(color) > 0 {
			v.Color = color[0]
		}
	case Gradient:
		v.ColorKind = "gradient"
		seen := map[string]bool{}
		for _, stop := range color {
			if seen[stop.Position] {
				return v, fmt.Errorf("progress: duplicate gradient key")
			}
			seen[stop.Position] = true
			if _, err := themeCSS(stop.Color); err != nil {
				return v, err
			}
			if v.Type == "line" {
				switch stop.Position {
				case "from":
					v.GradientFrom = stop.Color
					continue
				case "to":
					v.GradientTo = stop.Color
					continue
				case "direction":
					v.GradientDirection = stop.Color
					v.HasGradientDirection = true
					continue
				}
			}
			key := stop.Position
			if v.Type == "line" {
				key = strings.ReplaceAll(key, "%", "")
			}
			n := themeengine.ParseFloatPrefix(key)
			entry := protocol.ProgressStop{Key: stop.Position, Color: stop.Color}
			if finite(n) {
				entry.Valid = true
				entry.Position = n
			}
			v.Stops = append(v.Stops, entry)
		}
	default:
		return v, fmt.Errorf("progress: unsupported stroke color")
	}
	for _, s := range append(slices.Clone(v.Colors), v.Color, v.RailColor, v.SuccessColor) {
		if _, err := themeCSS(s); err != nil {
			return v, err
		}
	}

	brightColor := v.Color
	if g, ok := p.StrokeColor.(Gradient); ok && len(g) > 0 {
		brightColor = g[0].Color
	}
	if brightColor != "" {
		c, err := themeengine.ProgressBright(brightColor)
		if err != nil {
			return v, err
		}
		v.Bright, _ = c["bright"].(bool)
	}
	return v, nil
}
func themeCSS(value string) (string, error) { return themecss.Value(value) }
func calculate(p protocol.ProgressParameters) (layout, error) {
	var result layout
	raw, e := json.Marshal(p)
	if e != nil {
		return result, e
	}
	var values map[string]any
	if e = json.Unmarshal(raw, &values); e != nil {
		return result, e
	}
	computed, e := themeengine.ProgressLayout(values)
	if e != nil {
		return result, e
	}
	raw, e = json.Marshal(computed)
	if e != nil {
		return result, e
	}
	e = json.Unmarshal(raw, &result)
	return result, e
}
func layoutCSS(id string, l layout) (string, error) {
	styles := maps.Clone(l.Styles)
	for i, path := range l.Paths {
		styles[fmt.Sprintf("path%d", i)] = path.Style
	}
	if l.CircleGradient {
		styles["linear"] = map[string]string{"width": "100%", "height": "100%", "background": l.Linear}
		styles["conic"] = map[string]string{"width": "100%", "height": "100%", "background": l.Conic}
	}
	var css strings.Builder
	names := make([]string, 0, len(styles))
	for name := range styles {
		names = append(names, name)
	}
	slices.Sort(names)
	for _, name := range names {
		css.WriteString(`[data-antgo-progress-owner="` + semanticstyles.Quote(id) + `"][data-antgo-progress-owner="` + semanticstyles.Quote(id) + `"][data-antgo-progress-piece="` + name + `"]{`)
		keys := make([]string, 0, len(styles[name]))
		for k := range styles[name] {
			keys = append(keys, k)
		}
		slices.Sort(keys)
		for _, k := range keys {
			if err := semanticstyles.ValidateProperty(k); err != nil {
				return "", err
			}
			value, err := themeCSS(styles[name][k])
			if err != nil {
				return "", err
			}
			if value != "" {
				css.WriteString(k + ":" + value + ";")
			}
		}
		css.WriteString("}")
	}
	if css.Len() == 0 {
		return "/* progress layout */", nil
	}
	return css.String(), nil
}
func New(props Props, _ ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(props)
		parentMode, _ := ctx.Value(parentModeKey{}).(bool)
		var wire protocol.ProgressConfig
		geometryBound := p.BindGapDegree.IsSet() || p.BindGapPlacement.IsSet() || p.BindStepCount.IsSet() || p.BindStepGap.IsSet()
		if geometryBound {
			if parentMode {
				return fmt.Errorf("progress: parent controls bound geometry")
			}
			if err := bindGeometry(ctx, &p, &wire); err != nil {
				return err
			}
		}
		params, err := input(p)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		params.Rtl = settings.Direction == config.RTL
		defaults := settings.Progress
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		bound := geometryBound || p.Bind.IsSet() || p.Success != nil && p.Success.Bind.IsSet()
		if !parentMode && bound && (p.Format != nil || p.Rounding != nil || p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("progress: local Bind cannot execute Go callbacks; use named local formats/rounding or a real Go Region render")
		}
		bind, initial, err := binding(ctx, p.Bind)
		if err != nil {
			return err
		}
		if bind != nil {
			params.Percent = initial
		}
		var successBind *protocol.ValueBinding
		if p.Success != nil {
			var value float64
			successBind, value, err = binding(ctx, p.Success.Bind)
			if err != nil {
				return err
			}
			if successBind != nil {
				params.HasSuccess = true
				params.SuccessPercent = value
			}
		}
		if !finite(params.Percent) || !finite(params.SuccessPercent) {
			return fmt.Errorf("progress: unsafe bound value")
		}
		if err = resolveRounding(p, &params, parentMode); err != nil {
			return err
		}
		result, err := calculate(params)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "progress", p.PrefixCls)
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
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("progress: Ref/ID disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "progress", p.Key)
		if err != nil {
			return err
		}
		if err = render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		selected, _, err := resolveSemantics(ctx, p, params, defaults, parentMode)
		if err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSS(id, []protocol.SemanticState{selected})
		if err != nil {
			return err
		}
		numericCSS, err := layoutCSS(id, result)
		if err != nil {
			return err
		}
		hash, err := progressstyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id)+"-motion-progress-layout", id+":motion:progress-layout", numericCSS); err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		warnings := []protocol.DevWarning{}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warn := func(condition bool, message string) {
			if condition {
				warnings = append(warnings, devwarning.Add(ctx, "Progress", "deprecated", message, strict)...)
			}
		}
		warn(p.Width.IsSet(), "`width` is deprecated. Please use `size` instead.")
		warn(p.TrailColor.IsSet(), "`trailColor` is deprecated. Please use `railColor` instead.")
		warn(p.GapPosition.IsSet(), "`gapPosition` is deprecated. Please use `gapPlacement` instead.")
		warn(params.SizePreset == "default", "`size=\"default\"` is deprecated. Please use `size=\"medium\"` instead.")
		warn(params.Type == "line" && params.StepsKind != "object" && params.StepsCount == 0 && p.StrokeWidth.IsSet(), "`strokeWidth` is deprecated. Please use `size` instead.")
		if params.Type != "line" && (params.SizeKind == "pair" || params.SizeKind == "object") {
			shape := "array"
			if params.SizeKind == "object" {
				shape = "object"
			}
			warnings = append(warnings, devwarning.Add(ctx, "Progress", "usage", "Type \"circle\" and \"dashboard\" do not accept "+shape+" as `size`, please use number or preset size instead.", false)...)
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		iconHTML := map[string]string{}
		iconNames := []string{}
		if params.ShowInfo && !params.CustomFormat {
			if params.Type == "line" {
				iconNames = []string{"check-circle", "close-circle"}
			} else {
				iconNames = []string{"check", "close"}
			}
		}
		prepareIcons := func(iconCtx context.Context) error {
			for _, name := range iconNames {
				var b bytes.Buffer
				if err = icons.Builtin(name, templ.Attributes{}).Render(iconCtx, &b); err != nil {
					return err
				}
				iconHTML[name] = b.String()
			}
			return nil
		}
		if !result.Tooltip {
			if err = prepareIcons(ctx); err != nil {
				return err
			}
		}
		_, ariaNowOverride := p.Attrs["aria-valuenow"]
		wire.Parameters, wire.AriaNowOverride = params, ariaNowOverride
		wire.Binding, wire.SuccessBinding = bind, successBind
		wire.Semantics, wire.Events, wire.Warnings = []protocol.SemanticState{selected}, events, warnings
		wire.Icons, wire.IconPrefix = iconHTML, settings.IconPrefixCls
		wire.GradientId = fmt.Sprintf("antgo-progress-%x", sha256.Sum256([]byte(id)))
		var formatted content.Node
		if params.ShowInfo {
			if p.Format != nil {
				if !parentMode {
					formatted = p.Format(result.Percent, result.Success)
				}
			} else if text, ok := p.FormatTemplate.Get(); ok {
				value := strings.ReplaceAll(strings.ReplaceAll(text, "{percent}", themeengine.NumberString(result.Percent)), "{successPercent}", themeengine.NumberString(result.Success))
				formatted = content.Text(value)
				wire.FormatTemplate = &text
			} else if result.Icon != "" {
				if result.Tooltip {
					formatted = content.View(icons.Builtin(result.Icon, templ.Attributes{}))
				} else {
					formatted = content.View(templ.Raw(iconHTML[result.Icon]))
				}
			} else {
				formatted = content.Text(themeengine.NumberString(result.Percent) + "%")
			}
		}
		indicatorState := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}
		for _, style := range selected.Styles {
			if style.Part == "indicator" {
				style.Part = "root"
				indicatorState.Styles = append(indicatorState.Styles, style)
			}
		}
		indicatorWire, err := protocol.Marshal("ProgressIndicatorConfig", protocol.ProgressIndicatorConfig{Semantics: []protocol.SemanticState{indicatorState}})
		if err != nil {
			return err
		}
		indicatorStyle, err := semanticstyles.CSS(id+"-indicator", []protocol.SemanticState{indicatorState})
		if err != nil {
			return err
		}
		if params.ShowInfo {
			if err = scope.ClaimID(id + "-indicator"); err != nil {
				return err
			}
			if err = scope.RegisterStyle(semanticstyles.ID(id+"-indicator"), id+"-indicator", indicatorStyle); err != nil {
				return err
			}
		}
		v := view{Hash: hash, Props: p, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Layout: result, Selected: selected, GradientID: wire.GradientId, Indicator: templ.NopComponent, IndicatorConfig: string(indicatorWire)}
		base := strings.TrimSpace(defaults.Class + " " + p.Class + " " + p.RootClass)
		v.Base = base
		classes := []string{prefix}
		for _, suffix := range result.Suffixes {
			classes = append(classes, prefix+"-"+suffix)
		}
		classes = append(classes, base, selected.ClassNames["root"])
		v.Classes = strings.TrimSpace(strings.Join(classes, " "))
		if p.ID != "" && p.Key.IsSet() {
			v.StateKey = render.StateKey(p.ID, p.Key)
		}
		if result.Tooltip {
			title := content.Null()
			if params.ShowInfo {
				var text *string
				if formatted.Kind() == "text" {
					t := formatted.TextValue()
					text = &t
				}
				title = content.View(templ.ComponentFunc(func(titleCtx context.Context, titleOut io.Writer) error {
					if err := prepareIcons(titleCtx); err != nil {
						return err
					}
					return indicator(v, contents.Render(formatted, nil), text).Render(titleCtx, titleOut)
				}))
			}
			var body bytes.Buffer
			if err = tooltipBody(v, title).Render(ctx, &body); err != nil {
				return err
			}
			v.SmallBody = templ.Raw(body.String())
		} else if params.ShowInfo {
			var b bytes.Buffer
			if err = contents.Render(formatted, nil).Render(ctx, &b); err != nil {
				return err
			}
			wire.FormatHTML = b.String()
			if formatted.Kind() == "text" {
				title := formatted.TextValue()
				wire.FormatTitle = &title
			}
			v.Indicator = indicator(v, templ.Raw(wire.FormatHTML), wire.FormatTitle)
		}
		encoded, err := protocol.Marshal("ProgressConfig", wire)
		if err != nil {
			return err
		}
		v.Config = string(encoded)
		scope.Require("progress")
		return template(v).Render(ctx, w)
	})
}

func tooltipBody(v view, title content.Node) templ.Component {
	return tinyTooltip(v, title)
}

// Prepared layout is internal data from the shared portable rule, not user HTML.
func (v view) bodyClasses() string {
	if v.BodyExtra != "" {
		return v.BodyExtra
	}
	c := []string{v.Prefix + "-body", v.Selected.ClassNames["body"]}
	if v.Layout.BodyClass != "" {
		c = append(c, v.Prefix+"-"+v.Layout.BodyClass)
	}
	if v.Layout.CircleGradient {
		c = append(c, v.Prefix+"-circle-gradient")
	}
	return strings.Join(c, " ")
}
func (v view) indicatorClasses() string {
	c := []string{v.Prefix + "-indicator", v.Selected.ClassNames["indicator"]}
	for _, s := range v.Layout.InfoClasses {
		c = append(c, v.Prefix+"-"+s)
	}
	return strings.Join(c, " ")
}
func (v view) semanticPart(name string) templ.Attributes {
	return templ.Attributes{"data-antgo-semantic-part": name, "data-antgo-semantic-part-owner": v.ID, "data-antgo-reset": "false"}
}
func (v view) piece(name string) templ.Attributes {
	return templ.Attributes{"data-antgo-progress-owner": v.ID, "data-antgo-progress-piece": name}
}
func (v view) iconAttrs(path pathView) templ.Attributes {
	a := templ.Attributes{}
	if path.Gradient {
		if path.Kind == "circle-main" {
			a["stroke"] = "#FFF"
		} else {
			a["stroke"] = "url(#" + v.GradientID + ")"
		}
	}
	if path.Kind != "circle-step" {
		a["stroke-linecap"] = v.Layout.Cap
	}
	return a
}
func (v view) hasSteps() bool { return v.Props.StepOptions != nil || v.Props.Steps.Or(0) != 0 }
func titleAttrs(title *string) templ.Attributes {
	if title == nil {
		return nil
	}
	return templ.Attributes{"title": *title}
}

func binding(ctx context.Context, b state.Binding[float64]) (*protocol.ValueBinding, float64, error) {
	if !b.IsSet() {
		return nil, 0, nil
	}
	raw, v, e := b.Source(ctx)
	if e != nil {
		return nil, 0, e
	}
	parsed, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if e != nil {
		return nil, 0, e
	}
	if e = control.ValidateNumberBinding(ctx, &parsed, "progress"); e != nil {
		return nil, 0, e
	}
	return &parsed, v, nil
}

func (v view) rootAttrs() templ.Attributes {
	a := templ.Attributes{"role": "progressbar", "aria-valuenow": themeengine.NumberString(v.Layout.Aria), "aria-valuemin": "0", "aria-valuemax": "100"}
	maps.Copy(a, v.Props.Attrs)
	return a
}

func indicator(v view, body templ.Component, title *string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		id, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		v.Theme = id
		return indicatorTemplate(v, body, title).Render(ctx, w)
	})
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return progressstyles.Sheet.Styles(prefixes...)
}

// Resolve geometry before calculating the initial layout so SSR and hydration
// share the same steps, angles and positions.
func bindGeometry(ctx context.Context, p *Props, wire *protocol.ProgressConfig) error {
	if p.Type != Circle && p.Type != Dashboard {
		return fmt.Errorf("progress: bound geometry requires circle or dashboard")
	}
	if p.BindGapDegree.IsSet() {
		if p.GapDegree.IsSet() {
			return fmt.Errorf("progress: GapDegree and BindGapDegree are mutually exclusive")
		}
		source, degree, err := binding(ctx, p.BindGapDegree)
		if err != nil {
			return err
		}
		wire.GapDegreeBinding, p.GapDegree = source, option.Some(degree)
	}
	if p.BindGapPlacement.IsSet() {
		if p.GapPosition.IsSet() || p.GapPlacement != "" {
			return fmt.Errorf("progress: BindGapPlacement conflicts with a static position")
		}
		raw, placement, err := p.BindGapPlacement.Source(ctx)
		if err != nil {
			return err
		}
		source, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return err
		}
		if err = control.ValidateStringBinding(ctx, &source, "progress"); err != nil {
			return err
		}
		wire.GapPlacementBinding, p.GapPlacement = &source, placement
	}
	if !p.BindStepCount.IsSet() && !p.BindStepGap.IsSet() {
		return nil
	}
	if p.Steps.IsSet() && (p.BindStepCount.IsSet() || p.StepOptions != nil) {
		return fmt.Errorf("progress: conflicting step count owners")
	}
	if p.StepOptions == nil {
		p.StepOptions = &StepOptions{Count: p.Steps.Or(0)}
		p.Steps = option.Value[float64]{}
	}
	if p.BindStepCount.IsSet() {
		if p.StepOptions.Count != 0 {
			return fmt.Errorf("progress: conflicting step count owners")
		}
		source, count, err := binding(ctx, p.BindStepCount)
		if err != nil {
			return err
		}
		wire.StepCountBinding, p.StepOptions.Count = source, count
	}
	if p.StepOptions.Count <= 0 {
		return fmt.Errorf("progress: bound steps require a positive count")
	}
	if p.BindStepGap.IsSet() {
		if p.StepOptions.Gap.IsSet() {
			return fmt.Errorf("progress: conflicting step gap owners")
		}
		source, gap, err := binding(ctx, p.BindStepGap)
		if err != nil {
			return err
		}
		wire.StepGapBinding, p.StepOptions.Gap = source, option.Some(gap)
	}
	return nil
}
