// Package tree 提供可展开、选择和级联勾选的树。
package tree

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

// Node 的业务字段保存在Data；类型化字段覆盖对应fieldNames字段。
// Key接受string、有限number、key.Value或value.Value，未声明时沿原生位置key。
type Node struct {
	Key                           any
	Title, Icon, SwitcherIcon     content.Node
	Children                      []Node
	Disabled, DisableCheckbox     bool
	Checkable, Selectable, IsLeaf option.Value[bool]
	Class                         string
	Style                         semantic.Style
	Attrs                         templ.Attributes
	Data                          any
	dataRaw                       json.RawMessage
	dataComputed                  bool
	childrenKind                  string
	dataOnly                      bool
}
type FieldNames struct{ Title, Key, Children string }
type CheckedKeys[K any] struct {
	Checked     []K `json:"checked"`
	HalfChecked []K `json:"halfChecked"`
}
type LineConfig struct {
	ShowLeafIcon any
	VisibleWhen  state.Condition
	// BindLeafIcon switches between file, line and a custom ShowLeafIcon node.
	BindLeafIcon state.Binding[string]
}
type DraggableConfig struct {
	Icon content.Node
	// NodeDraggable与AllowDrop只执行同步expr；Value分别为原始node或drag/drop信息。
	NodeDraggable expr.Expression
}
type Role struct {
	Index int
	Part  string
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	v, ok := ctx.Value(roleKey{}).(Role)
	return v, ok
}

// NodeInfo保存真实事件时的节点状态。Data是原始业务记录，Go内容由来源描述表示。
type NodeInfo[K any] struct {
	Key               K           `json:"key"`
	Expanded          bool        `json:"expanded"`
	Selected          bool        `json:"selected"`
	Checked           bool        `json:"checked"`
	Loaded            bool        `json:"loaded"`
	Loading           bool        `json:"loading"`
	HalfChecked       bool        `json:"halfChecked"`
	DragOver          bool        `json:"dragOver"`
	DragOverGapTop    bool        `json:"dragOverGapTop"`
	DragOverGapBottom bool        `json:"dragOverGapBottom"`
	Pos               string      `json:"pos"`
	Active            bool        `json:"active"`
	Data              value.Value `json:"data"`
}
type DataNode[K any] struct {
	Key  K           `json:"key"`
	Data value.Value `json:"data"`
}
type ExpandInfo[K any] struct {
	Node        NodeInfo[K]     `json:"node"`
	Expanded    bool            `json:"expanded"`
	NativeEvent *event.DOMEvent `json:"nativeEvent,omitempty"`
}
type ExpandChange[K any] struct {
	Keys []K           `json:"keys"`
	Info ExpandInfo[K] `json:"info"`
}
type SelectInfo[K any] struct {
	Event         string          `json:"event"`
	Selected      bool            `json:"selected"`
	Node          NodeInfo[K]     `json:"node"`
	SelectedNodes []DataNode[K]   `json:"selectedNodes"`
	NativeEvent   *event.DOMEvent `json:"nativeEvent,omitempty"`
}
type SelectChange[K any] struct {
	Keys []K           `json:"keys"`
	Info SelectInfo[K] `json:"info"`
}
type NodePosition[K any] struct {
	Node DataNode[K] `json:"node"`
	Pos  string      `json:"pos"`
}
type CheckInfo[K any] struct {
	Event                 string             `json:"event"`
	Node                  NodeInfo[K]        `json:"node"`
	Checked               bool               `json:"checked"`
	NativeEvent           *event.DOMEvent    `json:"nativeEvent,omitempty"`
	CheckedNodes          []DataNode[K]      `json:"checkedNodes"`
	CheckedNodesPositions *[]NodePosition[K] `json:"checkedNodesPositions,omitempty"`
	HalfCheckedKeys       *[]K               `json:"halfCheckedKeys,omitempty"`
}

// Value保留原生onCheck的array或{checked,halfChecked}两种形状。
type CheckChange[K any] struct {
	Value value.Value  `json:"value"`
	Info  CheckInfo[K] `json:"info"`
}
type LoadInfo[K any] struct {
	Event string      `json:"event"`
	Node  NodeInfo[K] `json:"node"`
}
type LoadChange[K any] struct {
	Keys []K         `json:"keys"`
	Info LoadInfo[K] `json:"info"`
}
type MouseInfo[K any] struct {
	Event event.DOMEvent `json:"event"`
	Node  NodeInfo[K]    `json:"node"`
}
type DragInfo[K any] struct {
	Event        event.DOMEvent `json:"event"`
	Node         NodeInfo[K]    `json:"node"`
	ExpandedKeys *[]K           `json:"expandedKeys,omitempty"`
}
type DropInfo[K any] struct {
	Event         event.DOMEvent `json:"event"`
	Node          NodeInfo[K]    `json:"node"`
	DragNode      *NodeInfo[K]   `json:"dragNode"`
	DragNodesKeys []K            `json:"dragNodesKeys"`
	DropPosition  float64        `json:"dropPosition"`
	DropToGap     bool           `json:"dropToGap"`
}

