package form

import (
	"context"
	"fmt"
	"io"
	"maps"
	"regexp"
	"slices"
	"strconv"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

// RequiredMarkRender receives the label (including any tooltip) and the resolved required flag.
type RequiredMarkRender func(label templ.Component, required bool) templ.Component
type TooltipConfig = config.FormTooltipConfig

const Optional = "optional"

type formPresentation struct {
	label, wrapper      *grid.ColProps
	align, mark         string
	wrap, colon, styles bool
	markRender          RequiredMarkRender
	tooltip             *TooltipConfig
	state               protocol.SemanticState
}

type itemLayout struct {
	labelCol, wrapperCol                grid.ColProps
	names                               semantic.ClassNames
	semanticState                       string
	labelBody                           templ.Component
	htmlFor, mark                       string
	omitFor, explicitFor, colon, styles bool
}

func cloneCol(src *grid.ColProps) *grid.ColProps {
	if src == nil {
		return nil
	}
	v := *src
	v.Attrs = maps.Clone(src.Attrs)
	v.Style = maps.Clone(src.Style)
	v.Events = slices.Clone(src.Events)
	for _, field := range breakpoints(&v) {
		if value, ok := (*field).(*grid.ColSize); ok && value != nil {
			*field = *value
		}
	}
	return &v
}

func breakpoints(v *grid.ColProps) []*any {
	return []*any{&v.XS, &v.SM, &v.MD, &v.LG, &v.XL, &v.XXL, &v.XXXL}
}

func cloneTooltip(t *TooltipConfig) *TooltipConfig {
	if t == nil {
		return nil
	}
	v := *t
	if t.Options != nil {
		o := *t.Options
		o.Trigger = slices.Clone(o.Trigger)
		o.ClassNames = maps.Clone(o.ClassNames)
		o.Style = maps.Clone(o.Style)
		o.Styles = semantic.Clone(semantic.Slots{Styles: o.Styles}).Styles
		v.Options = &o
	}
	return &v
}
func cloneItemTooltip(v any) any {
	switch t := v.(type) {
	case tooltip.Props:
		return tooltip.CloneProps(t)
	case *tooltip.Props:
		if t != nil {
			return tooltip.CloneProps(*t)
		}
	case *TooltipConfig:
		if t != nil {
			return *cloneTooltip(t)
		}
	case TooltipConfig:
		return *cloneTooltip(&t)
	default:
		return v
	}
	return nil
}
func cloneFormLayout[T any](p Props[T]) Props[T] {
	p.LabelCol, p.WrapperCol = cloneCol(p.LabelCol), cloneCol(p.WrapperCol)
	p.Tooltip = cloneTooltip(p.Tooltip)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	return p
}

func mergeTip(base, override *TooltipConfig) *TooltipConfig {
	if override == nil {
		return base
	}
	if base == nil {
		return override
	}
	out := *base
	if override.Title.IsSet() {
		out.Title = override.Title
	}
	if override.Icon.IsSet() {
		out.Icon = override.Icon
	}
	if override.Placement != "" {
		out.Placement = override.Placement
	}
	if override.Options != nil {
		out.Options = override.Options
	}
	return &out
}

func resolvePresentation[T any](ctx context.Context, p Props[T], settings config.Resolved, layout string) (formPresentation, error) {
	d := settings.Form
	a := formPresentation{label: p.LabelCol, wrapper: p.WrapperCol, align: p.LabelAlign, tooltip: mergeTip(d.Tooltip, p.Tooltip)}
	if a.align == "" {
		a.align = d.LabelAlign
	}
	if a.align != "" && a.align != "left" && a.align != "right" && a.align != "start" && a.align != "end" {
		return a, fmt.Errorf("form: invalid LabelAlign %q", a.align)
	}
	if p.Colon.IsNull() || p.LabelWrap.IsNull() {
		return a, fmt.Errorf("form: Colon and LabelWrap require booleans")
	}
	a.wrap = p.LabelWrap.Or(d.LabelWrap.Or(false))
	a.colon = p.Colon.Or(d.Colon.Or(true))
	if p.RequiredMark == nil {
		p.RequiredMark = d.RequiredMark
	}
	switch mark := p.RequiredMark.(type) {
	case RequiredMarkRender:
		a.markRender = mark
	case func(templ.Component, bool) templ.Component:
		a.markRender = mark
	default:
		var err error
		a.mark, err = configuration.FormMark(mark)
		if err != nil {
			return a, err
		}
	}
	if a.markRender != nil {
		a.mark = "optional"
	} else if a.mark == "" {
		if p.RequiredMark != nil {
			if v, ok := p.RequiredMark.(option.Value[bool]); !ok || v.IsSet() {
				return a, fmt.Errorf("form: nil RequiredMark renderer")
			}
		}
		a.mark = "required"
	}
	p.Layout = layout
	p.LabelAlign = a.align
	p.LabelWrap = option.Some(a.wrap)
	p.Colon = option.Some(a.colon)
	if p.Size == "" {
		p.Size = settings.ComponentSize
	}
	p.Disabled = option.Some(p.Disabled.Or(settings.ComponentDisabled))
	if p.RequiredMark == nil {
		p.RequiredMark = true
	}
	var err error
	a.state, err = semanticstyles.ResolveState(ctx, "static", d.Config, semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, p.Style, p.ResolveSemantic,
		func() semantic.Info { return semantic.Info{Props: cloneFormLayout(p)} }, configuration.FormParts...)
	a.styles = len(a.state.Styles) > 0
	return a, err
}

// Register item declarations on their own owner so fragments and transparent
// forms have the same styles without affecting a nested form.
func (p formPresentation) register(scope *render.Scope, owner string, root bool) (string, error) {
	if !p.styles {
		return "", nil
	}
	s := protocol.SemanticState{Key: p.state.Key, ClassNames: map[string]string{}}
	for _, style := range p.state.Styles {
		if (style.Part == "root") == root {
			s.Styles = append(s.Styles, style)
		}
	}
	if len(s.Styles) == 0 {
		return "", nil
	}
	data, err := protocol.Marshal("SemanticState", s)
	if err != nil {
		return "", err
	}
	css, err := semanticstyles.OwnedCSSPriority(owner, []protocol.SemanticState{s}, 5)
	if err != nil {
		return "", err
	}
	return string(data), scope.RegisterStyle(semanticstyles.ID(owner), owner, css)
}

func (v itemView) part(name string) templ.Attributes {
	if !v.styles {
		return nil
	}
	return templ.Attributes{"data-antgo-semantic-part": name, "data-antgo-semantic-part-owner": v.ID}
}
func (v itemView) labelFor() string {
	if v.explicitFor {
		return v.htmlFor
	}
	return v.Control
}
func (v itemView) labelClasses() string {
	return templ.Classes(v.names["label"], templ.KV(v.Prefix+"-item-required", v.Required), templ.KV(v.Prefix+"-item-required-mark-"+v.mark, v.mark == "optional" || v.mark == "hidden"), templ.KV(v.Prefix+"-item-no-colon", !v.colon)).String()
}
func colFor(p *grid.ColProps, id string) grid.ColProps {
	var col grid.ColProps
	if p != nil {
		col = *p
	}
	if col.ID == "" && col.Ref.ID() == "" {
		col.ID = id
	}
	return col
}

// An explicit null label reserves the inherited label's space. An omitted
// label or an Item with its own grid declaration does not.
func offsetForLabel(wrapper *grid.ColProps, label *grid.ColProps) {
	apply := func(span any, offset *any) {
		if *offset != nil || span == nil {
			return
		}
		n, err := strconv.ParseFloat(fmt.Sprint(span), 64)
		if err == nil && n < 24 {
			*offset = span
		}
	}
	apply(label.Span, &wrapper.Offset)
	dest := breakpoints(wrapper)
	for i, f := range breakpoints(label) {
		l, ok := (*f).(grid.ColSize)
		if !ok {
			continue
		}
		w, _ := (*dest[i]).(grid.ColSize)
		apply(l.Span, &w.Offset)
		if w.Offset != nil {
			*dest[i] = w
		}
	}
}

var trailingColon = regexp.MustCompile(`[:：][\s\p{Zs}]*$`)

func (v *itemView) resolveLayout(ctx context.Context, parent formPresentation, p ItemProps, nested, contentOnly bool) error {
	if p.Colon.IsNull() {
		return fmt.Errorf("form: Item Colon must be a boolean")
	}
	align := p.LabelAlign
	if align == "" {
		align = parent.align
	}
	if align != "" && align != "left" && align != "right" && align != "start" && align != "end" {
		return fmt.Errorf("form: invalid Item label alignment")
	}
	v.names = parent.state.ClassNames
	v.styles = parent.styles
	v.colon = p.Colon.Or(parent.colon)
	v.mark = parent.mark
	switch target := p.HTMLFor.(type) {
	case nil:
	case string:
		v.explicitFor = true
		v.htmlFor = target
	case option.Value[string]:
		v.htmlFor, v.explicitFor = target.Get()
		v.omitFor = target.IsNull()
	default:
		return fmt.Errorf("form: HTMLFor requires an ID or a nullable string option")
	}
	if v.NoStyle || contentOnly {
		return nil
	}
	label, wrapper := p.LabelCol, p.WrapperCol
	if !nested {
		if label == nil {
			label = parent.label
		}
		if wrapper == nil {
			wrapper = parent.wrapper
		}
	}
	v.labelCol = colFor(label, v.ID+"-label-column")
	v.wrapperCol = colFor(wrapper, v.ID+"-control-column")
	if !nested && p.LabelContent.Kind() == "null" && p.LabelCol == nil && p.WrapperCol == nil && parent.label != nil {
		offsetForLabel(&v.wrapperCol, parent.label)
	}
	base := v.Prefix + "-item-label"
	v.labelCol.Class = templ.Classes(base, templ.KV(base+"-start "+base+"-left", align == "left" || align == "start"), v.labelCol.Class, templ.KV(base+"-wrap", parent.wrap)).String()
	v.wrapperCol.Class = templ.Classes(v.Prefix+"-item-control", v.wrapperCol.Class).String()
	if v.styles {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		v.semanticState, err = parent.register(scope, v.ID, false)
		if err != nil {
			return err
		}
		v.styles = v.semanticState != ""
	}
	if v.Label == "" && v.LabelNode == nil {
		return nil
	}
	body := v.LabelNode
	if body == nil {
		text := v.Label
		if v.colon && v.Layout != "vertical" {
			text = trailingColon.ReplaceAllString(text, "")
		}
		body = templ.Raw(templ.EscapeString(text))
	}
	tip, err := v.tooltipNode(p.Tooltip, parent.tooltip)
	if err != nil {
		return err
	}
	if tip != nil {
		body = render.Group(body, tip)
	}
	if parent.markRender != nil {
		origin := body
		consumed := false
		body = parent.markRender(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if consumed {
				return fmt.Errorf("form: RequiredMark may render its label only once")
			}
			consumed = true
			return origin.Render(ctx, w)
		}), v.Required)
		if body == nil {
			return fmt.Errorf("form: RequiredMark returned a nil component")
		}
	} else if v.mark == "optional" && !v.Required {
		l, err := configuration.CurrentLocale(ctx)
		if err != nil {
			return err
		}
		text, err := l.Text("Form", "optional")
		if err != nil {
			return err
		}
		body = render.Group(body, optionalLabel(v.Prefix, text))
	}
	v.labelBody = body
	return nil
}

