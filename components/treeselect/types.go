// Package treeselect combines path-independent selection with the shared Tree.
package treeselect

import (
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

// Ref identifies TreeSelect's actual BaseSelect input and native Tree popup.
type Ref struct{ selectbox.Ref }
type FocusOptions = selectbox.FocusOptions
type ScrollConfig = selectbox.ScrollConfig
type ScrollAlign = selectbox.ScrollAlign

const (
	ScrollTop    = selectbox.ScrollTop
	ScrollBottom = selectbox.ScrollBottom
	ScrollAuto   = selectbox.ScrollAuto
)

func NewRef(id string) Ref { return Ref{Ref: selectbox.NewRef(id)} }

// ScrollTo forwards the original argument to the actual Tree. A number is a
// pixel offset; ScrollConfig can target a key/index or an explicit position.
// No argument preserves undefined, nil preserves null, and an empty config
// remains an empty object.
func (r Ref) ScrollTo(args ...any) event.Action { return r.Ref.ScrollTo(args...) }

type ClearOptions = selectbox.ClearOptions
type SearchChange = selectbox.SearchChange
type OpenChange = selectbox.OpenChange
type Clear = selectbox.Clear
type Focus = selectbox.Focus
type Blur = selectbox.Blur
type InputKeyDown = selectbox.InputKeyDown
type PopupScroll = selectbox.PopupScroll

type CheckedStrategy string

const (
	ShowAll     CheckedStrategy = "SHOW_ALL"
	ShowParent  CheckedStrategy = "SHOW_PARENT"
	ShowChild   CheckedStrategy = "SHOW_CHILD"
	SHOW_ALL                    = ShowAll
	SHOW_PARENT                 = ShowParent
	SHOW_CHILD                  = ShowChild
)

type ExpandAction string

const (
	ExpandNone        ExpandAction = "none"
	ExpandClick       ExpandAction = "click"
	ExpandDoubleClick ExpandAction = "doubleClick"
)

type LineConfig = tree.LineConfig

// FieldNames leaves Label empty to retain the native title-then-label lookup.
type FieldNames struct{ Label, Value, Children string }

// Node.Data is snapshotted as original JSON. Typed fields fill absent fields;
// explicit duplicates fail instead of overwriting the original descriptor.
type Node struct {
	Data                             any
	Value, Key                       any
	Title, Label, Icon, SwitcherIcon content.Node
	Children                         []Node
	Disabled, DisableCheckbox        bool
	Checkable, Selectable, IsLeaf    option.Value[bool]
	Class                            string
	Style                            semantic.Style
	Attrs                            templ.Attributes
	dataRaw                          json.RawMessage
	dataError                        error
}

// SimpleModeConfig retains the literal id/pId/rootPId fields used upstream.
// Unspecified ID/PID use id/pId; RootPID preserves missing, null and scalar values.
type SimpleModeConfig struct {
	ID, PID option.Value[string]
	RootPID option.Value[any]
}

type ChangeExtra = value.Value
type Change[T any] struct {
	Value     value.Value `json:"value"`
	LabelList value.Value `json:"labelList"`
	Extra     ChangeExtra `json:"extra"`
}

func (c Change[T]) Decode() (T, error) { var out T; err := c.Value.Decode(&out); return out, err }

type Selection struct {
	Value  value.Value `json:"value"`
	Option value.Value `json:"option"`
}
type KeysChange struct {
	Keys value.Value `json:"keys"`
}
type Load struct {
	Node value.Value `json:"node"`
}

// Role identifies a physical Go title/display/tag/popup source.
type Role struct {
	Owner, PhysicalOwner, Part string
	Value, Key                 value.Value
	Path                       []int
	Occurrence                 int
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	role, ok := ctx.Value(roleKey{}).(Role)
	return role, ok
}

type TitleRenderInfo struct {
	Node    value.Value
	Default content.Node
}

// OmittedTag describes one selected value hidden by MaxTagCount.
type OmittedTag struct {
	Value, Node           value.Value
	Label                 content.Node
	Disabled, HalfChecked bool
}
type TagRenderInfo struct {
	Label                        content.Node
	Value                        value.Value
	Disabled, Closable, IsMaxTag bool
	OnClose                      event.Action
}
type PopupRenderInfo struct{ Origin templ.Component }
type SearchConfig struct {
	SearchValue          option.Value[string]
	FilterTreeNode       any
	TreeNodeFilterProp   option.Value[string]
	AutoClearSearchValue option.Value[bool]
	OnSearch             event.Binding[SearchChange]
}

// Props uses the actual Go value type: scalar, slice or a labeled DTO. Tree
// expansion/loading keys have independent typed immutable descriptors.
type Props[T any] struct {
	Ref                                                                                         Ref
	ID, Class, RootClass, PrefixCls                                                             string
	Key                                                                                         key.Value
	Attrs                                                                                       templ.Attributes
	TreeData                                                                                    []Node
	FieldNames                                                                                  FieldNames
	Value, DefaultValue                                                                         option.Value[T]
	Bind                                                                                        state.Binding[T]
	Multiple                                                                                    bool
	TreeCheckable                                                                               any
	TreeCheckStrictly, LabelInValue                                                             bool
	ShowCheckedStrategy                                                                         CheckedStrategy
	TreeNodeLabelProp                                                                           string
	TreeDataSimpleMode                                                                          any
	TreeDefaultExpandAll                                                                        bool
	TreeExpandedKeys, TreeDefaultExpandedKeys, TreeLoadedKeys                                   KeySet
	BindExpanded, BindLoaded                                                                    KeyBinding
	TreeExpandAction                                                                            ExpandAction
	Disabled                                                                                    option.Value[bool]
	DisabledWhen                                                                                state.Condition
	AllowClear                                                                                  any
	Prefix, Suffix, SuffixIcon, ClearIcon, RemoveIcon, LoadingIcon, SearchIcon, NotFoundContent content.Node
	ShowArrow                                                                                   option.Value[bool]
	ShowSearch                                                                                  any
	SearchValue, InputValue                                                                     option.Value[string]
	BindSearch                                                                                  state.Binding[string]
	FilterTreeNode                                                                              any
	TreeNodeFilterProp                                                                          option.Value[string]
	AutoClearSearchValue                                                                        option.Value[bool]
	Open, DefaultOpen                                                                           option.Value[bool]
	BindOpen                                                                                    state.Binding[bool]
	TreeIcon                                                                                    any
	TreeLine                                                                                    any
	SwitcherIcon                                                                                content.Node
	Virtual                                                                                     option.Value[bool]
	ListHeight, ListItemHeight, ListItemScrollOffset                                            option.Value[float64]
	PopupMatchSelectWidth                                                                       any
	// PopupContainer 指定弹层挂载元素的 ID，留空时继承 ConfigProvider 的配置。
	PopupContainer            string
	PopupClassName            string
	PopupStyle, DropdownStyle semantic.Style
	Placement                 string
	BindPlacement             state.Binding[string]
	MaxTagCount               any
	MaxTagTextLength          option.Value[float64]
	MaxTagPlaceholder         content.Node
	// RenderMaxTagPlaceholder receives the omitted values in display order via NewRenderer.
	RenderMaxTagPlaceholder  func(context.Context, []OmittedTag) (content.Node, error)
	MaxCount                 option.Value[int]
	Placeholder              any
	Size                     config.Size
	Variant                  config.Variant
	Bordered                 option.Value[bool]
	Status                   string
	HasStatus                bool
	AutoFocus                bool
	TreeTitleRender          func(context.Context, TitleRenderInfo) (content.Node, error)
	TagRender                func(context.Context, TagRenderInfo) (content.Node, error)
	PopupRender              func(context.Context, PopupRenderInfo) (templ.Component, error)
	LoadData                 event.Binding[Load]
	OnTreeExpand, OnTreeLoad event.Binding[KeysChange]
	OnChange                 event.Binding[Change[T]]
	OnSelect, OnDeselect     event.Binding[Selection]
	OnSearch                 event.Binding[SearchChange]
	OnOpenChange             event.Binding[OpenChange]
	OnClear                  event.Binding[Clear]
	OnFocus                  event.Binding[Focus]
	OnBlur                   event.Binding[Blur]
	OnInputKeyDown           event.Binding[InputKeyDown]
	OnPopupScroll            event.Binding[PopupScroll]
	Events                   event.DOMEvents
	Style                    semantic.Style
	ClassNames               semantic.ClassNames
	Styles                   semantic.Styles
	ResolveSemantic          semantic.Resolver
	renderer                 *rendererState[T]
}