type Props[K any] struct {
	// RenderMode selects where initial content is rendered. Omit it to inherit.
	RenderMode                        rendering.Mode
	directory                         bool
	ID, Class, RootClass, PrefixCls   string
	Ref                               Ref
	Key                               key.Value
	Attrs                             templ.Attributes
	Events                            event.DOMEvents
	TreeData                          []Node
	FieldNames                        FieldNames
	ExpandedKeys, DefaultExpandedKeys option.Value[[]K]
	BindExpanded                      state.Binding[[]K]
	BindHighlight                     state.Binding[string]
	SelectedKeys, DefaultSelectedKeys option.Value[[]K]
	BindSelected                      state.Binding[[]K]
	// CheckedKeys支持[]K、CheckedKeys[K]及两者对应的option.Value；nil为未声明。
	CheckedKeys        any
	DefaultCheckedKeys option.Value[[]K]
	// BindChecked支持state.Binding[[]K]或state.Binding[CheckedKeys[K]]。
	BindChecked                             any
	LoadedKeys                              option.Value[[]K]
	BindLoaded                              state.Binding[[]K]
	ActiveKey                               option.Value[K]
	Disabled                                option.Value[bool]
	DisabledWhen                            state.Condition
	Checkable, CheckStrictly, Multiple      bool
	Selectable, DefaultExpandParent         option.Value[bool]
	DefaultExpandAll, AutoExpandParent      bool
	ShowIcon, BlockNode                     option.Value[bool]
	ShowIconWhen                            state.Condition
	ShowLine                                any
	Icon, SwitcherIcon, SwitcherLoadingIcon content.Node
	// TitleRender只依赖不可变数据，每个声明来源执行一次；动态内容可通过Region更新。
	TitleRender                                       func(Node) content.Node
	Draggable                                         any
	AllowDrop, FilterTreeNode                         expr.Expression
	ExpandAction                                      string
	Height, ItemHeight, ScrollWidth, ItemScrollOffset option.Value[float64]
	Virtual, Focusable                                option.Value[bool]
	TabIndex                                          option.Value[int]
	Motion                                            option.Value[bool]
	Style, RootStyle                                  semantic.Style
	ClassNames                                        semantic.ClassNames
	Styles                                            semantic.Styles
	ResolveSemantic                                   semantic.Resolver
	OnExpand                                          event.Binding[ExpandChange[K]]
	OnSelect                                          event.Binding[SelectChange[K]]
	OnCheck                                           event.Binding[CheckChange[K]]
	OnLoad                                            event.Binding[LoadChange[K]]
	// HTTP端点是原生loadData的Promise；成功后发布loadedKeys，错误沿原生重试/折叠规则。
	LoadData                                                         event.Binding[NodeInfo[K]]
	OnClick, OnDoubleClick, OnMouseEnter, OnMouseLeave, OnRightClick event.Binding[MouseInfo[K]]
	OnDragStart, OnDragEnter, OnDragOver, OnDragLeave, OnDragEnd     event.Binding[DragInfo[K]]
	OnDrop                                                           event.Binding[DropInfo[K]]
	OnFocus, OnBlur, OnKeyDown, OnMouseDown, OnContextMenu, OnScroll event.Binding[event.DOMEvent]
	OnActiveChange                                                   event.Binding[value.Value]
}
type IconProps struct {
	Class    string
	Style    semantic.Style
	Attrs    templ.Attributes
	Children templ.Component
}

// Icon允许框架将原生cloneElement附加的class与语义属性转发给真实图标根。
func Icon(renderer element.Renderer, p IconProps) content.Node { return icon(renderer, p) }

type Ref struct{ id string }

func NewRef(id string) Ref        { return Ref{id: id} }
func (r Ref) ID() string          { return r.id }
func (r Ref) Focus() event.Action { return refAction{r, "component.focus", nil} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur", nil} }

type ScrollOptions struct {
	Key        any      `json:"key,omitempty"`
	Index      *int     `json:"index,omitempty"`
	Top        *float64 `json:"top,omitempty"`
	Left       *float64 `json:"left,omitempty"`
	Align      string   `json:"align,omitempty"`
	Offset     float64  `json:"offset,omitempty"`
	AutoExpand bool     `json:"autoExpand,omitempty"`
}

func (r Ref) ScrollTo(v any) event.Action { return refAction{r, "tree.scroll", v} }

type refAction struct {
	ref  Ref
	kind string
	data any
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("tree: zero Ref")
	}
	data := a.data
	if a.kind == "tree.scroll" {
		var err error
		data, err = scrollData(data)
		if err != nil {
			return nil, err
		}
	}
	return event.NewCommand[any](a.kind, a.ref.id, data).JSON(ctx)
}
