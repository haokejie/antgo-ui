// Package notification 提供独立 Holder、通知命令与真实 Go 内容来源。
package notification

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Placement string

const (
	Top         Placement = "top"
	TopLeft     Placement = "topLeft"
	TopRight    Placement = "topRight"
	Bottom      Placement = "bottom"
	BottomLeft  Placement = "bottomLeft"
	BottomRight Placement = "bottomRight"
)

type Type string

const (
	SuccessType Type = "success"
	InfoType    Type = "info"
	WarningType Type = "warning"
	ErrorType   Type = "error"
)

// Duration 用 option.Some[any](秒数/false) 指定，option.Null[any]() 禁止自动关闭。
// 未指定继承 Holder；Holder 的默认值是 4.5 秒。
type Duration = option.Value[any]

type ClosableConfig struct {
	Enabled option.Value[bool]
	// Disabled 保留原生配置；固定 Notification 合并后不把此值传给实际按钮。
	Disabled  option.Value[bool]
	CloseIcon content.Node
	Attrs     templ.Attributes
	OnClose   event.Binding[struct{}]
}

type StackConfig struct{ Threshold option.Value[float64] }

type Args struct {
	Key                                                        key.Value
	Title, Message, Description, Actions, Btn, Icon, CloseIcon content.Node
	Type                                                       Type
	Duration                                                   Duration
	Placement                                                  Placement
	ShowProgress, PauseOnHover                                 option.Value[bool]
	// Closable 接受 bool、content.Null() 或 ClosableConfig；disabled 按固定上游不传给关闭按钮。
	Closable         any
	Class, Role      string
	Attrs            templ.Attributes
	Style            semantic.Style
	ClassNames       semantic.ClassNames
	Styles           semantic.Styles
	ResolveSemantic  semantic.Resolver
	OnClick, OnClose event.Binding[struct{}]
}

type HolderProps struct {
	ID, Class, PrefixCls            string
	Ref                             Ref
	Key                             key.Value
	Top, Bottom, MaxCount           option.Value[float64]
	Placement                       Placement
	Duration                        Duration
	ShowProgress, PauseOnHover, RTL option.Value[bool]
	// GetContainer 接受 CSS selector 或 container.Ref；省略时使用 Provider 容器，再回退 body。
	GetContainer any
	// Stack 接受 bool 或 StackConfig；默认启用，threshold 为 3。
	Stack           any
	BindStack       state.Binding[bool]
	BindThreshold   state.Binding[float64]
	CloseIcon       content.Node
	Closable        any
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	ResolveSemantic semantic.Resolver
	// Sources 为有限的 Go 内容声明。每项需要唯一 Key，通过 Ref.OpenSource 打开。
	Sources  []Args
	renderer *rendererState
}

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Role struct {
	Owner string
	Key   key.Value
	Part  string
}
type roleKey struct{}

// ContentRole 标明当前执行的 Go 内容角色；每个来源的每个有效角色只准备一次。
func ContentRole(ctx context.Context) (Role, bool) {
	r, ok := ctx.Value(roleKey{}).(Role)
	return r, ok
}
