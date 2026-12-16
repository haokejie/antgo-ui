package content

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
	"net/http"
	"regexp"

	"github.com/a-h/templ"
)

// AsyncSource loads real Go content on first activation of a component slot.
// The ID identifies that slot and must be unique on the page.
type AsyncSource struct {
	id       string
	endpoint *event.Endpoint[struct{}]
}

var asyncID = regexp.MustCompile(`^[a-zA-Z0-9_-]+$`)

func NewAsyncSource(path, id string, load func(context.Context) (templ.Component, error)) (*AsyncSource, error) {
	if !asyncID.MatchString(id) || load == nil {
		return nil, fmt.Errorf("content: AsyncSource requires an ID and loader")
	}
	endpoint, err := event.NewEndpoint(path, func(ctx context.Context, _ struct{}) (event.Result, error) {
		body, err := load(ctx)
		if err != nil {
			return event.Result{}, err
		}
		if body == nil {
			return event.Result{}, fmt.Errorf("content: loader returned nil")
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(id, body)}}, nil
	}, event.WithKind(event.Query), event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	return &AsyncSource{id: id, endpoint: endpoint}, nil
}

func (s *AsyncSource) ID() string   { return s.id }
func (s *AsyncSource) Path() string { return s.endpoint.Path() }
func (s *AsyncSource) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	s.endpoint.ServeHTTP(w, req)
}
func (s *AsyncSource) Binding() event.Binding[struct{}] {
	if s.endpoint == nil {
		return event.Binding[struct{}]{}
	}
	return s.endpoint.Binding()
}

func (s *AsyncSource) Slot() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if s.endpoint == nil {
			return fmt.Errorf("content: uninitialized AsyncSource")
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		css := `[data-antgo-region][id="` + s.id + `"]{display:contents}`
		if err = scope.RegisterStyle(s.id+"-slot-style", s.id, css); err != nil {
			return err
		}
		return render.Region(s.id).Render(ctx, w)
	})
}
