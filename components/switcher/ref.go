package switcher

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type refAction struct {
	ref  Ref
	kind string
}

func (r Ref) Focus() event.Action { return refAction{r, "component.focus"} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur"} }
func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("switcher: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}
