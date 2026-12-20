package datepicker

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"maps"
	"slices"
)

// RangeValue is one atomic pair. Each endpoint retains date.Null/date.Undefined.
type RangeValue [2]date.Value

type RangeChange struct {
	Value      *RangeValue `json:"value"`
	DateString value.Value `json:"dateString"`
}
type RangeCalendarChange struct {
	Value      RangeValue  `json:"value"`
	DateString value.Value `json:"dateString"`
	Range      string      `json:"range"`
}
type RangeOk struct {
	Value RangeValue `json:"value"`
}
type RangePanelChange struct {
	Value RangeValue   `json:"value"`
	Mode  [2]PanelMode `json:"mode"`
}
type RangePickerValueChange struct {
	Value  RangeValue   `json:"value"`
	Source string       `json:"source"`
	Range  string       `json:"range"`
	Mode   [2]PanelMode `json:"mode"`
}
type RangeFocus struct {
	Type            string                 `json:"type"`
	TargetID        string                 `json:"targetID"`
	CurrentTargetID string                 `json:"currentTargetID"`
	RelatedTargetID string                 `json:"relatedTargetID"`
	Properties      map[string]value.Value `json:"properties"`
	Range           string                 `json:"range"`
}
type RangeBlur = RangeFocus

type RangeRef struct {
	id       string
	inputIDs [2]string
}

func NewRangeRef(id string) RangeRef { return RangeRef{id: id} }
func (r RangeRef) ID() string        { return r.id }
func (r RangeRef) RootID() string    { return NewRef(r.id).RootID() }

// WithInputIDs returns a copy with independent DOM IDs for the two inputs.
// An empty argument keeps the generated ID for that endpoint.
func (r RangeRef) WithInputIDs(start, end string) RangeRef {
	r.inputIDs = [2]string{start, end}
	return r
}

func (r RangeRef) resolvedIDs(id string) [2]string {
	ids := r.inputIDs
	if ids[0] == "" {
		ids[0] = id + "-start"
	}
	if ids[1] == "" {
		ids[1] = id + "-end"
	}
	return ids
}

func (r RangeRef) InputID(index int) string {
	if index < 0 || index > 1 {
		return ""
	}
	if r.id == "" {
		return r.inputIDs[index]
	}
	return r.resolvedIDs(r.id)[index]
}
func (r RangeRef) Focus(index int, options ...FocusOptions) event.Action {
	if index < 0 || index > 1 {
		return invalidAction{fmt.Errorf("datepicker: range focus index must be 0 or 1")}
	}
	if len(options) > 1 {
		return invalidAction{fmt.Errorf("datepicker: Focus accepts at most one options object")}
	}
	data := map[string]any{"action": "focus", "index": index}
	if len(options) == 1 {
		data["preventScroll"] = options[0].PreventScroll
	}
	return event.NewCommand("datepicker.control", r.RootID(), data)
}
func (r RangeRef) Blur() event.Action { return NewRef(r.id).Blur() }

// RangeTimeOptions preserves the source's per-endpoint default clock.
// DisabledTime expressions additionally receive range and optional from.
type RangeTimeOptions struct {
	Format                                                        string
	ShowHour, ShowMinute, ShowSecond, ShowMillisecond, Use12Hours option.Value[bool]
	HourStep, MinuteStep, SecondStep, MillisecondStep             option.Value[int]
	HideDisabledOptions, ChangeOnScroll                           bool
	DefaultOpenValue                                              RangeValue
	DisabledTime                                                  DisabledTime
}

func (o RangeTimeOptions) common() TimeOptions {
	return TimeOptions{Format: o.Format, ShowHour: o.ShowHour, ShowMinute: o.ShowMinute, ShowSecond: o.ShowSecond, ShowMillisecond: o.ShowMillisecond, Use12Hours: o.Use12Hours, HourStep: o.HourStep, MinuteStep: o.MinuteStep, SecondStep: o.SecondStep, MillisecondStep: o.MillisecondStep, HideDisabledOptions: o.HideDisabledOptions, ChangeOnScroll: o.ChangeOnScroll, DisabledTime: o.DisabledTime}
}

