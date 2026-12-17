// Package typography 提供文本、标题、段落、链接及复制、编辑和省略操作。
package typography

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Type string

const (
	Secondary Type = "secondary"
	Success   Type = "success"
	Warning   Type = "warning"
	Danger    Type = "danger"
)

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Component                       string
	Direction                       config.Direction
	// Content 为单个原生 child；Nodes 显式声明多个 child。两者与普通 children 互斥。
	Content         content.Node
	Nodes           []content.Node
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}
type ActionsConfig struct{ Placement string }
type BlockProps struct {
	Props
	Type                                                    Type
	Disabled                                                bool
	Code, Mark, Underline, Delete, Strong, Keyboard, Italic bool
	Title                                                   option.Value[string]
	Actions                                                 *ActionsConfig
	Editable, Copyable, Ellipsis                            any
	// Shimmer 接受 bool 或 ShimmerConfig。
	Shimmer any
}
type TitleProps struct {
	BlockProps
	Level option.Value[float64]
}
type TextProps = BlockProps
type ParagraphProps = BlockProps
type LinkProps struct {
	BlockProps
	Href, Target, Rel option.Value[string]
}

type ShimmerConfig struct {
	// Duration 以秒计，传入一个数设置动画时长，传入 [2]float64 分别设置动画和等待时长。
	Duration any `json:"duration,omitempty"`
}

type CopyConfig struct {
	// Text 接受 string、同步 expr.Expression 或 CopyTextSource；nil 沿原生使用 children。
	Text           any
	Icon, Tooltips any
	Format         string
	TabIndex       option.Value[int]
	OnCopy         event.Binding[event.DOMEvent]
}

// CopyTextSource 在每次复制时 POST 到显式 HTTP 来源，响应必须是 JSON string。
// 它不在 SSR 时请求，也不向来源发送正文或浏览器 DOM；空字符串沿原生回退到 children。
type CopyTextSource struct {
	URL             string
	Headers         map[string]string
	WithCredentials bool
}
type EditConfig struct {
	Text                     option.Value[string]
	Editing                  option.Value[bool]
	EditingBind              state.Binding[bool]
	Icon, Tooltip, EnterIcon content.Node
	TriggerType              []string
	MaxLength                option.Value[int]
	AutoSize                 any // bool 或 input.AutoSizeOptions。
	TabIndex                 option.Value[int]
	OnStart, OnCancel, OnEnd event.Binding[struct{}]
	OnChange                 event.Binding[string]
}
type Expand struct {
	Event    event.DOMEvent `json:"event"`
	Expanded bool           `json:"expanded"`
}
type EllipsisConfig struct {
	RowsBind                  state.Binding[float64]
	Rows                      option.Value[float64]
	Expandable                any // bool 或 "collapsible"。
	Suffix                    option.Value[string]
	Symbol                    any // content.Node 或 func(bool) content.Node；两种状态各有独立内容角色。
	DefaultExpanded, Expanded option.Value[bool]
	ExpandedBind              state.Binding[bool]
	Tooltip                   any // bool、content.Node 或 tooltip.Props。
	OnExpand                  event.Binding[Expand]
	OnEllipsis                event.Binding[bool]
	// Measurement supplies an optional layout-equivalent probe for each rich child.
	// Without a factory, the browser measures an inert copy of the prepared child.
	Measurement func(Role) content.Node
}

// AutoSizeOptions 与真实 TextArea 使用同一配置类型。
type AutoSizeOptions = input.AutoSizeOptions
type Role struct {
	Owner, Part string
	Index       int
	Expanded    bool
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	r, ok := ctx.Value(roleKey{}).(Role)
	return r, ok
}
