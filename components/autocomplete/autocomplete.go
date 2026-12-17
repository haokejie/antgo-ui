// Package autocomplete provides free text input with Select suggestions.
package autocomplete

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/popupcontent"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"

	"github.com/a-h/templ"
)

// PopupRenderInfo provides the candidate menu as a single-use Origin.
type PopupRenderInfo = popupcontent.Info

type Option = selectbox.Option
type FieldNames = selectbox.FieldNames
type OptionsSource = selectbox.OptionsSource
type SearchOption = selectbox.SearchOption
type ClearOptions = selectbox.ClearOptions
type SuffixCase = selectbox.SuffixCase
type FocusOptions = selectbox.FocusOptions
type ScrollConfig = selectbox.ScrollConfig
type ScrollAlign = selectbox.ScrollAlign

const (
	ScrollTop    = selectbox.ScrollTop
	ScrollBottom = selectbox.ScrollBottom
	ScrollAuto   = selectbox.ScrollAuto
)

// Ref addresses the Select root so a custom input may retain a distinct native ID.
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }
func (r Ref) RootID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-root"
}
func (r Ref) Focus(options ...FocusOptions) event.Action {
	return selectbox.NewRef(r.RootID()).Focus(options...)
}
func (r Ref) Blur() event.Action { return selectbox.NewRef(r.RootID()).Blur() }
func (r Ref) ScrollTo(args ...any) event.Action {
	return selectbox.NewRef(r.RootID()).ScrollTo(args...)
}

type Change[T any] = selectbox.Change[T]
type Selection = selectbox.Selection
type Clear = selectbox.Clear
type SearchChange = selectbox.SearchChange
type OpenChange = selectbox.OpenChange
type Focus = selectbox.Focus
type Blur = selectbox.Blur
type InputKeyDown = selectbox.InputKeyDown
type PopupScroll = selectbox.PopupScroll

// SearchConfig enables search and overrides only AutoComplete's search options.
// FilterOption accepts bool or a synchronous expr.Expression whose Value is
// {inputValue, option}. An omitted filter preserves the combobox default.
type SearchConfig struct {
	FilterOption any
	OnSearch     event.Binding[SearchChange]
	SearchIcon   content.Node
}

// Props keeps free text and suggestions in the existing Select value owner.
// Value, DefaultValue and Bind follow the same ownership rules as other fields.
// A named Form.Item supplies that owner when these three fields are omitted.
type Props[T any] struct {
	Ref                             Ref
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Attrs                           templ.Attributes
	Options                         []Option
	// DataSource accepts strings, DataSourceItem and Option values in a slice.
	// Deprecated: use Options. An explicit Options slice takes precedence.
	DataSource    any
	OptionsSource *OptionsSource
	OptionsExpr   expr.Expression
	FieldNames    FieldNames
	// PrepareContent prepares finite Go labels without a separate client renderer.
	PrepareContent                                    bool
	Value, DefaultValue                               option.Value[T]
	Bind                                              state.Binding[T]
	Backfill                                          bool
	Disabled                                          option.Value[bool]
	DisabledWhen                                      state.Condition
	AllowClear                                        any
	ClearIcon, Prefix, Suffix, SuffixIcon, SearchIcon content.Node
	SuffixRender                                      []SuffixCase
	NotFoundContent                                   content.Node
	// ShowSearch accepts bool, option.Value[bool], SearchConfig or *SearchConfig.
	ShowSearch                 any
	SearchValue                option.Value[string]
	FilterOption               any
	Open, DefaultOpen          option.Value[bool]
	DefaultActiveFirstOption   option.Value[bool]
	Virtual                    option.Value[bool]
	ListHeight, ListItemHeight option.Value[float64]
	// PopupRender wraps the live candidate menu or replaces it when Origin is omitted.
	PopupRender           popupcontent.Renderer
	PopupContainer        string
	PopupMatchSelectWidth any
	PopupClassName        string
	PopupStyle            semantic.Style
	Placement             string
	Placeholder           any
	Size                  config.Size
	Variant               config.Variant
	Bordered              option.Value[bool]
	Status                string
	HasStatus             bool
	AutoFocus             bool
	OnChange              event.Binding[Change[T]]
	OnSelect              event.Binding[Selection]
	OnClear               event.Binding[Clear]
	OnSearch              event.Binding[SearchChange]
	OnOpenChange          event.Binding[OpenChange]
	OnFocus               event.Binding[Focus]
	OnBlur                event.Binding[Blur]
	OnInputKeyDown        event.Binding[InputKeyDown]
	OnPopupScroll         event.Binding[PopupScroll]
	Events                event.DOMEvents
	Style                 semantic.Style
	ClassNames            semantic.ClassNames
	Styles                semantic.Styles
	ResolveSemantic       semantic.Resolver
}

