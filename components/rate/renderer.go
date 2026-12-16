package rate

import (
	"context"
	"fmt"
	"io"
	"math"
	"net/http"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
)

// RendererConfig identifies a version of the application's character logic.
type RendererConfig struct {
	Version string
}

type rendererRequest struct {
	Version  string   `json:"version"`
	Value    *float64 `json:"value"`
	Focused  bool     `json:"focused"`
	Disabled bool     `json:"disabled"`
}

type rendererState struct {
	version, bank string
	binding       event.Binding[rendererRequest]
	request       *rendererRequest
}

// Renderer prepares interactive Go characters using the latest displayed
// rating. The browser owns pointer, focus and controlled value state.
type Renderer struct {
	props    Props
	source   rendererState
	endpoint *event.Endpoint[rendererRequest]
}

// NewRenderer registers no routes automatically. Mount the returned endpoint
// on its Path and render Rate() in the page.
func NewRenderer(path string, props Props, config RendererConfig) (*Renderer, error) {
	id := props.Ref.ID()
	if id == "" || strings.ContainsAny(id, " \t\r\n\x00") || props.ID != "" && props.ID != id {
		return nil, fmt.Errorf("rate: Renderer requires a stable Ref matching ID")
	}
	if config.Version == "" || len(config.Version) > 512 || strings.ContainsRune(config.Version, '\x00') {
		return nil, fmt.Errorf("rate: Renderer requires a version of at most 512 bytes")
	}
	if err := validate(props); err != nil {
		return nil, err
	}
	_, fn, err := character(props.Character)
	if err != nil {
		return nil, err
	}
	if fn == nil && props.CharacterRender == nil {
		return nil, fmt.Errorf("rate: Renderer requires CharacterFunc or CharacterRender")
	}
	r := &Renderer{props: cloneProps(props), source: rendererState{bank: id + "-render", version: config.Version}}
	endpoint, err := event.NewEndpoint(path, func(_ context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != r.source.version {
			return event.Result{}, fmt.Errorf("rate: obsolete renderer version")
		}
		if n := request.Value; n != nil && (math.IsNaN(*n) || math.IsInf(*n, 0) || math.Abs(*n) > 9007199254740991) {
			return event.Result{}, fmt.Errorf("rate: invalid renderer value")
		}
		frame := r.source
		frame.request = &request
		return event.Result{Fragments: []event.Fragment{event.Replace(frame.bank, newRate(r.props, &frame))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(r.source.bank))
	if err != nil {
		return nil, err
	}
	r.endpoint = endpoint
	r.source.binding = endpoint.Binding()
	return r, nil
}

func (r *Renderer) Path() string                                       { return r.endpoint.Path() }
func (r *Renderer) ServeHTTP(w http.ResponseWriter, req *http.Request) { r.endpoint.ServeHTTP(w, req) }
func (r *Renderer) Rate() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id := r.source.bank
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, "[id=\""+semanticstyles.Quote(id)+"\"]{display:contents}"); err != nil {
			return err
		}
		return render.Region(id, newRate(r.props, &r.source)).Render(ctx, w)
	})
}