type RangeProps struct {
	// RenderMode selects where the date grid is built.
	RenderMode                      rendering.Mode
	ID, PrefixCls, Class, RootClass string
	Ref                             RangeRef
	Key                             key.Value
	Value, DefaultValue             option.Value[*RangeValue]
	Bind                            state.Binding[*RangeValue]
	ValueKind                       date.Kind
	ValueZone                       string
	ValueOffsetSeconds              option.Value[int]
	PickerValue, DefaultPickerValue option.Value[*RangeValue]
	BindPickerValue                 state.Binding[*RangeValue]
	// Picker 指定区间的最终选择粒度，Mode 保留两个临时面板层级。
	Picker           PanelMode
	Mode             option.Value[[2]PanelMode]
	BindMode         state.Binding[[2]PanelMode]
	Open             option.Value[bool]
	DefaultOpen      bool
	BindOpen         state.Binding[bool]
	Now              date.Value
	Clock            ClockPolicy
	Format           any
	Components       Components
	Presets          []RangePreset
	MinDate, MaxDate date.Value
	DisabledDate     expr.Expression
	// Disabled accepts bool, option.Value[bool], or [2]bool.
	Disabled                                                  any
	DisabledWhen                                              state.Condition
	AllowEmpty                                                [2]bool
	Order                                                     option.Value[bool]
	Size                                                      config.Size
	BindSize, BindPlacement                                   state.Binding[string]
	Status                                                    string
	HasStatus                                                 bool // An explicit empty Status suppresses the Form.Item status.
	Variant                                                   config.Variant
	Bordered                                                  option.Value[bool]
	InputReadOnly, PreserveInvalidOnBlur, AutoFocus, Required bool
	NeedConfirm                                               option.Value[bool]
	// ShowTime accepts bool, RangeTimeOptions or *RangeTimeOptions.
	ShowTime  any
	TimeCells []TimeCell
	// PreviewValue defaults to hover preview. Explicit false keeps the typed value.
	PreviewValue option.Value[bool]
	// ShowWeek controls the week number column independently of the selection mode.
	ShowWeek                                                      option.Value[bool]
	PrevIcon, NextIcon, SuperPrevIcon, SuperNextIcon              content.Node
	ShowNow                                                       option.Value[bool]
	Placeholder                                                   option.Value[[2]string]
	Name                                                          [2]string
	AutoComplete                                                  string
	Attrs                                                         [2]templ.Attributes
	AllowClear                                                    any
	Prefix, Suffix, SuffixIcon, ClearIcon, Separator, ExtraFooter content.Node
	Placement, PopupContainer                                     string
	PopupClassName, DropdownClassName                             string
	PopupStyle                                                    semantic.Style
	Locale                                                        locale.Locale
	Cells                                                         []Cell
	Style                                                         semantic.Style
	ClassNames                                                    semantic.ClassNames
	Styles                                                        semantic.Styles
	ResolveSemantic                                               semantic.Resolver
	OnChange                                                      event.Binding[RangeChange]
	OnCalendarChange                                              event.Binding[RangeCalendarChange]
	OnPanelChange                                                 event.Binding[RangePanelChange]
	OnPickerValueChange                                           event.Binding[RangePickerValueChange]
	OnOpenChange                                                  event.Binding[OpenChange]
	OnOk                                                          event.Binding[RangeOk]
	OnClear                                                       event.Binding[Clear]
	OnFocus                                                       event.Binding[RangeFocus]
	OnBlur                                                        event.Binding[RangeBlur]
}
type rangeState struct {
	props        RangeProps
	values       *RangeValue
	pickerValues RangeValue
	modes        [2]PanelMode
	defaultOpen  RangeValue
	renderer     *rangeRendererState
}

