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
	"net/http"
	"slices"
)

type MultipleChange struct {
	Value      []date.Value `json:"value"`
	DateString value.Value  `json:"dateString"`
}
type MultipleCalendarChange = MultipleChange
type MultipleOk struct {
	Value []date.Value `json:"value"`
}
type MultipleRef struct{ id string }

func NewMultipleRef(id string) MultipleRef { return MultipleRef{id} }
func (r MultipleRef) RootID() string       { return NewRef(r.id).RootID() }
func (r MultipleRef) Focus(options ...FocusOptions) event.Action {
	return NewRef(r.id).Focus(options...)
}
func (r MultipleRef) Blur() event.Action { return NewRef(r.id).Blur() }

type Tag struct {
	Value   date.Value
	Content content.Node
}
type TagInfo struct {
	Value              date.Value
	Label              string
	Disabled, Closable bool
	Index              int
	owner              string
	origin             templ.Component
}

func (i TagInfo) Close() event.Action {
	return event.NewCommand("datepicker.control", i.owner, map[string]any{"action": "remove", "value": i.Value})
}
func (i TagInfo) Origin() templ.Component { return i.origin }

type MultipleProps struct {
	// RenderMode selects where the date grid is built.
	RenderMode                      rendering.Mode
	Ref                             MultipleRef
	Value, DefaultValue             option.Value[[]date.Value]
	Bind                            state.Binding[[]date.Value]
	Order                           option.Value[bool]
	MaxTagCount                     any
	Tags                            []Tag
	OnChange                        event.Binding[MultipleChange]
	OnCalendarChange                event.Binding[MultipleCalendarChange]
	OnOk                            event.Binding[MultipleOk]
	ID, PrefixCls, Class, RootClass string
	Key                             key.Value
	ValueKind                       date.Kind
	ValueZone                       string
	ValueOffsetSeconds              option.Value[int]
	PickerValue, DefaultPickerValue date.Value
	BindPickerValue                 state.Binding[date.Value]
	// Picker 按原周期规则比较多个日期，仍保留每个原始 date.Value。
	Picker                  PanelMode
	Mode                    option.Value[PanelMode]
	BindMode                state.Binding[PanelMode]
	Open                    option.Value[bool]
	DefaultOpen             bool
	BindOpen                state.Binding[bool]
	Now                     date.Value
	Clock                   ClockPolicy
	Format                  any
	Components              Components
	Presets                 []Preset
	MinDate, MaxDate        date.Value
	DisabledDate            expr.Expression
	Disabled                option.Value[bool]
	DisabledWhen            state.Condition
	Size                    config.Size
	BindSize, BindPlacement state.Binding[string]
	Status                  string
	HasStatus               bool // An explicit empty Status suppresses the Form.Item status.
	Variant                 config.Variant
	Bordered                option.Value[bool]
	AutoFocus               bool
	NeedConfirm             option.Value[bool]
	// PreviewValue defaults to hover preview. Explicit false keeps the typed value.
	PreviewValue option.Value[bool]
	// ShowWeek controls the week number column independently of the selection mode.
	ShowWeek                                           option.Value[bool]
	PrevIcon, NextIcon, SuperPrevIcon, SuperNextIcon   content.Node
	ShowNow                                            option.Value[bool]
	Placeholder                                        string
	AllowClear                                         any
	Prefix, Suffix, SuffixIcon, ClearIcon, ExtraFooter content.Node
	Placement, PopupContainer                          string
	PopupClassName, DropdownClassName                  string
	PopupStyle                                         semantic.Style
	Locale                                             locale.Locale
	Cells                                              []Cell
	Style                                              semantic.Style
	ClassNames                                         semantic.ClassNames
	Styles                                             semantic.Styles
	ResolveSemantic                                    semantic.Resolver
	OnPanelChange                                      event.Binding[PanelChange]
	OnPickerValueChange                                event.Binding[PickerValueChange]
	OnOpenChange                                       event.Binding[OpenChange]
	OnClear                                            event.Binding[Clear]
	OnFocus                                            event.Binding[Focus]
	OnBlur                                             event.Binding[Blur]
}
type multipleState struct {
	props  MultipleProps
	values []date.Value
}

