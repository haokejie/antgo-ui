// Package inputnumber 提供原生数值输入与精确十进制stringMode。
package inputnumber

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type Mode string

const (
	Input   Mode = "input"
	Spinner Mode = "spinner"
)

type ControlsConfig struct{ UpIcon, DownIcon content.Node }
type Change[T any] struct {
	Value T `json:"value"`
}
type Step struct {
	Value   value.Value `json:"value"`
	Offset  value.Value `json:"offset"`
	Type    string      `json:"type"`
	Emitter string      `json:"emitter"`
}
type Clear struct{}
type ClearOptions = config.InputClearOptions
type PressEnter = event.DOMEvent
type FocusOptions = input.FocusOptions
type Ref = input.Ref

func NewRef(id string) Ref { return input.NewRef(id) }

// NativeElementID identifies the outer InputNumber node. Ref.InputID returns
// the inner editable input used by the shared focus and selection commands.
func NativeElementID(ref Ref) string {
	if ref.ID() == "" {
		return ""
	}
	return ref.ID() + "-root"
}

// T使用实际Go模型类型。清空会产生null，可用*float64、*string或value.Value接收。
// StringMode 也支持 *value.BigInt 和 *value.Decimal，步长及边界用整数或十进制文本。
// Bind/OnChange会在SSR校验nullable与stringMode；无回调的静态声明仍可用普通标量。
type Props[T any] struct {
	ID, Class, RootClass, PrefixCls, Name, Placeholder string
	Ref                                                Ref
	Key                                                key.Value
	Attrs, RootAttrs                                   templ.Attributes
	Events, RootEvents                                 event.DOMEvents
	Value, DefaultValue                                option.Value[T]
	Bind                                               state.Binding[T]
	Disabled                                           option.Value[bool]
	DisabledWhen                                       state.Condition
	ReadOnly, AutoFocus, StringMode, ChangeOnWheel     bool
	Keyboard, ChangeOnBlur                             option.Value[bool]
	Mode                                               Mode
	Min, Max, Step                                     any
	Precision                                          option.Value[float64]
	DecimalSeparator                                   option.Value[string]
	// Formatter.Value为{value,info:{userTyping,input}}，Parser.Value为显示文本。
	// 两者为同步expr描述，不能传Go函数或脚本。
	Formatter, Parser                       expr.Expression
	AllowClear                              any
	OnClear                                 event.Binding[Clear]
	Controls                                any
	Prefix, Suffix, AddonBefore, AddonAfter content.Node
	Size                                    config.Size
	Variant                                 config.Variant
	Bordered                                option.Value[bool]
	Status                                  string
	HasStatus                               bool // An explicit empty Status suppresses the Form.Item status.
	Style                                   semantic.Style
	ClassNames                              semantic.ClassNames
	Styles                                  semantic.Styles
	ResolveSemantic                         semantic.Resolver
	OnChange                                event.Binding[Change[T]]
	OnInput                                 event.Binding[string]
	OnStep                                  event.Binding[Step]
	OnPressEnter                            event.Binding[PressEnter]
	legacyBefore, legacyAfter               bool
	preparedID                              string
}

type contentContext struct{ Owner, Role string }
type roleKey struct{}

func ContentRole(ctx context.Context) (owner, role string, ok bool) {
	v, ok := ctx.Value(roleKey{}).(contentContext)
	return v.Owner, v.Role, ok
}