func cloneRange(p RangeProps) RangeProps {
	p.Style = maps.Clone(p.Style)
	p.PopupStyle = maps.Clone(p.PopupStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	if p.Styles != nil {
		p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	}
	p.Cells = slices.Clone(p.Cells)
	p.TimeCells = slices.Clone(p.TimeCells)
	for i := range p.Attrs {
		p.Attrs[i] = maps.Clone(p.Attrs[i])
	}
	for _, v := range []*option.Value[*RangeValue]{&p.Value, &p.DefaultValue, &p.PickerValue, &p.DefaultPickerValue} {
		if pair, ok := v.Get(); ok && pair != nil {
			copy := *pair
			*v = option.Some(&copy)
		}
	}
	p.Format = cloneFormat(p.Format)
	p.Presets = slices.Clone(p.Presets)
	if t, ok := p.ShowTime.(*RangeTimeOptions); ok && t != nil {
		copy := *t
		p.ShowTime = &copy
	}
	return p
}
func rangeProps(p RangeProps) Props {
	p = cloneRange(p)
	out := Props{RenderMode: p.RenderMode, ID: p.ID, Ref: NewRef(p.Ref.ID()), PrefixCls: p.PrefixCls, Class: p.Class, RootClass: p.RootClass, Key: p.Key, ValueKind: p.ValueKind, ValueZone: p.ValueZone, ValueOffsetSeconds: p.ValueOffsetSeconds, Picker: p.Picker, Open: p.Open, DefaultOpen: p.DefaultOpen, BindOpen: p.BindOpen, Now: p.Now, Clock: p.Clock, Format: p.Format, MinDate: p.MinDate, MaxDate: p.MaxDate, DisabledDate: p.DisabledDate, DisabledWhen: p.DisabledWhen, Size: p.Size, Status: p.Status, HasStatus: p.HasStatus, Variant: p.Variant, Bordered: p.Bordered, InputReadOnly: p.InputReadOnly, PreserveInvalidOnBlur: p.PreserveInvalidOnBlur, AutoFocus: p.AutoFocus, Required: p.Required, NeedConfirm: p.NeedConfirm, PreviewValue: p.PreviewValue, ShowWeek: p.ShowWeek, PrevIcon: p.PrevIcon, NextIcon: p.NextIcon, SuperPrevIcon: p.SuperPrevIcon, SuperNextIcon: p.SuperNextIcon, ShowNow: p.ShowNow, AutoComplete: p.AutoComplete, AllowClear: p.AllowClear, Prefix: p.Prefix, Suffix: p.Suffix, SuffixIcon: p.SuffixIcon, ClearIcon: p.ClearIcon, ExtraFooter: p.ExtraFooter, Placement: p.Placement, PopupContainer: p.PopupContainer, PopupClassName: p.PopupClassName, DropdownClassName: p.DropdownClassName, PopupStyle: p.PopupStyle, Locale: p.Locale, Cells: p.Cells, TimeCells: p.TimeCells, Style: p.Style, ClassNames: p.ClassNames, Styles: p.Styles, ResolveSemantic: p.ResolveSemantic, OnOpenChange: p.OnOpenChange, OnClear: p.OnClear, rangeState: &rangeState{props: p}}
	out.BindSize, out.BindPlacement = p.BindSize, p.BindPlacement
	out.Components = p.Components
	if p.ResolveSemantic != nil {
		out.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			if raw, ok := info.Props.(Props); ok {
				return p.ResolveSemantic(semantic.Info{Props: semanticProps(raw, raw)})
			}
			return p.ResolveSemantic(info)
		}
	}
	switch t := p.ShowTime.(type) {
	case RangeTimeOptions:
		out.ShowTime = t.common()
		out.rangeState.defaultOpen = t.DefaultOpenValue
	case *RangeTimeOptions:
		if t != nil {
			out.ShowTime = t.common()
			out.rangeState.defaultOpen = t.DefaultOpenValue
		}
	default:
		out.ShowTime = p.ShowTime
	}
	return out
}
func Range(p RangeProps) templ.Component { return New(rangeProps(p)) }
func nullableRange(v option.Value[*RangeValue]) (option.Value[*RangeValue], error) {
	if v.IsNull() {
		return option.Some((*RangeValue)(nil)), nil
	}
	if p, ok := v.Get(); ok && p == nil {
		return v, fmt.Errorf("datepicker: Some(nil) is ambiguous; use option.Null for an empty range")
	}
	return v, nil
}
func rangeSource(ctx context.Context, p RangeProps) (*RangeValue, bool, *protocol.ValueBinding, error) {
	v, e := nullableRange(p.Value)
	if e != nil {
		return nil, false, nil, e
	}
	d, e := nullableRange(p.DefaultValue)
	if e != nil {
		return nil, false, nil, e
	}
	return control.Resolve(ctx, v, d, p.Bind, (*RangeValue)(nil))
}