var semanticParts = []string{"root", "prefix", "input", "placeholder", "content", "clear", "popup.root", "popup.list", "popup.listItem"}

func searchConfig(value any) (any, error) {
	switch v := value.(type) {
	case nil, bool, option.Value[bool]:
		return value, nil
	case SearchConfig:
		return selectbox.SearchConfig{FilterOption: v.FilterOption, OnSearch: v.OnSearch, SearchIcon: v.SearchIcon}, nil
	case *SearchConfig:
		if v == nil {
			return nil, nil
		}
		return searchConfig(*v)
	default:
		return nil, fmt.Errorf("autocomplete: ShowSearch requires bool or SearchConfig; got %T", value)
	}
}

func selectProps[T any](p Props[T]) (selectbox.Props[T], error) {
	search, err := searchConfig(p.ShowSearch)
	if err != nil {
		return selectbox.Props[T]{}, err
	}
	if p.DataSource != nil && p.Options == nil && p.OptionsSource == nil {
		p.Options, err = legacyOptions(p.DataSource)
		if err != nil {
			return selectbox.Props[T]{}, err
		}
		if p.FieldNames.Label == "" {
			p.FieldNames.Label = "children"
		}
	}
	if err = semanticstyles.ValidateSlots(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, semanticParts...); err != nil {
		return selectbox.Props[T]{}, fmt.Errorf("autocomplete: %w", err)
	}
	suffix := p.Suffix
	if !suffix.IsSet() {
		suffix = p.SuffixIcon
	}
	if !suffix.IsSet() && len(p.SuffixRender) == 0 {
		suffix = content.Null()
	}
	out := selectbox.Props[T]{
		Ref: selectbox.NewRef(p.Ref.ID()), ID: p.ID, Class: p.Class, RootClass: p.RootClass, PrefixCls: p.PrefixCls, Key: p.Key, Attrs: p.Attrs,
		Options: p.Options, OptionsSource: p.OptionsSource, OptionsExpr: p.OptionsExpr, FieldNames: p.FieldNames, PrepareContent: p.PrepareContent,
		Value: p.Value, DefaultValue: p.DefaultValue, Bind: p.Bind,
		Disabled: p.Disabled, DisabledWhen: p.DisabledWhen, AllowClear: p.AllowClear, ClearIcon: p.ClearIcon,
		Prefix: p.Prefix, Suffix: p.Suffix, SuffixIcon: suffix, SuffixRender: p.SuffixRender, SearchIcon: p.SearchIcon, NotFoundContent: p.NotFoundContent,
		ShowSearch: search, SearchValue: p.SearchValue, FilterOption: p.FilterOption,
		Open: p.Open, DefaultOpen: p.DefaultOpen, DefaultActiveFirstOption: p.DefaultActiveFirstOption,
		Virtual: p.Virtual, ListHeight: p.ListHeight, ListItemHeight: p.ListItemHeight,
		PopupContainer: p.PopupContainer, PopupMatchSelectWidth: p.PopupMatchSelectWidth, PopupClassName: p.PopupClassName, PopupStyle: p.PopupStyle, Placement: p.Placement,
		Placeholder: p.Placeholder, Size: p.Size, Variant: p.Variant, Bordered: p.Bordered, Status: p.Status, HasStatus: p.HasStatus, AutoFocus: p.AutoFocus,
		OnChange: p.OnChange, OnSelect: p.OnSelect, OnClear: p.OnClear, OnSearch: p.OnSearch, OnOpenChange: p.OnOpenChange,
		OnFocus: p.OnFocus, OnBlur: p.OnBlur, OnInputKeyDown: p.OnInputKeyDown, OnPopupScroll: p.OnPopupScroll, Events: p.Events,
		Style: p.Style, ClassNames: p.ClassNames, Styles: p.Styles,
	}
	if p.ResolveSemantic != nil {
		resolve := p.ResolveSemantic
		out.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			current := info.Props.(selectbox.Props[T])
			snapshot := publicProps(current, p.Backfill)
			snapshot.PopupRender = p.PopupRender
			return resolve(semantic.Info{Props: snapshot})
		}
	}
	return out, nil
}