func (v itemView) tooltipNode(raw any, defaults *TooltipConfig) (templ.Component, error) {
	if raw == nil {
		return nil, nil
	}
	var p tooltip.Props
	local := TooltipConfig{}
	switch t := raw.(type) {
	case string:
		local.Title = content.Text(t)
	case content.Node:
		if !t.Renderable() {
			return nil, nil
		}
		local.Title = t
	case templ.Component:
		local.Title = content.View(t)
	case tooltip.Props:
		p = t
		p.TriggerAttrs = maps.Clone(t.TriggerAttrs)
	case TooltipConfig:
		local = t
	case bool:
		if !t {
			return nil, nil
		}
		return nil, fmt.Errorf("form: tooltip requires content")
	default:
		return nil, fmt.Errorf("form: invalid item Tooltip %T", t)
	}
	tip := mergeTip(defaults, &local)
	if !p.Title.IsSet() && !p.Overlay.IsSet() && p.PrepareTitle == nil && p.ContentSource == nil && !p.BindTitle.IsSet() {
		p.Title = tip.Title
	}
	if p.Placement == "" {
		p.Placement = tooltip.Placement(tip.Placement)
	}
	if p.ID == "" && p.Ref.ID() == "" {
		p.ID = v.ID + "-label-tooltip"
	}
	p.TriggerClass = templ.Classes(v.Prefix+"-item-tooltip", p.TriggerClass).String()
	if p.TriggerAttrs == nil {
		p.TriggerAttrs = templ.Attributes{}
	}
	p.TriggerAttrs["tabindex"] = "-1"
	p.TriggerAttrs["data-form-label-tooltip"] = v.FormID
	glyph := icons.Icon("question-circle", nil, icons.Glyph("question-circle", templ.Attributes{"data-icon": "question-circle"}))
	if err := tip.Icon.Validate(); err != nil {
		return nil, err
	}
	if tip.Icon.Renderable() {
		glyph = contents.Render(tip.Icon, nil)
	}
	node := tooltip.New(p, glyph)
	if tip.Options != nil {
		node = config.Provider(config.Props{ID: v.ID + "-tooltip-config", Tooltip: tip.Options}, node)
	}
	return node, nil
}