func rangeDisabled(raw any) ([2]bool, error) {
	switch v := raw.(type) {
	case nil:
		return [2]bool{}, nil
	case bool:
		return [2]bool{v, v}, nil
	case [2]bool:
		return v, nil
	case option.Value[bool]:
		if v.IsNull() {
			return [2]bool{}, fmt.Errorf("datepicker: Disabled cannot be null")
		}
		b := v.Or(false)
		return [2]bool{b, b}, nil
	default:
		return [2]bool{}, fmt.Errorf("datepicker: range Disabled requires bool or [2]bool")
	}
}
func validRangePair(pair *RangeValue) error {
	if pair == nil {
		return nil
	}
	for _, v := range pair {
		if e := accepted(v, true); e != nil {
			return e
		}
	}
	return nil
}
func hasRangeValue(pair *RangeValue) bool {
	return pair != nil && (pair[0].IsValid() || pair[1].IsValid())
}

func rangeRepresentation(p Props, pair *RangeValue, request *rendererRequest) (date.Kind, *int, error) {
	values := []date.Value{}
	if pair != nil {
		for _, v := range pair {
			if v.IsValid() {
				values = append(values, v)
			}
		}
	}
	return multipleRepresentation(p, values, request)
}
func rangeSources(ctx context.Context, p Props, now date.Value) (valueSources, error) {
	var out valueSources
	rp := p.rangeState.props
	values, controlled, binding, e := rangeSource(ctx, rp)
	if e != nil {
		return out, e
	}
	if e = validRangePair(values); e != nil {
		return out, e
	}
	out.RangeValues, out.ValueControlled, out.ValueBinding = values, controlled, binding
	out.Value = date.Null()
	if values != nil {
		for _, v := range values {
			if v.IsValid() {
				out.Value = v
				break
			}
		}
	}
	ctx = control.WithoutField(ctx)
	cursor, e := nullableRange(rp.PickerValue)
	if e != nil {
		return out, e
	}
	def, e := nullableRange(rp.DefaultPickerValue)
	if e != nil {
		return out, e
	}
	initial := def.Or(nil)
	picker, ctrl, b, e := control.Resolve(ctx, cursor, option.Value[*RangeValue]{}, rp.BindPickerValue, initial)
	if e != nil {
		return out, e
	}
	if e = validRangePair(picker); e != nil {
		return out, e
	}
	for i := range 2 {
		v := date.Undefined()
		if picker != nil {
			v = picker[i]
		}
		if !v.IsValid() && values != nil {
			v = values[i]
		}
		if !v.IsValid() {
			out.clockCursors[i] = !ctrl && b == nil
			v = now
		}
		out.RangePickerValues[i] = v
	}
	out.PickerValue, out.PickerControlled, out.PickerBinding = out.RangePickerValues[0], ctrl, b
	granularity, e := resolvedPicker(p)
	if e != nil {
		return out, e
	}
	initialModes := [2]PanelMode{granularity, granularity}
	out.RangeModes, out.ModeControlled, out.ModeBinding, e = control.Resolve(ctx, rp.Mode, option.Value[[2]PanelMode]{}, rp.BindMode, initialModes)
	if e != nil {
		return out, e
	}
	for _, m := range out.RangeModes {
		if !validPanelMode(m, p.timePicker) {
			return out, fmt.Errorf("datepicker: invalid range panel mode")
		}
	}

	out.Mode = out.RangeModes[0]
	out.Open, out.OpenControlled, out.OpenBinding, e = control.Resolve(ctx, rp.Open, option.Value[bool]{}, rp.BindOpen, rp.DefaultOpen)
	return out, e
}

