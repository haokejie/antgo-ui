// Package datepicker provides a single date input and the shared picker panel.
package datepicker

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type PanelMode string

const (
	Date    PanelMode = "date"
	Month   PanelMode = "month"
	Quarter PanelMode = "quarter"
	Year    PanelMode = "year"
	Week    PanelMode = "week"
	Decade  PanelMode = "decade"
	Time    PanelMode = "time"
)

type ClockDomain = date.ClockDomain
type ClockPolicy = date.ClockPolicy

const (
	ClockBrowser     = date.ClockBrowser
	ClockZone        = date.ClockZone
	ClockUTC         = date.ClockUTC
	ClockFixedOffset = date.ClockFixedOffset
	ClockSnapshot    = date.ClockSnapshot
)

type ClearOptions = config.InputClearOptions

type Change struct {
	Value      date.Value  `json:"value"`
	DateString value.Value `json:"dateString"`
}
type CalendarChange = Change
type PanelChange struct {
	Value date.Value `json:"value"`
	Mode  PanelMode  `json:"mode"`
}
type PickerValueChange struct {
	Value  date.Value `json:"value"`
	Source string     `json:"source"`
	Mode   PanelMode  `json:"mode"`
}
type OpenChange struct {
	Open bool `json:"open"`
}
type Ok struct {
	Value date.Value `json:"value"`
}
type Clear struct{}
type Focus = event.DOMEvent
type Blur = event.DOMEvent

type Role struct {
	Owner, CellKey, Type, Part string
	RangePart                  string
	PanelIndex                 int
	TagKey                     string
	TagValue                   date.Value
	SubType                    TimeUnit
	Unit                       value.Value
}
type roleKey struct{}

func ContentRole(ctx context.Context) Role { r, _ := ctx.Value(roleKey{}).(Role); return r }

type Cell struct {
	Value   date.Value
	Mode    PanelMode
	Content content.Node
}
type CellInfo struct {
	Today  date.Value
	Type   PanelMode
	Locale locale.Locale
	origin templ.Component
}

func (i CellInfo) Origin() templ.Component { return i.origin }

type PanelInfo struct {
	Value  date.Value
	Mode   PanelMode
	origin templ.Component
}

func (i PanelInfo) Origin() templ.Component { return i.origin }

// Deprecated: use RendererConfig.CellRender and CellInfo.Today.
type DateRender func(context.Context, date.Value, date.Value) (content.Node, error)

// Deprecated: use RendererConfig.CellRender and CellInfo.Locale.
type MonthCellRender func(context.Context, date.Value, locale.Locale) (content.Node, error)

type RendererConfig struct {
	Version           string
	CellRender        func(context.Context, date.Value, CellInfo) (content.Node, error)
	DateRender        DateRender
	MonthCellRender   MonthCellRender
	PanelRender       func(context.Context, PanelInfo) (templ.Component, error)
	RenderExtraFooter func(context.Context, PanelMode) (content.Node, error)
	DisabledDate      func(context.Context, date.Value, PanelMode) (bool, error)
	TimeCellRender    func(context.Context, value.Value, TimeCellInfo) (content.Node, error)
}

// MaskFormat enables segmented input for a Day.js date or time format.
type MaskFormat string

// Components forwards picker attributes to an input, a panel or native footer buttons.
// Panel roots receive the corresponding panel body and use NewRenderer.
type Components struct {
	Input               element.Renderer
	Panels              map[PanelMode]element.Renderer
	NowButton, OKButton element.Renderer
	// Deprecated: use OKButton.
	Button element.Renderer
}

type Props struct {
	// RenderMode selects where the date grid is built.
	RenderMode                      rendering.Mode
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
	// Picker 是最终选择粒度；Mode 只控制当前展示的面板层级。
	Picker      PanelMode
	Mode        option.Value[PanelMode]
	BindMode    state.Binding[PanelMode]
	Open        option.Value[bool]
	DefaultOpen bool
	BindOpen    state.Binding[bool]
	Now         date.Value
	Clock       ClockPolicy
	// Format accepts strings, MaskFormat and synchronous format expressions.
	// In a mixed []any list the first item is displayed and strings parse strictly.
	Format                                                    any
	Components                                                Components
	Presets                                                   []Preset
	MinDate, MaxDate                                          date.Value
	DisabledDate                                              expr.Expression
	Disabled                                                  option.Value[bool]
	DisabledWhen                                              state.Condition
	Size                                                      config.Size
	BindSize, BindPlacement                                   state.Binding[string]
	Status                                                    string
	HasStatus                                                 bool // An explicit empty Status suppresses the Form.Item status.
	Variant                                                   config.Variant
	Bordered                                                  option.Value[bool]
	InputReadOnly, PreserveInvalidOnBlur, AutoFocus, Required bool
	NeedConfirm                                               option.Value[bool]
	// ShowTime accepts bool, TimeOptions or *TimeOptions.
	ShowTime  any
	TimeCells []TimeCell
	// PreviewValue defaults to hover preview. Explicit false keeps the typed value.
	PreviewValue option.Value[bool]
	// ShowWeek controls the week number column independently of the selection mode.
	ShowWeek                                           option.Value[bool]
	PrevIcon, NextIcon, SuperPrevIcon, SuperNextIcon   content.Node
	ShowNow                                            option.Value[bool]
	Placeholder, Name, AutoComplete                    string
	Attrs                                              templ.Attributes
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
	OnChange                                           event.Binding[Change]
	OnCalendarChange                                   event.Binding[CalendarChange]
	OnPanelChange                                      event.Binding[PanelChange]
	OnPickerValueChange                                event.Binding[PickerValueChange]
	OnOpenChange                                       event.Binding[OpenChange]
	OnOk                                               event.Binding[Ok]
	OnClear                                            event.Binding[Clear]
	OnFocus                                            event.Binding[Focus]
	OnBlur                                             event.Binding[Blur]
	rangeState                                         *rangeState
	multiple                                           *multipleState
	renderer                                           *rendererState
	timePicker                                         bool
	timeOptions                                        *protocol.DatePickerTimeOptions
	showTime                                           *protocol.DatePickerTimeOptions
	semanticProps                                      func(any) any
}
