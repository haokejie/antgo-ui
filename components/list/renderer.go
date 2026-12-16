package list

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"io"
	"net/http"
	"strings"
)

type RendererConfig[T any] struct {
	Version    string
	RenderItem func(context.Context, T, int) (templ.Component, error)
}
type rendererRequest struct {
	Version  string  `json:"version"`
	Current  float64 `json:"current"`
	PageSize float64 `json:"pageSize"`
}
type rendererState struct {
	version, bank string
	binding       event.Binding[rendererRequest]
	request       *rendererRequest
}
type Renderer[T any] struct {
	props    Props[T]
	source   *rendererState
	endpoint *event.Endpoint[rendererRequest]
}

// NewRenderer 为分页中的 Go RenderItem 提供明确 HTTP 来源，不在浏览器伪执行 Go 函数。
func NewRenderer[T any](path string, props Props[T], configuration RendererConfig[T]) (*Renderer[T], error) {
	if props.Ref.ID() == "" || strings.ContainsAny(props.Ref.ID(), " \t\r\n\x00") {
		return nil, fmt.Errorf("list: Renderer requires a stable Ref")
	}
	if props.ID != "" && props.ID != props.Ref.ID() {
		return nil, fmt.Errorf("list: ID and Ref disagree")
	}
	if configuration.Version == "" || len(configuration.Version) > 512 || strings.ContainsRune(configuration.Version, '\x00') {
		return nil, fmt.Errorf("list: Renderer requires a version of at most 512 bytes")
	}
	if props.Pagination == nil {
		return nil, fmt.Errorf("list: Renderer requires Pagination")
	}
	if props.RenderItem != nil && configuration.RenderItem != nil {
		return nil, fmt.Errorf("list: duplicate RenderItem source")
	}
	r := &Renderer[T]{props: cloneProps(props), source: &rendererState{version: configuration.Version, bank: props.Ref.ID() + "-render"}}
	if configuration.RenderItem != nil {
		r.props.RenderItem = func(item T, index int) templ.Component {
			return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				child, err := configuration.RenderItem(ctx, item, index)
				if err != nil {
					return err
				}
				if child == nil {
					return nil
				}
				return child.Render(ctx, w)
			})
		}
	}
	endpoint, err := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != r.source.version {
			return event.Result{}, fmt.Errorf("list: obsolete renderer source")
		}
		if !finite(request.Current) || !finite(request.PageSize) {
			return event.Result{}, fmt.Errorf("list: nonfinite pagination request")
		}
		p := cloneProps(r.props)
		s := *r.source
		s.request = &request
		p.renderer = &s
		return event.Result{Fragments: []event.Fragment{event.Replace(s.bank, New(p))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(r.source.bank))
	if err != nil {
		return nil, err
	}
	r.endpoint = endpoint
	r.source.binding = endpoint.Binding()
	r.props.renderer = r.source
	return r, nil
}
func (r *Renderer[T]) Path() string                                     { return r.endpoint.Path() }
func (r *Renderer[T]) ServeHTTP(w http.ResponseWriter, q *http.Request) { r.endpoint.ServeHTTP(w, q) }
func (r *Renderer[T]) List() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(r.source.bank), r.source.bank, "[id=\""+semanticstyles.Quote(r.source.bank)+"\"]{display:contents}"); err != nil {
			return err
		}
		return render.Region(r.source.bank, New(r.props)).Render(ctx, w)
	})
}
func (s *rendererState) wire(ctx context.Context) (map[string]any, error) {
	b, err := control.Event(ctx, s.binding)
	if err != nil {
		return nil, err
	}
	if b == nil {
		return nil, fmt.Errorf("list: missing renderer binding")
	}
	return map[string]any{"version": s.version, "bank": s.bank, "binding": *b}, nil
}
