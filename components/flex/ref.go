package flex

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
)

// Ref points to the forwarded native HTMLElement, without an extra wrapper.
type Ref struct{ id string }

func NewRef(id string) Ref        { return Ref{id: id} }
func (r Ref) ID() string          { return r.id }
func (r Ref) Focus() event.Action { return refAction{r, "component.focus"} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur"} }

type refAction struct {
	ref  Ref
	kind string
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("flex: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}
