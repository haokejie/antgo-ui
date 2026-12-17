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
	"net/http"
)

type RangeValue = datepicker.RangeValue
type RangeRef = datepicker.RangeRef

func NewRangeRef(id string) RangeRef { return datepicker.NewRangeRef(id) }

type RangeChange = datepicker.RangeChange
type RangeCalendarChange = datepicker.RangeCalendarChange
type RangePanelChange = datepicker.RangePanelChange
type RangePickerValueChange = datepicker.RangePickerValueChange
type RangeOk = datepicker.RangeOk
type RangeFocus = datepicker.RangeFocus
type RangeBlur = datepicker.RangeBlur
type RangeTimeOptions = datepicker.RangeTimeOptions

type RangeProps struct {
	Components                                                    Components
	ID, PrefixCls, Class, RootClass                               string
	PickerValue, DefaultPickerValue                               option.Value[*datepicker.RangeValue]
	InputReadOnly, PreserveInvalidOnBlur, AutoFocus, Required     bool
	Prefix, Suffix, SuffixIcon, ClearIcon, Separator, ExtraFooter content.Node
	Ref                                                           datepicker.RangeRef
	Key                                                           key.Value
	Value, DefaultValue                                           option.Value[*datepicker.RangeValue]
	Bind                                                          state.Binding[*datepicker.RangeValue]
	ValueKind                                                     date.Kind
	ValueZone                                                     string
	ValueOffsetSeconds                                            option.Value[int]
	BindPickerValue                                               state.Binding[*datepicker.RangeValue]
	Mode                                                          option.Value[[2]datepicker.PanelMode]
	BindMode                                                      state.Binding[[2]datepicker.PanelMode]
	Open                                                          option.Value[bool]
	DefaultOpen                                                   bool
	BindOpen                                                      state.Binding[bool]
	Now                                                           date.Value
	Clock                                                         ClockPolicy
	Format                                                        any
	MinDate, MaxDate                                              date.Value
	Disabled                                                      any
	DisabledWhen                                                  state.Condition
	AllowEmpty                                                    [2]bool
	Order                                                         option.Value[bool]
	Size                                                          config.Size
	Status                                                        string
	HasStatus                                                     bool // An explicit empty Status suppresses the Form.Item status.
	Variant                                                       config.Variant
	Bordered                                                      option.Value[bool]
	NeedConfirm                                                   option.Value[bool]
	// PreviewValue defaults to hover preview. Explicit false keeps the typed value.
	PreviewValue                                                  option.Value[bool]
	ShowNow                                                       option.Value[bool]
	Placeholder                                                   option.Value[[2]string]
	Name                                                          [2]string
	AutoComplete                                                  string
	Attrs                                                         [2]templ.Attributes
	AllowClear                                                    any
	Placement, PopupContainer                                     string
	PopupClassName, DropdownClassName                             string
	PopupStyle                                                    semantic.Style
	Locale                                                        locale.Locale
	Style                                                         semantic.Style
	ClassNames                                                    semantic.ClassNames
	Styles                                                        semantic.Styles
	ResolveSemantic                                               semantic.Resolver
	OnChange                                                      event.Binding[datepicker.RangeChange]
	OnCalendarChange                                              event.Binding[datepicker.RangeCalendarChange]
	OnPanelChange                                                 event.Binding[datepicker.RangePanelChange]
	OnPickerValueChange                                           event.Binding[datepicker.RangePickerValueChange]
	OnOpenChange                                                  event.Binding[OpenChange]
	OnOk                                                          event.Binding[datepicker.RangeOk]
	OnClear                                                       event.Binding[Clear]
	OnFocus                                                       event.Binding[datepicker.RangeFocus]
	OnBlur                                                        event.Binding[datepicker.RangeBlur]
	Cells                                                         []TimeCell
	ShowHour, ShowMinute, ShowSecond, ShowMillisecond, Use12Hours option.Value[bool]
	HourStep, MinuteStep, SecondStep, MillisecondStep             option.Value[int]
	HideDisabledOptions, ChangeOnScroll                           bool
	DefaultOpenValue                                              RangeValue
	DisabledTime                                                  DisabledTime
}