func publicProps[T any](p selectbox.Props[T], backfill bool) Props[T] {
	search := p.ShowSearch
	switch value := search.(type) {
	case selectbox.SearchConfig:
		search = SearchConfig{FilterOption: value.FilterOption, OnSearch: value.OnSearch, SearchIcon: value.SearchIcon}
	case *selectbox.SearchConfig:
		if value != nil {
			search = SearchConfig{FilterOption: value.FilterOption, OnSearch: value.OnSearch, SearchIcon: value.SearchIcon}
		}
	}
	return Props[T]{
		Ref: NewRef(p.Ref.ID()), ID: p.ID, Class: p.Class, RootClass: p.RootClass, PrefixCls: p.PrefixCls, Key: p.Key, Attrs: p.Attrs,
		Options: p.Options, OptionsSource: p.OptionsSource, OptionsExpr: p.OptionsExpr, FieldNames: p.FieldNames, PrepareContent: p.PrepareContent,
		Value: p.Value, DefaultValue: p.DefaultValue, Bind: p.Bind, Backfill: backfill,
		Disabled: p.Disabled, DisabledWhen: p.DisabledWhen, AllowClear: p.AllowClear, ClearIcon: p.ClearIcon,
		Prefix: p.Prefix, Suffix: p.Suffix, SuffixIcon: p.SuffixIcon, SuffixRender: p.SuffixRender, SearchIcon: p.SearchIcon, NotFoundContent: p.NotFoundContent,
		ShowSearch: search, SearchValue: p.SearchValue, FilterOption: p.FilterOption,
		Open: p.Open, DefaultOpen: p.DefaultOpen, DefaultActiveFirstOption: p.DefaultActiveFirstOption,
		Virtual: p.Virtual, ListHeight: p.ListHeight, ListItemHeight: p.ListItemHeight,
		PopupContainer: p.PopupContainer, PopupMatchSelectWidth: p.PopupMatchSelectWidth, PopupClassName: p.PopupClassName, PopupStyle: p.PopupStyle, Placement: p.Placement,
		Placeholder: p.Placeholder, Size: p.Size, Variant: p.Variant, Bordered: p.Bordered, Status: p.Status, HasStatus: p.HasStatus, AutoFocus: p.AutoFocus,
		OnChange: p.OnChange, OnSelect: p.OnSelect, OnClear: p.OnClear, OnSearch: p.OnSearch, OnOpenChange: p.OnOpenChange,
		OnFocus: p.OnFocus, OnBlur: p.OnBlur, OnInputKeyDown: p.OnInputKeyDown, OnPopupScroll: p.OnPopupScroll, Events: p.Events,
		Style: p.Style, ClassNames: p.ClassNames, Styles: p.Styles,
	}
}

// New accepts at most one recognizable custom input. The default uses Select's
// native input; a custom Input or TextArea keeps its own declaration and events.
func New[T any](props Props[T], customInput ...templ.Component) templ.Component {
	p, err := selectProps(props)
	if len(customInput) > 1 {
		err = fmt.Errorf("autocomplete: accepts at most one custom input")
	}
	frame := selectfamily.Frame{AutoComplete: true, Backfill: props.Backfill, PopupRender: props.PopupRender}
	if len(customInput) == 1 {
		frame.CustomInput = customInput[0]
		if frame.CustomInput == nil {
			err = fmt.Errorf("autocomplete: custom input cannot be nil")
		}
	}
	if err != nil {
		return templ.ComponentFunc(func(context.Context, io.Writer) error { return err })
	}
	child := selectbox.New(p)
	legacy := props.DataSource != nil
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if legacy {
			devwarning.Add(ctx, "AutoComplete", "deprecated", "`dataSource` is deprecated. Please use `options` instead.", false)
		}
		return child.Render(selectfamily.With(ctx, frame), w)
	})
}