func rangeBindings(ctx context.Context, p RangeProps) (map[string]*protocol.Binding, error) {
	result := map[string]*protocol.Binding{}
	fields := map[string]func() (*protocol.Binding, error){
		"onChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnChange) }, "onCalendarChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnCalendarChange) }, "onPanelChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnPanelChange) }, "onPickerValueChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnPickerValueChange) }, "onOk": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnOk) }, "onFocus": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnFocus) }, "onBlur": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnBlur) }}
	for name, read := range fields {
		b, e := read()
		if e != nil {
			return nil, e
		}
		result[name] = b
	}
	return result, nil
}
func rangeWire(ctx context.Context, wire map[string]any, p Props, v valueSources, id string, language protocol.LocaleSpec) error {
	r := p.rangeState
	rp := r.props
	for _, name := range []string{"value", "values", "mode", "pickerValue", "defaultPickerValue"} {
		delete(wire, name)
	}
	wire["range"] = true
	wire["rangeValues"] = v.RangeValues
	wire["rangePickerValues"] = v.RangePickerValues
	wire["rangeModes"] = v.RangeModes
	active := 0
	if p.renderer != nil && p.renderer.request != nil {
		active = *p.renderer.request.ActiveIndex
	}
	if active < 0 || active > 1 {
		return fmt.Errorf("datepicker: range active index must be 0 or 1")
	}
	if p.renderer != nil && p.renderer.request != nil {
		wire["rangeRenderContext"] = p.renderer.request.RenderContext
	}
	wire["activeIndex"] = active
	wire["rangeInputIds"] = rp.Ref.resolvedIDs(id)
	disabled, e := rangeDisabled(rp.Disabled)
	if e != nil {
		return e
	}
	wire["disabledPair"] = disabled
	wire["disabled"] = disabled[0] && disabled[1]
	wire["allowEmpty"] = rp.AllowEmpty
	if rp.Order.IsNull() {
		return fmt.Errorf("datepicker: Order cannot be null")
	}
	wire["order"] = rp.Order.Or(true)
	if rp.DefaultPickerValue.IsSet() {
		pair, e := nullableRange(rp.DefaultPickerValue)
		if e != nil {
			return e
		}
		wire["rangeDefaultPickerValues"] = pair.Or(nil)
	}
	if (p.timePicker || p.showTime != nil) && (!r.defaultOpen[0].IsUndefined() || !r.defaultOpen[1].IsUndefined()) {
		if e = validRangePair(&r.defaultOpen); e != nil {
			return e
		}
		for _, v := range r.defaultOpen {
			if v.Kind() == date.KindDateOnly {
				return fmt.Errorf("datepicker: range DefaultOpenValue requires a clock")
			}
		}
		wire["rangeDefaultOpenValues"] = r.defaultOpen
	}
	placeholder, ok := rp.Placeholder.Get()
	if rp.Placeholder.IsNull() {
		return fmt.Errorf("datepicker: range Placeholder cannot be null")
	}
	if !ok {
		picker, e := resolvedPicker(p)
		if e != nil {
			return e
		}
		if e = run(ctx, "resolveRangePlaceholder", map[string]any{"locale": language, "picker": picker}, &placeholder); e != nil {
			return e
		}
	}
	wire["rangePlaceholders"] = placeholder
	bindings, e := rangeBindings(ctx, rp)
	if e != nil {
		return e
	}
	for name, b := range bindings {
		if b != nil {
			wire[name] = b
		}
	}
	r.values = v.RangeValues
	r.pickerValues = v.RangePickerValues
	r.modes = v.RangeModes
	return nil
}

func rangePart(p Props) string {
	if p.rangeState == nil {
		return ""
	}
	if p.renderer != nil && p.renderer.request != nil && p.renderer.request.ActiveIndex != nil && *p.renderer.request.ActiveIndex == 1 {
		return "end"
	}
	return "start"
}

func validateRangeRenderContext(value *protocol.DatePickerRangeRenderContext) error {
	if value == nil || value.TriggeredFields == nil || len(value.TriggeredFields) > 2 {
		return fmt.Errorf("datepicker: invalid range renderer context")
	}
	seen := map[float64]bool{}
	for _, field := range value.TriggeredFields {
		if (field.Index != 0 && field.Index != 1) || seen[field.Index] {
			return fmt.Errorf("datepicker: invalid range renderer frontier")
		}
		seen[field.Index] = true
	}
	return nil
}

func rangeSemanticProps(p Props, raw Props) RangeProps {
	q := cloneRange(p.rangeState.props)
	q.Size, q.Variant, q.Class, q.RootClass = raw.Size, raw.Variant, raw.Class, raw.RootClass
	q.Picker = raw.Picker
	q.Style, q.Styles, q.ClassNames = raw.Style, raw.Styles, raw.ClassNames
	if raw.Disabled.Or(false) {
		q.Disabled = [2]bool{true, true}
	}
	q.Open = raw.Open
	if p.rangeState.values != nil {
		v := *p.rangeState.values
		q.Value = option.Some(&v)
	} else {
		q.Value = option.Null[*RangeValue]()
	}
	modes := p.rangeState.modes
	if m, ok := raw.Mode.Get(); ok {
		index := 0
		if p.renderer != nil && p.renderer.request != nil && p.renderer.request.ActiveIndex != nil {
			index = *p.renderer.request.ActiveIndex
		}
		modes[index] = m
	}
	q.Mode = option.Some(modes)
	return q
}
