// Package image 提供 Image、透明 PreviewGroup 与共享预览交互。
package image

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

// Transform 与固定 rc-image 的变换数据一致，位移单位为 CSS px。
type Transform struct {
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Rotate float64 `json:"rotate"`
	Scale  float64 `json:"scale"`
	FlipX  bool    `json:"flipX"`
	FlipY  bool    `json:"flipY"`
}
type TransformInfo struct {
	Transform Transform `json:"transform"`
	Action    string    `json:"action"`
}
type GroupOpenInfo struct {
	Open    bool    `json:"open"`
	Current float64 `json:"current"`
}
type ChangeInfo struct {
	Current  float64 `json:"current"`
	Previous float64 `json:"previous"`
}
type VisibleInfo struct {
	Visible  bool `json:"visible"`
	Previous bool `json:"previous"`
}
type GroupVisibleInfo struct {
	Visible  bool    `json:"visible"`
	Previous bool    `json:"previous"`
	Current  float64 `json:"current"`
}

// ImageInfo 保存预览来源，不把浏览器 HTMLElement 序列化为 Go 对象。
type ImageInfo struct {
	Src    string  `json:"src"`
	Alt    *string `json:"alt,omitempty"`
	Width  any     `json:"width,omitempty"`
	Height any     `json:"height,omitempty"`
}

// RenderInfo 描述所渲染的预览帧，Current 从 0 开始。
// Origin 可在自定义内容中使用一次。
type RenderInfo struct {
	Origin         content.Node
	Image          ImageInfo
	Transform      Transform
	Current, Total int
}
type ActionsInfo struct {
	Origin         content.Node
	Image          ImageInfo
	Transform      Transform
	Current, Total int
}

func (ActionsInfo) Attributes(action string) templ.Attributes {
	return templ.Attributes{"data-antgo-image-action": action}
}

type ProgressInfo struct {
	Origin  content.Node
	Percent *float64
}
type Progress struct {
	Percent option.Value[float64]
	Render  func(ProgressInfo) content.Node
}
type Placeholder struct{ Progress *Progress }
type Cover struct {
	Placement string
	Node      content.Node
}
type Mask struct {
	Enabled  option.Value[bool]
	Blur     option.Value[bool]
	Closable option.Value[bool]
}

// Preview 未指定时启用；传 false 关闭。Open/Visible 与 Bind 互斥，Visible 为旧别名。
type Preview struct {
	Open, Visible                 option.Value[bool]
	Bind                          state.Binding[bool]
	Src, Alt                      option.Value[string]
	ScaleStep, MinScale, MaxScale option.Value[float64]
	BindScaleStep                 state.Binding[float64]
	Wheel, Movable, FocusTrap     option.Value[bool]
	GetContainer                  any
	ZIndex                        option.Value[float64]
	Mask                          any
	Cover                         any
	CloseIcon                     content.Node
	RootClass, MaskClass          string
	MotionName                    option.Value[string]
	ClassNames                    semantic.ClassNames
	Styles                        semantic.Styles
	OnOpenChange                  event.Binding[bool]
	OnVisibleChange               event.Binding[VisibleInfo]
	AfterOpenChange               event.Binding[bool]
	OnTransform                   event.Binding[TransformInfo]
	// New 为各预览角色准备一次内容。NewRenderer 和 NewGroupRenderer
	// 按当前预览项及变换更新内容。
	ImageRender   func(RenderInfo) content.Node
	ActionsRender func(ActionsInfo) content.Node
	renderer      *previewRenderer
}

type Props struct {
	ID, Class, RootClass, PrefixCls, PreviewPrefixCls                                    string
	Ref                                                                                  Ref
	Key                                                                                  key.Value
	Attrs                                                                                templ.Attributes
	Events                                                                               event.DOMEvents
	Src                                                                                  string
	Alt                                                                                  option.Value[string]
	Width, Height                                                                        any
	CrossOrigin, Decoding, Loading, ReferrerPolicy, Sizes, SrcSet, UseMap, FetchPriority option.Value[string]
	Draggable                                                                            option.Value[bool]
	Fallback                                                                             option.Value[string]
	// Placeholder 接受 content.Node、bool 或 Placeholder。
	Placeholder any
	// Preview 接受 bool 或 Preview；nil 保留原生默认启用。
	Preview                             any
	Style, WrapperStyle                 semantic.Style
	ClassNames                          semantic.ClassNames
	Styles                              semantic.Styles
	ResolveSemantic                     semantic.Resolver
	OnClick, OnKeyDown, OnError, OnLoad event.Binding[event.DOMEvent]
}

// GroupItem 是显式 PreviewGroup 来源。未声明 Items 才使用实际子 Image 注册。
// 空 Items 保留空集合；Width/Height 不属于固定原生 Group 的来源白名单。
type GroupItem struct {
	Src                                                                                       string
	Alt, CrossOrigin, Decoding, Loading, ReferrerPolicy, Sizes, SrcSet, UseMap, FetchPriority option.Value[string]
	Draggable                                                                                 option.Value[bool]
}

func Sources(values ...string) []GroupItem {
	out := make([]GroupItem, len(values))
	for i, v := range values {
		out[i].Src = v
	}
	return out
}

type GroupPreview struct {
	Preview
	Current option.Value[float64]
	// Declare GroupProps.Items for current-dependent Go semantic callbacks.
	BindCurrent     state.Binding[float64]
	OnOpenChange    event.Binding[GroupOpenInfo]
	OnVisibleChange event.Binding[GroupVisibleInfo]
	OnChange        event.Binding[ChangeInfo]
	// CountRender 由 NewGroupRenderer 调用，current 从 1 开始。
	CountRender func(current, total float64) content.Node
}
type GroupProps struct {
	ID, PrefixCls, PreviewPrefixCls string
	Ref                             Ref
	Key                             key.Value
	Items                           []GroupItem
	Fallback                        option.Value[string]
	Preview                         any
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	ResolveSemantic                 semantic.Resolver
}
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type role struct{ Owner, Part string }
type roleKey struct{}

// ContentRole 隔离封面、占位、预览图片和操作栏的 Go 身份。
func ContentRole(ctx context.Context) (owner, part string, ok bool) {
	v, ok := ctx.Value(roleKey{}).(role)
	return v.Owner, v.Part, ok
}
