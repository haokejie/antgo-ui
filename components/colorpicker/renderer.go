package colorpicker

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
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
type rendererState struct {
	version, bank string
	binding       event.Binding[rendererRequest]
	request       *rendererRequest
}
type Renderer struct {
	props    Props
	source   *rendererState
	endpoint *event.Endpoint[rendererRequest]
}

func NewRenderer(path string, p Props, c RendererConfig) (*Renderer, error) {
	id := p.ID

	if id == "" || strings.ContainsAny(id, " \t\r\n\x00") {
		return nil, fmt.Errorf("colorpicker: Renderer needs a stable ID")
	}
	if c.Version == "" || len(c.Version) > 512 {
		return nil, fmt.Errorf("colorpicker: Renderer needs a source Version")
	}
	r := &Renderer{props: clone(p), source: &rendererState{version: c.Version, bank: id + "-render"}}
	endpoint, e := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != r.source.version || request.State.Kind() != "object" || request.RenderContext.Kind() != "object" {
			return event.Result{}, fmt.Errorf("colorpicker: invalid renderer request")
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
func (r *Renderer) Path() string { return r.endpoint.Path() }
func (r *Renderer) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.endpoint.ServeHTTP(w, req)
}
func (r *Renderer) ColorPicker() templ.Component {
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
func (s *rendererState) wire(ctx context.Context) (map[string]any, error) {
	b, e := control.Event(ctx, s.binding)
	if e != nil {
		return nil, e
	}
	if b == nil {
		return nil, fmt.Errorf("colorpicker: missing Renderer binding")
	}
	return map[string]any{"version": s.version, "bank": s.bank, "binding": b}, nil
}
