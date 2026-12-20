package table

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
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
	frame         *protocol.TableRenderContext
	state         value.Value
}
type Renderer[T any] struct {
	table    *declaration[T]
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
	r := &Renderer[T]{table: declare(p), source: &rendererState[T]{version: c.Version, bank: id + "-render"}}
	endpoint, e := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != r.source.version || request.State.Kind() != "object" || request.RenderContext.Kind() != "object" {
			return event.Result{}, fmt.Errorf("table: invalid renderer request")
		}
		source, err := r.source.withRequest(request)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(source.bank, r.table.component(source))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(r.source.bank))
	if e != nil {
		return nil, e
	}
	r.endpoint = endpoint
	r.source.binding = endpoint.Binding()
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
		return render.Region(r.source.bank, r.table.component(r.source)).Render(ctx, w)
	})
}
func (s *rendererState[T]) withRequest(request rendererRequest) (*rendererState[T], error) {
	raw, err := request.RenderContext.JSON()
	if err != nil {
		return nil, err
	}
	view, err := protocol.Decode[protocol.TableRenderContext]("TableRenderContext", raw)
	if err != nil {
		return nil, err
	}
	if err = validateScreens(view); err != nil {
		return nil, err
	}
	source := *s
	source.frame = &view
	source.state = request.State
	return &source, nil
}

func (s *rendererState[T]) apply(ctx context.Context, wire map[string]any) error {
	if s == nil {
		return nil
	}
	b, err := control.Event(ctx, s.binding)
	if err != nil {
		return err
	}
	if b == nil {
		return fmt.Errorf("table: missing Renderer binding")
	}
	wire["renderer"] = map[string]any{"version": s.version, "bank": s.bank, "binding": b}
	if s.frame == nil {
		return nil
	}
	state, err := s.state.JSON()
	if err != nil {
		return err
	}
	wire["renderState"] = state
	viewContext := s.frame
	selection, hasSelection := wire["selection"].(map[string]any)
	custom := hasSelection && (selection["renderCell"] == true || selection["renderColumnTitle"] == true)
	if (len(viewContext.SelectedKeys) != 0) != custom {
		return fmt.Errorf("table: renderer selectedKeys presence differs from selection content declaration")
	}
	if len(viewContext.SelectedKeys) != 0 {
		descriptor, ok := selection["codec"].(protocol.Codec)
		if !ok {
			return fmt.Errorf("table: missing selection codec for renderer context")
		}
		if err := codec.Validate(descriptor, viewContext.SelectedKeys); err != nil {
			return fmt.Errorf("table: renderer selectedKeys: %w", err)
		}
	}
	wire["renderContext"] = *viewContext
	return nil
}
