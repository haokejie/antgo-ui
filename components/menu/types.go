// Package menu 提供具有选择、子菜单、键盘和水平溢出的导航菜单。
package menu

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type Mode string

const (
	Vertical   Mode = "vertical"
	Horizontal Mode = "horizontal"
	Inline     Mode = "inline"
)

type Theme string

const (
	Light Theme = "light"
	Dark  Theme = "dark"
)

type Kind string

const (
	MenuItem Kind = "item"
	SubMenu  Kind = "submenu"
	Group    Kind = "group"
	Divider  Kind = "divider"
	Null     Kind = "null"
)

type Trigger string

const (
	Hover Trigger = "hover"
	Click Trigger = "click"
)

type ItemElement struct {
	ID      string `json:"id"`
	TagName string `json:"tagName"`
	Class   string `json:"class"`
}
type Info struct {
	Item     ItemElement    `json:"item"`
	Key      string         `json:"key"`
	KeyPath  []string       `json:"keyPath"`
	DOMEvent event.DOMEvent `json:"domEvent"`
	ItemData value.Value    `json:"itemData"`
}
type SelectInfo struct {
	Item         ItemElement    `json:"item"`
	Key          string         `json:"key"`
	KeyPath      []string       `json:"keyPath"`
	DOMEvent     event.DOMEvent `json:"domEvent"`
	ItemData     value.Value    `json:"itemData"`
	SelectedKeys []string       `json:"selectedKeys"`
}
type TitleInfo struct {
	Key      string         `json:"key"`
	DOMEvent event.DOMEvent `json:"domEvent"`
}
type HoverInfo = TitleInfo
type OpenChange = []string
type IconInfo struct{ IsSelected, IsOpen, IsSubMenu, Disabled bool }
type IconFunc func(IconInfo) content.Node
type PopupInfo struct {
	Item Item
	Keys []string
}
type PopupRenderer func(content.Node, PopupInfo) content.Node
type Role struct{ Key, Part string }
type roleKey struct{}

// ContentRole 区分菜单中真实发生的内容角色，便于为 Go 子控件分配稳定身份。
func ContentRole(ctx context.Context) (Role, bool) {
	role, ok := ctx.Value(roleKey{}).(Role)
	return role, ok
}

type Item struct {
	Type                                 Kind
	Key                                  key.Value
	Label, Icon, Extra                   content.Node
	Children                             []Item
	Title                                option.Value[string]
	Disabled, Danger, Dashed             bool
	Class, RootClass, PopupClass         string
	Attrs                                templ.Attributes
	Events                               event.DOMEvents
	Style, PopupStyle                    semantic.Style
	Theme                                Theme
	PopupOffset                          []float64
	ItemIcon, ExpandIcon                 any
	PopupRender                          PopupRenderer
	OnClick                              event.Binding[Info]
	OnMouseEnter, OnMouseLeave           event.Binding[HoverInfo]
	OnTitleClick                         event.Binding[TitleInfo]
	OnTitleMouseEnter, OnTitleMouseLeave event.Binding[HoverInfo]
	// Data 保存 JSON 业务字段；保留的 menu 字段由类型化声明定义，冲突报错。
	Data any
}
type Props struct {
	rtl                                 bool
	declaredMode                        Mode
	ID, Class, RootClass, PrefixCls     string
	Ref                                 Ref
	Key                                 key.Value
	Attrs                               templ.Attributes
	Events                              event.DOMEvents
	Items                               []Item
	Mode                                Mode
	Theme                               Theme
	Disabled                            bool
	DisabledWhen                        state.Condition
	Multiple                            bool
	Selectable                          option.Value[bool]
	SelectedKeys, DefaultSelectedKeys   option.Value[[]string]
	OpenKeys, DefaultOpenKeys           option.Value[[]string]
	BindSelectedKeys, BindOpenKeys      state.Binding[[]string]
	InlineCollapsed                     option.Value[bool]
	InlineIndent                        option.Value[float64]
	TriggerSubMenuAction                Trigger
	SubMenuOpenDelay, SubMenuCloseDelay option.Value[float64]
	ForceSubMenuRender                  bool
	TabIndex                            option.Value[int]
	PopupContainer                      string
	BuiltinPlacements                   map[string]tooltip.Align
	ItemIcon, ExpandIcon                any
	OverflowedIndicator                 content.Node
	PopupRender                         PopupRenderer
	Tooltip                             any
	ClassNames                          semantic.ClassNames
	Styles                              semantic.Styles
	Style                               semantic.Style
	ResolveSemantic                     semantic.Resolver
	OnClick                             event.Binding[Info]
	OnSelect, OnDeselect                event.Binding[SelectInfo]
	OnOpenChange                        event.Binding[OpenChange]
	OnKeyDown                           event.Binding[event.DOMEvent]
}
type Ref struct{ id string }

func NewRef(id string) Ref        { return Ref{id: id} }
func (r Ref) ID() string          { return r.id }
func (r Ref) Focus() event.Action { return refAction{r} }

type refAction struct{ ref Ref }

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("menu: zero Ref")
	}
	return event.NewCommand[any]("component.focus", a.ref.id, nil).JSON(ctx)
}
