// Package mentions provides a textarea with caret-anchored mention suggestions.
package mentions

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/popupcontent"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

// PopupRenderInfo provides the candidate menu as a single-use Origin.
type PopupRenderInfo = popupcontent.Info

type Option struct {
	// Data preserves additional JSON fields; typed fields only fill absent data.
	Data     any
	Value    option.Value[string]
	Key      option.Value[string]
	Label    content.Node
	Disabled bool
	Class    string
	Style    semantic.Style
}

type Change struct {
	Value string `json:"value"`
}
type Search struct {
	Text   string `json:"text"`
	Prefix string `json:"prefix"`
}
type Select struct {
	Option value.Value `json:"option"`
	Prefix string      `json:"prefix"`
}
type Clear struct{}
type Resize = input.Resize
type AutoSizeOptions = input.AutoSizeOptions
type ClearOptions = config.InputClearOptions
type FocusOptions = input.FocusOptions

type Mention struct {
	Prefix string `json:"prefix"`
	Value  string `json:"value"`
}
type MentionConfig struct {
	// Prefix accepts string or []string. Nil uses "@"; an empty slice stays empty.
	Prefix any
	Split  option.Value[string]
}

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }
func (r Ref) RootID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-root"
}
func (r Ref) Focus(options ...FocusOptions) event.Action { return input.NewRef(r.id).Focus(options...) }
func (r Ref) Blur() event.Action                         { return input.NewRef(r.id).Blur() }
func (r Ref) Select() event.Action                       { return input.NewRef(r.id).Select() }
func (r Ref) SetSelectionRange(start, end int, direction ...input.SelectionDirection) event.Action {
	return input.NewRef(r.id).SetSelectionRange(start, end, direction...)
}

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Value, DefaultValue             option.Value[string]
	Bind                            state.Binding[string]
	Prefix                          any
	Split                           option.Value[string]
	Options                         []Option
	// FilterOption accepts false or a synchronous expression with Value={input,option,prefix}.
	FilterOption any
	// ValidateSearch evaluates Value={text,split}; no HTTP runs during validation.
	ValidateSearch      expr.Expression
	Loading             bool
	Disabled            option.Value[bool]
	DisabledWhen        state.Condition
	ReadOnly, AutoFocus bool
	AutoSize            any
	Rows, MaxLength     option.Value[int]
	// Count 复用 Input 的计数、显示和超限表达式，输入法组合期间不截断。
	Count             *input.CountConfig
	Placeholder, Name string
	Attrs             templ.Attributes
	AllowClear        any
	NotFoundContent   content.Node
	Placement         string
	// PopupRender wraps the live candidate menu or replaces it when Origin is omitted.
	PopupRender                                                      popupcontent.Renderer
	PopupContainer                                                   string
	PopupClass                                                       string
	Size                                                             config.Size
	Variant                                                          config.Variant
	Status                                                           string
	HasStatus                                                        bool // An explicit empty Status suppresses the Form.Item status.
	Style                                                            semantic.Style
	ClassNames                                                       semantic.ClassNames
	Styles                                                           semantic.Styles
	ResolveSemantic                                                  semantic.Resolver
	OnChange                                                         event.Binding[Change]
	OnSearch                                                         event.Binding[Search]
	OnSelect                                                         event.Binding[Select]
	OnClear                                                          event.Binding[Clear]
	OnFocus, OnBlur, OnKeyDown, OnKeyUp, OnPressEnter, OnPopupScroll event.Binding[event.DOMEvent]
	OnResize                                                         event.Binding[Resize]
	Events                                                           event.DOMEvents
}
