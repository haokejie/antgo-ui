// Package timepicker provides the time entry of the shared single picker.
package timepicker

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/pickerfamily"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"net/http"
	"slices"
)

type Ref = datepicker.Ref

func NewRef(id string) Ref    { return datepicker.NewRef(id) }
func Styles() templ.Component { return datepicker.Styles() }

type FocusOptions = datepicker.FocusOptions
type ClearOptions = datepicker.ClearOptions
type ClockDomain = date.ClockDomain
type ClockPolicy = date.ClockPolicy

const (
	ClockBrowser     = date.ClockBrowser
	ClockZone        = date.ClockZone
	ClockUTC         = date.ClockUTC
	ClockFixedOffset = date.ClockFixedOffset
	ClockSnapshot    = date.ClockSnapshot
)

type Change = datepicker.Change
type CalendarChange = datepicker.CalendarChange
type Select = pickerfamily.Select
type PanelChange = datepicker.PanelChange
type PickerValueChange = datepicker.PickerValueChange
type OpenChange = datepicker.OpenChange
type Ok = datepicker.Ok
type Clear = datepicker.Clear
type Focus = datepicker.Focus
type Blur = datepicker.Blur
type Role = datepicker.Role

func ContentRole(ctx context.Context) Role { return datepicker.ContentRole(ctx) }

type TimeUnit = datepicker.TimeUnit

const (
	Hour        = datepicker.Hour
	Minute      = datepicker.Minute
	Second      = datepicker.Second
	Millisecond = datepicker.Millisecond
	Meridiem    = datepicker.Meridiem
)

type Components = datepicker.Components
type TimeCell = datepicker.TimeCell
type TimeCellInfo = datepicker.TimeCellInfo
type DisabledTime = datepicker.DisabledTime
type TimeOptions = datepicker.TimeOptions

type Props struct {
	Components                      Components
	ID, PrefixCls, Class, RootClass string
	Ref                             Ref
	Key                             key.Value
	Value, DefaultValue             date.Value
	ValueKind                       date.Kind
	ValueZone                       string
	ValueOffsetSeconds              option.Value[int]
	Bind                            state.Binding[date.Value]
	PickerValue, DefaultPickerValue date.Value
	BindPickerValue                 state.Binding[date.Value]
	Open                            option.Value[bool]
	DefaultOpen                     bool
	BindOpen                        state.Binding[bool]
	Now                             date.Value
	Clock                           ClockPolicy
	// Format accepts a string or []string. The first format is displayed; all parse strictly.
	Format                                                    any
	Disabled                                                  option.Value[bool]
	DisabledWhen                                              state.Condition
	Size                                                      config.Size
	Status                                                    string
	HasStatus                                                 bool // An explicit empty Status suppresses the Form.Item status.
	Variant                                                   config.Variant
	Bordered                                                  option.Value[bool]
	InputReadOnly, PreserveInvalidOnBlur, AutoFocus, Required bool
	NeedConfirm                                               option.Value[bool]
	// PreviewValue defaults to hover preview. Explicit false keeps the typed value.
	PreviewValue                                       option.Value[bool]
	ShowNow                                            option.Value[bool]
	Placeholder, Name, AutoComplete                    string
	Attrs                                              templ.Attributes
	AllowClear                                         any
	Prefix, Suffix, SuffixIcon, ClearIcon, ExtraFooter content.Node
	Placement, PopupContainer                          string
	PopupClassName, DropdownClassName                  string
	PopupStyle                                         semantic.Style
	Locale                                             locale.Locale
	Style                                              semantic.Style
	ClassNames                                         semantic.ClassNames
	Styles                                             semantic.Styles
	ResolveSemantic                                    semantic.Resolver
	OnChange                                           event.Binding[Change]
	OnCalendarChange                                   event.Binding[CalendarChange]
	// Deprecated: use OnCalendarChange for the draft value and formatted text.
	OnSelect event.Binding[Select]
	// Deprecated: use ExtraFooter.
	Addon                                                         content.Node
	OnPanelChange                                                 event.Binding[PanelChange]
	OnPickerValueChange                                           event.Binding[PickerValueChange]
	OnOpenChange                                                  event.Binding[OpenChange]
	OnOk                                                          event.Binding[Ok]
	OnClear                                                       event.Binding[Clear]
	OnFocus                                                       event.Binding[Focus]
	OnBlur                                                        event.Binding[Blur]
	Cells                                                         []TimeCell
	ShowHour, ShowMinute, ShowSecond, ShowMillisecond, Use12Hours option.Value[bool]
	HourStep, MinuteStep, SecondStep, MillisecondStep             option.Value[int]
	HideDisabledOptions, ChangeOnScroll                           bool
	DefaultOpenValue                                              date.Value
	DisabledTime                                                  DisabledTime
}

