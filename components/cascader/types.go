// Package cascader provides path selection using the shared Select input.
package cascader

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type FieldNames struct{ Label, Value, Children string }
type Option struct {
	Data                      any
	Value                     any
	Label                     content.Node
	Children                  []Option
	Disabled, DisableCheckbox bool
	IsLeaf                    option.Value[bool]
	dataError                 error
}
type CheckedStrategy string

const (
	ShowParent  CheckedStrategy = "SHOW_PARENT"
	ShowChild   CheckedStrategy = "SHOW_CHILD"
	SHOW_PARENT                 = ShowParent
	SHOW_CHILD                  = ShowChild
)

type ExpandTrigger string

const (
	Click ExpandTrigger = "click"
	Hover ExpandTrigger = "hover"
)

type Ref = selectbox.Ref
type FocusOptions = selectbox.FocusOptions

func NewRef(id string) Ref { return selectbox.NewRef(id) }

type ClearOptions = selectbox.ClearOptions
type SearchChange = selectbox.SearchChange
type OpenChange = selectbox.OpenChange
type Clear = selectbox.Clear
type Focus = selectbox.Focus
type Blur = selectbox.Blur
type InputKeyDown = selectbox.InputKeyDown
type PopupScroll = selectbox.PopupScroll

type Change[K any] struct {
	Value           value.Value `json:"value"`
	SelectedOptions value.Value `json:"selectedOptions"`
}

func (c Change[K]) Path() ([]K, error) { var out []K; err := c.Value.Decode(&out); return out, err }
func (c Change[K]) Paths() ([][]K, error) {
	var out [][]K
	err := c.Value.Decode(&out)
	return out, err
}

type LoadData struct {
	SelectedOptions value.Value `json:"selectedOptions"`
}
type Role struct {
	Owner, PhysicalOwner, Part      string
	Path                            value.Value
	Column, OptionIndex, Occurrence int
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	role, ok := ctx.Value(roleKey{}).(Role)
	return role, ok
}

type OptionRenderInfo struct {
	Option, Path        value.Value
	Column, OptionIndex int
}
type DisplayRenderInfo struct {
	Labels, SelectedOptions, Path value.Value
	Default                       content.Node
}
type SearchRenderInfo struct {
	InputValue    string
	Path, Options value.Value
	Default       content.Node
}
type TagRenderInfo struct {
	Label                        content.Node
	Value, Path                  value.Value
	Disabled, Closable, IsMaxTag bool
	OnClose                      event.Action
}
type OmittedTag struct {
	Path     value.Value
	Label    content.Node
	Disabled bool
}
type PopupRenderInfo struct{ Origin templ.Component }
type SearchConfig struct {
	Filter, Sort                          expr.Expression
	MatchInputWidth, AutoClearSearchValue option.Value[bool]
	Limit                                 any
	Render                                func(context.Context, SearchRenderInfo) (content.Node, error)
}

type props[K, T any] struct {
	// RenderMode selects where option columns are built.
	RenderMode                                                                                              rendering.Mode
	Ref                                                                                                     Ref
	ID, Class, RootClass, PrefixCls                                                                         string
	Key                                                                                                     key.Value
	Attrs                                                                                                   templ.Attributes
	Options                                                                                                 []Option
	FieldNames                                                                                              FieldNames
	Value, DefaultValue                                                                                     option.Value[T]
	Bind                                                                                                    state.Binding[T]
	Disabled                                                                                                option.Value[bool]
	DisabledWhen                                                                                            state.Condition
	AllowClear                                                                                              any
	ClearIcon, Prefix, Suffix, SuffixIcon, LoadingIcon, SearchIcon, RemoveIcon, ExpandIcon, NotFoundContent content.Node
	ShowSearch                                                                                              any
	SearchValue                                                                                             option.Value[string]
	BindSearch                                                                                              state.Binding[string]
	Open, DefaultOpen                                                                                       option.Value[bool]
	BindOpen                                                                                                state.Binding[bool]
	CheckStrictly                                                                                           bool
	ChangeOnSelect                                                                                          bool
	ShowCheckedStrategy                                                                                     CheckedStrategy
	ExpandTrigger                                                                                           ExpandTrigger
	PopupMatchSelectWidth                                                                                   any
	PopupClassName                                                                                          string
	PopupStyle, DropdownStyle, PopupMenuColumnStyle                                                         semantic.Style
	Placement                                                                                               string
	BindPlacement                                                                                           state.Binding[string]
	MaxTagCount                                                                                             any
	MaxTagTextLength                                                                                        option.Value[float64]
	MaxTagPlaceholder                                                                                       content.Node
	RenderMaxTagPlaceholder                                                                                 func(context.Context, []OmittedTag) (content.Node, error)
	Components                                                                                              selectbox.Components
	PopupContainer                                                                                          string
	Placeholder                                                                                             any
	Size                                                                                                    config.Size
	Variant                                                                                                 config.Variant
	Bordered                                                                                                option.Value[bool]
	Status                                                                                                  string
	HasStatus                                                                                               bool
	AutoFocus                                                                                               bool
	OptionRender                                                                                            func(context.Context, OptionRenderInfo) (content.Node, error)
	DisplayRender                                                                                           func(context.Context, DisplayRenderInfo) (content.Node, error)
	TagRender                                                                                               func(context.Context, TagRenderInfo) (content.Node, error)
	PopupRender                                                                                             func(context.Context, PopupRenderInfo) (templ.Component, error)
	LoadData                                                                                                event.Binding[LoadData]
	OnChange                                                                                                event.Binding[Change[K]]
	OnSearch                                                                                                event.Binding[SearchChange]
	OnOpenChange                                                                                            event.Binding[OpenChange]
	OnClear                                                                                                 event.Binding[Clear]
	OnFocus                                                                                                 event.Binding[Focus]
	OnBlur                                                                                                  event.Binding[Blur]
	OnInputKeyDown                                                                                          event.Binding[InputKeyDown]
	OnPopupScroll                                                                                           event.Binding[PopupScroll]
	Events                                                                                                  event.DOMEvents
	Style                                                                                                   semantic.Style
	ClassNames                                                                                              semantic.ClassNames
	Styles                                                                                                  semantic.Styles
	ResolveSemantic                                                                                         semantic.Resolver
	renderer                                                                                                *rendererState[K, T]
}
type Props[K any] = props[K, []K]
type MultipleProps[K any] = props[K, [][]K]

// Panels have no Select input and therefore no Ref or input events.
type panelProps[K, T any] struct {
	// RenderMode selects where option columns are built.
	RenderMode                               rendering.Mode
	ID, Class, RootClass, PrefixCls          string
	Key                                      key.Value
	Attrs                                    templ.Attributes
	Options                                  []Option
	FieldNames                               FieldNames
	Value, DefaultValue                      option.Value[T]
	Bind                                     state.Binding[T]
	Disabled                                 option.Value[bool]
	DisabledWhen                             state.Condition
	ExpandIcon, LoadingIcon, NotFoundContent content.Node
	CheckStrictly                            bool
	ChangeOnSelect                           bool
	ShowCheckedStrategy                      CheckedStrategy
	ExpandTrigger                            ExpandTrigger
	OptionRender                             func(context.Context, OptionRenderInfo) (content.Node, error)
	LoadData                                 event.Binding[LoadData]
	OnChange                                 event.Binding[Change[K]]
	Style                                    semantic.Style
	ClassNames                               semantic.ClassNames
	Styles                                   semantic.Styles
	ResolveSemantic                          semantic.Resolver
}
type PanelProps[K any] = panelProps[K, []K]
type MultiplePanelProps[K any] = panelProps[K, [][]K]
