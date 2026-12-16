// Package collapse groups content in expandable panels.
package collapse

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Collapsible string

const (
	Header   Collapsible = "header"
	Icon     Collapsible = "icon"
	Disabled Collapsible = "disabled"
)

type Placement string

const (
	Start Placement = "start"
	End   Placement = "end"
)

type Change = []string
type ItemClick = string
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Item struct {
	Key                        key.Value
	ID, Class, HeaderClass     string
	Label, Body, Extra         content.Node
	Collapsible                Collapsible
	ShowArrow, DestroyOnHidden option.Value[bool]
	ForceRender                bool
	Style                      semantic.Style
	ClassNames                 semantic.ClassNames
	Styles                     semantic.Styles
	Attrs                      templ.Attributes
	Events                     event.DOMEvents
	OnItemClick                event.Binding[ItemClick]
}
type PanelProps struct {
	Item
	Header, Children content.Node
	PrefixCls        string
	// Disabled is the deprecated native attribute; Collapsible controls interaction.
	Disabled option.Value[bool]
}
type ExpandIconInfo struct {
	IsActive               bool
	Index                  int
	Key                    string
	Header                 content.Node
	Class                  string
	ClassName, HeaderClass string
	Style                  semantic.Style
	ShowArrow, ForceRender bool
	Extra                  content.Node
	Collapsible            Collapsible
	ClassNames             semantic.ClassNames
	Styles                 semantic.Styles
	// Icon forwards the native arrow class to one actual HTML/SVG root.
	Icon func(element.Renderer, templ.Attributes, content.Node) content.Node
}
type expandContext struct{ info ExpandIconInfo }
type expandContextKey struct{}

// ExpandInfo supplies the finite panel state to a Provider's registered expand-icon renderer.
func ExpandInfo(ctx context.Context) (ExpandIconInfo, bool) {
	state, ok := ctx.Value(expandContextKey{}).(expandContext)
	return state.info, ok
}

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Items                           []Item
	// ActiveKey and DefaultActiveKey accept a scalar or a list of string/number keys.
	// nil means undeclared; option.Null[any]() explicitly supplies a controlled empty value.
	ActiveKey, DefaultActiveKey                     any
	BindActiveKey                                   state.Binding[[]string]
	Accordion, Ghost                                bool
	Bordered, DestroyOnHidden, DestroyInactivePanel option.Value[bool]
	ExpandIconPlacement, ExpandIconPosition         Placement
	ExpandIcon                                      func(ExpandIconInfo) content.Node
	Size                                            config.Size
	Collapsible                                     Collapsible
	OnChange                                        event.Binding[Change]
	ClassNames                                      semantic.ClassNames
	Styles                                          semantic.Styles
	Style                                           semantic.Style
	ResolveSemantic                                 semantic.Resolver
}