func convert(p Props) (datepicker.Props, pickerfamily.Frame) {
	p.Style = maps.Clone(p.Style)
	p.PopupStyle = maps.Clone(p.PopupStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Attrs = maps.Clone(p.Attrs)
	p.Cells = slices.Clone(p.Cells)
	if fs, ok := p.Format.([]string); ok {
		p.Format = slices.Clone(fs)
	}
	out := datepicker.Props{ID: p.ID,
		PrefixCls:          p.PrefixCls,
		Class:              p.Class,
		RootClass:          p.RootClass,
		Ref:                p.Ref,
		Key:                p.Key,
		Value:              p.Value,
		DefaultValue:       p.DefaultValue,
		ValueKind:          p.ValueKind,
		ValueZone:          p.ValueZone,
		ValueOffsetSeconds: p.ValueOffsetSeconds,
		Bind:               p.Bind,
		PickerValue:        p.PickerValue,
		DefaultPickerValue: p.DefaultPickerValue,
		BindPickerValue:    p.BindPickerValue,
		Open:               p.Open,
		DefaultOpen:        p.DefaultOpen,
		BindOpen:           p.BindOpen,
		Now:                p.Now,
		Clock:              p.Clock,
		Format:             p.Format,
		Components:         p.Components,
		Disabled:           p.Disabled,
		DisabledWhen:       p.DisabledWhen,
		Size:               p.Size,
		Status:             p.Status, HasStatus: p.HasStatus,
		Variant:               p.Variant,
		Bordered:              p.Bordered,
		InputReadOnly:         p.InputReadOnly,
		PreserveInvalidOnBlur: p.PreserveInvalidOnBlur,
		AutoFocus:             p.AutoFocus,
		Required:              p.Required,
		NeedConfirm:           p.NeedConfirm,
		PreviewValue:          p.PreviewValue,
		ShowNow:               p.ShowNow,
		Placeholder:           p.Placeholder,
		Name:                  p.Name,
		AutoComplete:          p.AutoComplete,
		Attrs:                 p.Attrs,
		AllowClear:            p.AllowClear,
		Prefix:                p.Prefix,
		Suffix:                p.Suffix,
		SuffixIcon:            p.SuffixIcon,
		ClearIcon:             p.ClearIcon,
		ExtraFooter:           p.ExtraFooter,
		Placement:             p.Placement,
		PopupContainer:        p.PopupContainer,
		PopupClassName:        p.PopupClassName,
		DropdownClassName:     p.DropdownClassName,
		PopupStyle:            p.PopupStyle,
		Locale:                p.Locale,
		Style:                 p.Style,
		ClassNames:            p.ClassNames,
		Styles:                p.Styles,
		ResolveSemantic:       p.ResolveSemantic,
		OnChange:              p.OnChange,
		OnCalendarChange:      p.OnCalendarChange,
		OnPanelChange:         p.OnPanelChange,
		OnPickerValueChange:   p.OnPickerValueChange,
		OnOpenChange:          p.OnOpenChange,
		OnOk:                  p.OnOk,
		OnClear:               p.OnClear,
		OnFocus:               p.OnFocus,
		OnBlur:                p.OnBlur, TimeCells: p.Cells}
	out.Mode = option.Some(datepicker.Time)
	if !out.ExtraFooter.IsSet() {
		out.ExtraFooter = p.Addon
	}
	frame := pickerfamily.Frame{OnSelect: p.OnSelect, Time: TimeOptions{ShowHour: p.ShowHour, ShowMinute: p.ShowMinute, ShowSecond: p.ShowSecond, ShowMillisecond: p.ShowMillisecond, Use12Hours: p.Use12Hours, HourStep: p.HourStep, MinuteStep: p.MinuteStep, SecondStep: p.SecondStep, MillisecondStep: p.MillisecondStep, HideDisabledOptions: p.HideDisabledOptions, ChangeOnScroll: p.ChangeOnScroll, DefaultOpenValue: p.DefaultOpenValue, DisabledTime: p.DisabledTime}}
	frame.SemanticProps = func(raw any) any {
		q := p
		if v, ok := raw.(datepicker.Props); ok {
			q.Disabled = v.Disabled
			q.Size = v.Size
			q.Variant = v.Variant
			q.Value = v.Value
			q.PickerValue = v.PickerValue
			q.Open = v.Open
			q.ClassNames = maps.Clone(v.ClassNames)
			q.Styles = semantic.Clone(semantic.Slots{Styles: v.Styles}).Styles
			q.Style = maps.Clone(v.Style)
		}
		return q
	}
	if p.ResolveSemantic != nil {
		out.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			return p.ResolveSemantic(semantic.Info{Props: frame.SemanticProps(info.Props)})
		}
	}
	return out, frame
}
func New(p Props) templ.Component {
	child, frame := convert(p)
	component := datepicker.New(child)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return component.Render(pickerfamily.With(ctx, frame), w)
	})
}

type RendererConfig struct {
	Version           string
	CellRender        func(context.Context, value.Value, TimeCellInfo) (content.Node, error)
	PanelRender       func(context.Context, datepicker.PanelInfo) (templ.Component, error)
	RenderExtraFooter func(context.Context, datepicker.PanelMode) (content.Node, error)
	// Deprecated: use RenderExtraFooter.
	Addon func(context.Context) (content.Node, error)
}
type Renderer struct {
	inner *datepicker.Renderer
	frame pickerfamily.Frame
}

func NewRenderer(path string, p Props, c RendererConfig) (*Renderer, error) {
	child, frame := convert(p)
	if c.RenderExtraFooter == nil && !p.ExtraFooter.IsSet() && c.Addon != nil {
		c.RenderExtraFooter = func(ctx context.Context, _ datepicker.PanelMode) (content.Node, error) { return c.Addon(ctx) }
	}
	inner, e := datepicker.NewRenderer(path, child, datepicker.RendererConfig{Version: c.Version, TimeCellRender: c.CellRender, PanelRender: c.PanelRender, RenderExtraFooter: c.RenderExtraFooter})
	if e != nil {
		return nil, e
	}
	return &Renderer{inner, frame}, nil
}
func (r *Renderer) Path() string { return r.inner.Path() }
func (r *Renderer) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.inner.ServeHTTP(w, req.WithContext(pickerfamily.With(req.Context(), r.frame)))
}
func (r *Renderer) TimePicker() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return r.inner.DatePicker().Render(pickerfamily.With(ctx, r.frame), w)
	})
}
