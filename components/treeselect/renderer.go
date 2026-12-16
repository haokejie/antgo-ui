package treeselect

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
	"strings"
)

type RendererConfig struct{ Version string }
type rendererRequest struct {
	Version       string      `json:"version"`
	State         string      `json:"state"`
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

// NewRenderer registers request-scoped Go display, search and tag rendering.
// Version must change whenever the captured Go source changes.
func NewRenderer[T any](path string, p Props[T], c RendererConfig) (*Renderer[T], error) {
	if p.Ref.ID() != "" {
		if p.ID != "" && p.ID != p.Ref.ID() {
			return nil, fmt.Errorf("treeselect: ID and Ref disagree")
		}
		p.ID = p.Ref.ID()
	}
	if p.ID == "" || strings.ContainsAny(p.ID, " \t\r\n\x00") {
		return nil, fmt.Errorf("treeselect: Renderer needs a stable ID")
	}
	if c.Version == "" || len(c.Version) > 512 {
		return nil, fmt.Errorf("treeselect: Renderer needs a source Version")
	}
	r := &Renderer[T]{props: clone(p), source: &rendererState[T]{version: c.Version, bank: p.ID + "-render"}}
	endpoint, e := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != r.source.version || !json.Valid([]byte(request.State)) || request.RenderContext.Kind() != "object" {
			return event.Result{}, fmt.Errorf("treeselect: invalid renderer request")
		}
		p := clone(r.props)
		source := *r.source
		source.request = &request
		p.renderer = &source
		return event.Result{Fragments: []event.Fragment{event.Replace(source.bank, build(p))}}, nil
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
func (r *Renderer[T]) TreeSelect() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		selector := "[id=\"" + semanticstyles.Quote(r.source.bank) + "\"]"
		if e = scope.RegisterStyle(semanticstyles.ID(r.source.bank), r.source.bank, selector+"{display:contents}"); e != nil {
			return e
		}
		return render.Region(r.source.bank, build(r.props)).Render(ctx, w)
	})
}
func (s *rendererState[T]) wire(ctx context.Context) (*protocol.TreeSelectRenderer, error) {
	binding, e := control.Event(ctx, s.binding)
	if e != nil {
		return nil, e
	}
	if binding == nil {
		return nil, fmt.Errorf("treeselect: missing Renderer binding")
	}
	return &protocol.TreeSelectRenderer{Version: s.version, Bank: s.bank, Binding: *binding}, nil
}
