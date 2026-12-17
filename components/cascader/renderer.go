package cascader

import (
	"context"
	"encoding/json"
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
	"reflect"
	"strings"
)

type RendererConfig struct{ Version string }
type rendererRequest struct {
	Version       string      `json:"version"`
	State         string      `json:"state"`
	RenderContext value.Value `json:"renderContext"`
}
type rendererState[K, T any] struct {
	version, bank string
	binding       event.Binding[rendererRequest]
	request       *rendererRequest
}
type Renderer[K, T any] struct {
	props    props[K, T]
	source   *rendererState[K, T]
	endpoint *event.Endpoint[rendererRequest]
	multiple bool
}

// NewRenderer registers request-scoped Go display, search and tag rendering.
// Version must change whenever the captured Go source changes.
func NewRenderer[K, T any](path string, p props[K, T], c RendererConfig) (*Renderer[K, T], error) {
	if p.Ref.ID() != "" {
		if p.ID != "" && p.ID != p.Ref.ID() {
			return nil, fmt.Errorf("cascader: ID and Ref disagree")
		}
		p.ID = p.Ref.ID()
	}
	if p.ID == "" || strings.ContainsAny(p.ID, " \t\r\n\x00") {
		return nil, fmt.Errorf("cascader: Renderer needs a stable ID")
	}
	if c.Version == "" || len(c.Version) > 512 {
		return nil, fmt.Errorf("cascader: Renderer needs a source Version")
	}
	kind := reflect.TypeFor[T]()
	if kind.Kind() != reflect.Slice {
		return nil, fmt.Errorf("cascader: Renderer requires a path or paths type")
	}
	r := &Renderer[K, T]{props: clone(p), source: &rendererState[K, T]{version: c.Version, bank: p.ID + "-render"}, multiple: kind.Elem().Kind() == reflect.Slice}
	endpoint, e := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != r.source.version || !json.Valid([]byte(request.State)) || request.RenderContext.Kind() != "object" {
			return event.Result{}, fmt.Errorf("cascader: invalid renderer request")
		}
		p := clone(r.props)
		source := *r.source
		source.request = &request
		p.renderer = &source
		return event.Result{Fragments: []event.Fragment{event.Replace(source.bank, build(p, r.multiple, false))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(r.source.bank))
	if e != nil {
		return nil, e
	}
	r.endpoint = endpoint
	r.source.binding = endpoint.Binding()
	r.props.renderer = r.source
	return r, nil
}
func (r *Renderer[K, T]) Path() string { return r.endpoint.Path() }
func (r *Renderer[K, T]) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.endpoint.ServeHTTP(w, req)
}
func (r *Renderer[K, T]) Cascader() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		selector := "[id=\"" + semanticstyles.Quote(r.source.bank) + "\"]"
		if e = scope.RegisterStyle(semanticstyles.ID(r.source.bank), r.source.bank, selector+"{display:contents}"); e != nil {
			return e
		}
		return render.Region(r.source.bank, build(r.props, r.multiple, false)).Render(ctx, w)
	})
}
func (s *rendererState[K, T]) wire(ctx context.Context) (*protocol.CascaderRenderer, error) {
	binding, e := control.Event(ctx, s.binding)
	if e != nil {
		return nil, e
	}
	if binding == nil {
		return nil, fmt.Errorf("cascader: missing Renderer binding")
	}
	return &protocol.CascaderRenderer{Version: s.version, Bank: s.bank, Binding: *binding}, nil
}
