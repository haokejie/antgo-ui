// Package listy provides ordinary, grouped and virtual lists with real Go content.
package listy

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
)

type Group[T any] struct {
	Key   func(T) any
	Title func(context.Context, value.Value, []T) (content.Node, error)
}

type Props[T any] struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Items                           []T
	// RowKey is a JSON field name, func(T) any or func(T, int) any. The index is the original item index.
	RowKey       any
	ItemRender   func(context.Context, T, int) (content.Node, error)
	Group        *Group[T]
	Height       option.Value[float64]
	ScrollWidth  option.Value[float64]
	RowHoverable option.Value[bool]
	// Virtual defaults to the Provider setting, then false.
	Virtual         option.Value[bool]
	Sticky          bool
	OnScroll        event.Binding[event.DOMEvent]
	Style           semantic.Style
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	ResolveSemantic semantic.Resolver
}

type Role struct {
	Owner, PhysicalOwner string
	Key, GroupKey        value.Value
	Index                int
	// Part is item, groupHeader or stickyHeader; sticky headers have separate identities.
	Part string
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	role, ok := ctx.Value(roleKey{}).(Role)
	return role, ok
}

type Ref struct{ id string }

func NewRef(id string) Ref                        { return Ref{id: id} }
func (r Ref) ID() string                          { return r.id }
func (r Ref) ScrollTo(config ...any) event.Action { return scrollAction{ref: r, config: config} }

type ScrollOptions struct {
	Key      any                   `json:"key,omitempty"`
	GroupKey any                   `json:"groupKey,omitempty"`
	Align    string                `json:"align,omitempty"`
	Offset   option.Value[float64] `json:"-"`
	Top      option.Value[float64] `json:"-"`
	Left     option.Value[float64] `json:"-"`
}