func convertRange(p RangeProps) (datepicker.RangeProps, pickerfamily.Frame) {
	q := datepicker.RangeProps{Components: p.Components, ID: p.ID, PrefixCls: p.PrefixCls, Class: p.Class, RootClass: p.RootClass, PickerValue: p.PickerValue, DefaultPickerValue: p.DefaultPickerValue, InputReadOnly: p.InputReadOnly, PreserveInvalidOnBlur: p.PreserveInvalidOnBlur, AutoFocus: p.AutoFocus, Required: p.Required, Prefix: p.Prefix, Suffix: p.Suffix, SuffixIcon: p.SuffixIcon, ClearIcon: p.ClearIcon, Separator: p.Separator, ExtraFooter: p.ExtraFooter, Ref: p.Ref, Key: p.Key, Value: p.Value, DefaultValue: p.DefaultValue, Bind: p.Bind, ValueKind: p.ValueKind, ValueZone: p.ValueZone, ValueOffsetSeconds: p.ValueOffsetSeconds, BindPickerValue: p.BindPickerValue, Mode: p.Mode, BindMode: p.BindMode, Open: p.Open, DefaultOpen: p.DefaultOpen, BindOpen: p.BindOpen, Now: p.Now, Clock: p.Clock, Format: p.Format, MinDate: p.MinDate, MaxDate: p.MaxDate, Disabled: p.Disabled, DisabledWhen: p.DisabledWhen, AllowEmpty: p.AllowEmpty, Order: p.Order, Size: p.Size, Status: p.Status, HasStatus: p.HasStatus, Variant: p.Variant, Bordered: p.Bordered, NeedConfirm: p.NeedConfirm, PreviewValue: p.PreviewValue, ShowNow: p.ShowNow, Placeholder: p.Placeholder, Name: p.Name, AutoComplete: p.AutoComplete, Attrs: p.Attrs, AllowClear: p.AllowClear, Placement: p.Placement, PopupContainer: p.PopupContainer, PopupClassName: p.PopupClassName, DropdownClassName: p.DropdownClassName, PopupStyle: p.PopupStyle, Locale: p.Locale, Style: p.Style, ClassNames: p.ClassNames, Styles: p.Styles, ResolveSemantic: p.ResolveSemantic, OnChange: p.OnChange, OnCalendarChange: p.OnCalendarChange, OnPanelChange: p.OnPanelChange, OnPickerValueChange: p.OnPickerValueChange, OnOpenChange: p.OnOpenChange, OnOk: p.OnOk, OnClear: p.OnClear, OnFocus: p.OnFocus, OnBlur: p.OnBlur, TimeCells: p.Cells}
	frame := pickerfamily.Frame{Time: datepicker.RangeTimeOptions{ShowHour: p.ShowHour, ShowMinute: p.ShowMinute, ShowSecond: p.ShowSecond, ShowMillisecond: p.ShowMillisecond, Use12Hours: p.Use12Hours, HourStep: p.HourStep, MinuteStep: p.MinuteStep, SecondStep: p.SecondStep, MillisecondStep: p.MillisecondStep, HideDisabledOptions: p.HideDisabledOptions, ChangeOnScroll: p.ChangeOnScroll, DefaultOpenValue: p.DefaultOpenValue, DisabledTime: p.DisabledTime}, SemanticProps: func(raw any) any {
		q := p
		if value, ok := raw.(datepicker.RangeProps); ok {
			q.Value = value.Value
			q.Mode = value.Mode
			q.Disabled = value.Disabled
			q.Open = value.Open
			q.Size = value.Size
			q.Variant = value.Variant
			q.Style = value.Style
			q.Styles = value.Styles
			q.ClassNames = value.ClassNames
		}
		return q
	}}
	return q, frame
}
func Range(p RangeProps) templ.Component {
	q, frame := convertRange(p)
	child := datepicker.Range(q)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { return child.Render(pickerfamily.With(ctx, frame), w) })
}

type RangeRendererConfig struct {
	Version           string
	CellRender        func(context.Context, value.Value, TimeCellInfo) (content.Node, error)
	PanelRender       func(context.Context, datepicker.PanelInfo) (templ.Component, error)
	RenderExtraFooter func(context.Context, datepicker.PanelMode) (content.Node, error)
}
type RangeRenderer struct {
	inner *datepicker.RangeRenderer
	frame pickerfamily.Frame
}

func NewRangeRenderer(path string, p RangeProps, c RangeRendererConfig) (*RangeRenderer, error) {
	q, frame := convertRange(p)
	inner, e := datepicker.NewRangeRenderer(path, q, datepicker.RangeRendererConfig{Version: c.Version, TimeCellRender: c.CellRender, PanelRender: c.PanelRender, RenderExtraFooter: c.RenderExtraFooter})
	if e != nil {
		return nil, e
	}
	return &RangeRenderer{inner, frame}, nil
}
func (r *RangeRenderer) Path() string { return r.inner.Path() }
func (r *RangeRenderer) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.inner.ServeHTTP(w, req.WithContext(pickerfamily.With(req.Context(), r.frame)))
}
func (r *RangeRenderer) Range() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return r.inner.Range().Render(pickerfamily.With(ctx, r.frame), w)
	})
}
