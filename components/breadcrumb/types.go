// Package breadcrumb provides route breadcrumbs and the legacy child declarations.
package breadcrumb

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type ClickOptions struct{ PreventDefault, StopPropagation bool }

// MenuItem retains ordinary Menu item capabilities, with Breadcrumb's title/path adapter.
type MenuItem struct {
	menu.Item
	Title content.Node
	Path  string
	Href  option.Value[string]
}
type Menu struct {
	Props menu.Props
	Items []MenuItem
}

type ItemType struct {
	Key        key.Value
	Type       string
	Href, Path option.Value[string]
	// Title accepts scalars, arrays, content.Node or a Go/templ element.
	Title            any
	BreadcrumbName   option.Value[string]
	Menu             *Menu
	DropdownProps    *dropdown.Props
	DropdownIcon     content.Node
	Class, PrefixCls string
	Style            semantic.Style
	Attrs            templ.Attributes
	OnClick          event.Binding[event.DOMEvent]
	ClickOptions     ClickOptions
	Separator        content.Node
	// Children is the deprecated routes-to-menu adapter, not nested breadcrumbs.
	Children   []ItemType
	legacyBody templ.Component
}
type ItemProps = ItemType
type SeparatorProps struct {
	Key       key.Value
	Separator content.Node
}
type ItemRenderer func(ItemType, map[string]any, []ItemType, []string) content.Node
type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Items, Routes                   []ItemType
	Params                          map[string]any
	// ParamOrder specifies insertion order for non-index keys; nil uses JSON's
	// deterministic map order. JavaScript still orders integer-index keys first.
	ParamOrder              []string
	Separator, DropdownIcon content.Node
	ItemRender              ItemRenderer
	ClassNames              semantic.ClassNames
	Styles                  semantic.Styles
	Style                   semantic.Style
	ResolveSemantic         semantic.Resolver
}
