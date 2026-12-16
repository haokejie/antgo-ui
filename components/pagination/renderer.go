package pagination

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

// RendererConfig registers immutable Go sources for local pagination. Callbacks
// execute during SSR or an explicit query, not as browser JavaScript functions.
type RendererConfig struct {
	Version    string
	ItemRender func(context.Context, ItemRenderInfo) (content.Node, error)
	ShowTotal  func(context.Context, TotalInfo) (content.Node, error)
}
type rendererRequest struct {
	Version  string      `json:"version"`
	Current  value.Value `json:"current"`
	PageSize value.Value `json:"pageSize"`
}

func (rendererRequest) AntGoDataSchema() (json.RawMessage, error) {
	return protocol.Marshal("Codec", protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"version": {Kind: "string"}, "current": {Kind: "value"}, "pageSize": {Kind: "value"}}, Required: []string{"version", "current", "pageSize"}})
}
func rendererNumber(value value.Value) (any, error) {
	if value.Kind() == "null" {
		return nil, nil
	}
	if value.Kind() != "number" {
		return nil, fmt.Errorf("pagination: renderer requires numeric current and pageSize")
	}
	n, err := value.Float64()
	if err != nil || !finite(n) {
		return nil, fmt.Errorf("pagination: renderer requires finite safe numbers")
	}
	return n, nil
}

type rendererState struct {
	config  RendererConfig
	bank    string
	binding event.Binding[rendererRequest]
	request *rendererRequest
}
type Renderer struct {
	props    Props
	source   *rendererState
	endpoint *event.Endpoint[rendererRequest]
}

func NewRenderer(path string, props Props, config RendererConfig) (*Renderer, error) {
	if props.Ref.ID() == "" || strings.ContainsAny(props.Ref.ID(), " \t\r\n\x00") {
		return nil, fmt.Errorf("pagination: Renderer requires a stable Ref")
	}
	if props.ID != "" && props.ID != props.Ref.ID() {
		return nil, fmt.Errorf("pagination: ID and Renderer Ref disagree")
	}
	if config.Version == "" || len(config.Version) > 512 || strings.ContainsRune(config.Version, '\x00') {
		return nil, fmt.Errorf("pagination: Renderer requires a source version of at most 512 bytes")
	}
	if props.ItemRender != nil && config.ItemRender != nil || props.ShowTotal != nil && config.ShowTotal != nil {
		return nil, fmt.Errorf("pagination: duplicate renderer callback source")
	}
	r := &Renderer{props: clone(props), source: &rendererState{config: config, bank: props.Ref.ID() + "-render"}}
	endpoint, err := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != r.source.config.Version {
			return event.Result{}, fmt.Errorf("pagination: obsolete renderer source")
		}
		if _, err := rendererNumber(request.Current); err != nil {
			return event.Result{}, err
		}
		if _, err := rendererNumber(request.PageSize); err != nil {
			return event.Result{}, err
		}
		p := clone(r.props)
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
func (r *Renderer) Path() string { return r.endpoint.Path() }
func (r *Renderer) ServeHTTP(w http.ResponseWriter, request *http.Request) {
	r.endpoint.ServeHTTP(w, request)
}
func (r *Renderer) Pagination() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		selector := "[id=\"" + semanticstyles.Quote(r.source.bank) + "\"]"
		if err = scope.RegisterStyle(semanticstyles.ID(r.source.bank), r.source.bank, selector+"{display:contents}"); err != nil {
			return err
		}
		return render.Region(r.source.bank, New(r.props)).Render(ctx, w)
	})
}
func (s *rendererState) wire(ctx context.Context) (map[string]any, error) {
	binding, err := control.Event(ctx, s.binding)
	if err != nil {
		return nil, err
	}
	if binding == nil {
		return nil, fmt.Errorf("pagination: missing renderer binding")
	}
	return map[string]any{"version": s.config.Version, "bank": s.bank, "binding": *binding}, nil
}