func cloneMultiple(p MultipleProps) MultipleProps {
	p.Tags = slices.Clone(p.Tags)
	p.Style = maps.Clone(p.Style)
	p.PopupStyle = maps.Clone(p.PopupStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	if p.Styles != nil {
		p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	}
	p.Format = cloneFormat(p.Format)
	p.Presets = slices.Clone(p.Presets)
	if v, ok := p.Value.Get(); ok {
		p.Value = option.Some(slices.Clone(v))
	}
	if v, ok := p.DefaultValue.Get(); ok {
		p.DefaultValue = option.Some(slices.Clone(v))
	}
	return p
}
func multipleProps(p MultipleProps) Props {
	p = cloneMultiple(p)
	out := Props{RenderMode: p.RenderMode,
		ID:                 p.ID,
		PrefixCls:          p.PrefixCls,
		Class:              p.Class,
		RootClass:          p.RootClass,
		Key:                p.Key,
		ValueKind:          p.ValueKind,
		ValueZone:          p.ValueZone,
		ValueOffsetSeconds: p.ValueOffsetSeconds,
		PickerValue:        p.PickerValue,
		DefaultPickerValue: p.DefaultPickerValue,
		BindPickerValue:    p.BindPickerValue,
		Picker:             p.Picker,
		Mode:               p.Mode,
		BindMode:           p.BindMode,
		Open:               p.Open,
		DefaultOpen:        p.DefaultOpen,
		BindOpen:           p.BindOpen,
		Now:                p.Now,
		Clock:              p.Clock,
		Format:             p.Format,
		Components:         p.Components,
		Presets:            p.Presets,
		MinDate:            p.MinDate,
		MaxDate:            p.MaxDate,
		DisabledDate:       p.DisabledDate,
		Disabled:           p.Disabled,
		DisabledWhen:       p.DisabledWhen,
		Size:               p.Size,
		BindSize:           p.BindSize,
		BindPlacement:      p.BindPlacement,
		Status:             p.Status, HasStatus: p.HasStatus,
		Variant:             p.Variant,
		Bordered:            p.Bordered,
		AutoFocus:           p.AutoFocus,
		NeedConfirm:         p.NeedConfirm,
		PreviewValue:        p.PreviewValue,
		ShowWeek:            p.ShowWeek,
		PrevIcon:            p.PrevIcon,
		NextIcon:            p.NextIcon,
		SuperPrevIcon:       p.SuperPrevIcon,
		SuperNextIcon:       p.SuperNextIcon,
		ShowNow:             p.ShowNow,
		Placeholder:         p.Placeholder,
		AllowClear:          p.AllowClear,
		Prefix:              p.Prefix,
		Suffix:              p.Suffix,
		SuffixIcon:          p.SuffixIcon,
		ClearIcon:           p.ClearIcon,
		ExtraFooter:         p.ExtraFooter,
		Placement:           p.Placement,
		PopupContainer:      p.PopupContainer,
		PopupClassName:      p.PopupClassName,
		DropdownClassName:   p.DropdownClassName,
		PopupStyle:          p.PopupStyle,
		Locale:              p.Locale,
		Cells:               p.Cells,
		Style:               p.Style,
		ClassNames:          p.ClassNames,
		Styles:              p.Styles,
		ResolveSemantic:     p.ResolveSemantic,
		OnPanelChange:       p.OnPanelChange,
		OnPickerValueChange: p.OnPickerValueChange,
		OnOpenChange:        p.OnOpenChange,
		OnClear:             p.OnClear,
		OnFocus:             p.OnFocus,
		OnBlur:              p.OnBlur,
		multiple:            &multipleState{props: p},
	}
	if p.Ref.id != "" {
		out.Ref = NewRef(p.Ref.id)
	}
	out.semanticProps = func(raw any) any {
		q := cloneMultiple(p)
		if v, ok := raw.(Props); ok {
			q.Disabled = v.Disabled
			q.Size = v.Size
			q.Variant = v.Variant
			q.Picker = v.Picker
			q.Mode = v.Mode
			if v.multiple != nil {
				if v.multiple.values == nil {
					q.Value = option.Null[[]date.Value]()
				} else {
					q.Value = option.Some(slices.Clone(v.multiple.values))
				}
			}
		}
		return q
	}
	if p.ResolveSemantic != nil {
		out.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			return p.ResolveSemantic(semantic.Info{Props: out.semanticProps(info.Props)})
		}
	}
	return out
}
func Multiple(p MultipleProps) templ.Component { return New(multipleProps(p)) }
func nullableValues(v option.Value[[]date.Value]) (option.Value[[]date.Value], error) {
	if v.IsNull() {
		return option.Some([]date.Value(nil)), nil
	}
	if x, ok := v.Get(); ok && x == nil {
		return v, fmt.Errorf("datepicker: Some(nil) is not a value; use Null or an explicit empty array")
	}
	return v, nil
}
func multipleSource(ctx context.Context, p MultipleProps) ([]date.Value, bool, *protocol.ValueBinding, error) {
	value, e := nullableValues(p.Value)
	if e != nil {
		return nil, false, nil, e
	}
	def, e := nullableValues(p.DefaultValue)
	if e != nil {
		return nil, false, nil, e
	}
	return control.Resolve(ctx, value, def, p.Bind, []date.Value{})
}
func multipleBindings(ctx context.Context, p MultipleProps) (map[string]*protocol.Binding, error) {
	result := map[string]*protocol.Binding{}
	change, e := control.Event(ctx, p.OnChange)
	if e != nil {
		return nil, e
	}
	calendar, e := control.Event(ctx, p.OnCalendarChange)
	if e != nil {
		return nil, e
	}
	ok, e := control.Event(ctx, p.OnOk)
	if e != nil {
		return nil, e
	}
	result["onChange"], result["onCalendarChange"], result["onOk"] = change, calendar, ok
	return result, nil
}

