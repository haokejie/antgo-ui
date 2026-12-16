package masonry

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"io"
	"net/http"
	"strings"
)

type RendererConfig[T any] struct {
	Version    string
	ItemRender func(context.Context, ItemInfo[T]) (content.Node, error)
}
type rendererRequest struct {
	Version string    `json:"version"`
	Columns []float64 `json:"columns"`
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

// NewRenderer 为实测列号变化提供 HTTP ItemRender。
// Native SSR 不执行 ItemRender；Go 为每个需要回调的角色按 column=0 预备一次内容，
// live 根节点仍为空且高度为 0。挂载后测量真实内容，列号变化时才请求新的 Go 内容。
func NewRenderer[T any](path string, props Props[T], configuration RendererConfig[T]) (*Renderer[T], error) {
	if props.Ref.id == "" || strings.ContainsAny(props.Ref.id, " \t\r\n\x00") {
		return nil, fmt.Errorf("masonry: Renderer needs a stable Ref")
	}
	if props.ID != "" && props.ID != props.Ref.id {
		return nil, fmt.Errorf("masonry: ID and Ref disagree")
	}
	if configuration.Version == "" || len(configuration.Version) > 512 || strings.ContainsRune(configuration.Version, '\x00') {
		return nil, fmt.Errorf("masonry: Renderer needs a version of at most 512 bytes")
	}
	if props.ItemRender != nil && configuration.ItemRender != nil {
		return nil, fmt.Errorf("masonry: duplicate ItemRender")
	}
	r := &Renderer[T]{props: cloneProps(props), source: &rendererState{version: configuration.Version, bank: props.Ref.id + "-render"}}
	if configuration.ItemRender != nil {
		r.props.ItemRender = func(info ItemInfo[T]) content.Node {
			return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				node, err := configuration.ItemRender(ctx, info)
				if err != nil {
					return err
				}
				return contents.Render(node, nil).Render(ctx, w)
			}))
		}
	}
	endpoint, err := event.NewEndpoint(path, func(ctx context.Context, q rendererRequest) (event.Result, error) {
		if q.Version != r.source.version || len(q.Columns) != len(r.props.Items) {
			return event.Result{}, fmt.Errorf("masonry: obsolete renderer source")
		}
		for _, column := range q.Columns {
			if !finite(column) {
				return event.Result{}, fmt.Errorf("masonry: nonfinite renderer column")
			}
		}
		p := cloneProps(r.props)
		state := *r.source
		state.request = &q
		p.renderer = &state
		return event.Result{Fragments: []event.Fragment{event.Replace(state.bank, New(p))}}, nil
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
func (r *Renderer[T]) Masonry() templ.Component {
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
		return nil, fmt.Errorf("masonry: missing renderer binding")
	}
	return map[string]any{"version": s.version, "bank": s.bank, "binding": *b}, nil
}
