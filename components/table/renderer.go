package table

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"net/http"
	"strings"
)

type rendererRequest struct {
	Version       string      `json:"version"`
	State         value.Value `json:"state"`
	RenderContext value.Value `json:"renderContext"`
}
type rendererState[T any] struct {
	version, bank string
	binding       event.Binding[rendererRequest]
	request       *rendererRequest
}
type Renderer[T any] struct {
	props    Props[T]
	source   *rendererState[T]
	endpoint *event.Endpoint[rendererRequest]
}

func NewRenderer[T any](path string, p Props[T], c RendererConfig[T]) (*Renderer[T], error) {
	id := p.ID
	if p.Ref.ID() != "" {
		if id != "" && id != p.Ref.ID() {
			return nil, fmt.Errorf("table: ID and Ref disagree")
		}
		id = p.Ref.ID()
	}
	if id == "" || strings.ContainsAny(id, " \t\r\n\x00") {
		return nil, fmt.Errorf("table: Renderer needs a stable ID")
	}
	if c.Version == "" || len(c.Version) > 512 {
		return nil, fmt.Errorf("table: Renderer needs a source Version")
	}
	r := &Renderer[T]{props: clone(p), source: &rendererState[T]{version: c.Version, bank: id + "-render"}}
	endpoint, e := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != r.source.version || request.State.Kind() != "object" || request.RenderContext.Kind() != "object" {
			return event.Result{}, fmt.Errorf("table: invalid renderer request")
		}
		raw, err := request.RenderContext.JSON()
		if err != nil {
			return event.Result{}, err
		}
		view, err := protocol.Decode[protocol.TableRenderContext]("TableRenderContext", raw)
		if err != nil {
			return event.Result{}, err
		}
		if err = validateScreens(view); err != nil {
			return event.Result{}, err
		}
		p := clone(r.props)
		source := *r.source
		source.request = &request
		p.renderer = &source
		return event.Result{Fragments: []event.Fragment{event.Replace(source.bank, New(p))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(r.source.bank))
	if e != nil {
		return nil, e
	}
	r.endpoint = endpoint
	r.source.binding = endpoint.Binding()
	r.props.renderer = r.source
	return r, nil
}
func (r *Renderer[T]) Path() string { return r.endpoint.Path() }
func (r *Renderer[T]) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.endpoint.ServeHTTP(w, req)
}
func (r *Renderer[T]) Table() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		s, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		selector := "[id=\"" + semanticstyles.Quote(r.source.bank) + "\"]"
		if e = s.RegisterStyle(semanticstyles.ID(r.source.bank), r.source.bank, selector+"{display:contents}"); e != nil {
			return e
		}
		return render.Region(r.source.bank, New(r.props)).Render(ctx, w)
	})
}
func (s *rendererState[T]) wire(ctx context.Context) (map[string]any, error) {
	b, e := control.Event(ctx, s.binding)
	if e != nil {
		return nil, e
	}
	if b == nil {
		return nil, fmt.Errorf("table: missing Renderer binding")
	}
	return map[string]any{"version": s.version, "bank": s.bank, "binding": b}, nil
}