func (r Role) Close() event.Action {
	if r.Part != "tag" {
		return invalidAction{fmt.Errorf("datepicker: Close is only available for a tag role")}
	}
	return event.NewCommand("datepicker.control", r.Owner, map[string]any{"action": "remove", "value": r.TagValue})
}
func multipleRepresentation(p Props, values []date.Value, requests ...*rendererRequest) (date.Kind, *int, error) {
	var request *rendererRequest
	if len(requests) > 0 {
		request = requests[0]
	}
	var kind date.Kind
	var offset *int
	var e error
	if request != nil && request.ValueKind != "" {
		policy := Props{ValueKind: date.Kind(request.ValueKind), ValueZone: request.ValueZone}
		if request.ValueOffsetSeconds != nil {
			policy.ValueOffsetSeconds = option.Some(*request.ValueOffsetSeconds)
		}
		kind, offset, e = representation(policy, date.Null())
		if e != nil {
			return "", nil, e
		}
		if p.ValueKind != "" && p.ValueKind != kind {
			return "", nil, fmt.Errorf("datepicker: renderer representation conflicts with explicit kind")
		}
		if p.ValueZone != "" && p.ValueZone != request.ValueZone {
			return "", nil, fmt.Errorf("datepicker: renderer representation conflicts with explicit zone")
		}
		if p.ValueOffsetSeconds.IsSet() {
			explicit, ok := p.ValueOffsetSeconds.Get()
			if !ok || p.ValueKind != date.KindOffsetDateTime || offset == nil || explicit != *offset {
				return "", nil, fmt.Errorf("datepicker: renderer representation conflicts with explicit offset")
			}
		}
	} else {
		reference := date.Null()
		if len(values) > 0 {
			reference = values[0]
		}
		kind, offset, e = representation(p, reference)
		if e != nil {
			return "", nil, e
		}
	}
	for _, v := range values {
		if e = accepted(v, false); e != nil {
			return "", nil, e
		}
		if v.Kind() != kind {
			return "", nil, fmt.Errorf("datepicker: multiple values require one date kind")
		}
		if p.ValueZone != "" {
			zone, ok := v.Zone()
			if !ok || zone != p.ValueZone {
				return "", nil, fmt.Errorf("datepicker: multiple value conflicts with explicit zone")
			}
		}
		if p.ValueOffsetSeconds.IsSet() {
			actual, _ := v.OffsetSeconds()
			if offset == nil || actual != *offset {
				return "", nil, fmt.Errorf("datepicker: multiple offset conflicts with explicit policy")
			}
		}
	}
	return kind, offset, nil
}

type MultipleRendererConfig struct {
	Version           string
	CellRender        func(context.Context, date.Value, CellInfo) (content.Node, error)
	DateRender        DateRender
	MonthCellRender   MonthCellRender
	PanelRender       func(context.Context, PanelInfo) (templ.Component, error)
	RenderExtraFooter func(context.Context, PanelMode) (content.Node, error)
	DisabledDate      func(context.Context, date.Value, PanelMode) (bool, error)
	TagRender         func(context.Context, TagInfo) (content.Node, error)
}
type MultipleRenderer struct{ inner *Renderer }

func NewMultipleRenderer(path string, p MultipleProps, c MultipleRendererConfig) (*MultipleRenderer, error) {
	inner, e := NewRenderer(path, multipleProps(p), RendererConfig{Version: c.Version, CellRender: c.CellRender, DateRender: c.DateRender, MonthCellRender: c.MonthCellRender, PanelRender: c.PanelRender, RenderExtraFooter: c.RenderExtraFooter, DisabledDate: c.DisabledDate})
	if e != nil {
		return nil, e
	}
	inner.source.tagRender = c.TagRender
	return &MultipleRenderer{inner}, nil
}
func (r *MultipleRenderer) Path() string { return r.inner.Path() }
func (r *MultipleRenderer) ServeHTTP(w http.ResponseWriter, request *http.Request) {
	r.inner.ServeHTTP(w, request)
}
func (r *MultipleRenderer) Multiple() templ.Component { return r.inner.DatePicker() }
