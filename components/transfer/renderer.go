package transfer

import (
	"context"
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

type SelectAllInfo struct{ SelectedCount, TotalCount int }

type RendererConfig[K any] struct {
	Version         string
	Footer          func(context.Context, ListInfo[K]) (content.Node, error)
	SelectAllLabels func(context.Context, ListInfo[K], SelectAllInfo) (content.Node, error)
	ListRender      func(context.Context, ListInfo[K]) (content.Node, error)
}

type rendererRequest struct {
	Version string      `json:"version"`
	Frame   value.Value `json:"frame"`
}

type transferRenderer[K any] struct {
	config RendererConfig[K]
	bank   string
	bind   event.Binding[rendererRequest]
	frame  *protocol.TransferRenderFrame
}

type Renderer[K any] struct {
	props    Props[K]
	endpoint *event.Endpoint[rendererRequest]
}

func NewRenderer[K any](path string, props Props[K], config RendererConfig[K]) (*Renderer[K], error) {
	if id := props.Ref.ID(); id != "" {
		if props.ID != "" && props.ID != id {
			return nil, fmt.Errorf("transfer: ID and Ref disagree")
		}
		props.ID = id
	}
	if props.ID == "" || strings.ContainsAny(props.ID, " \r\n\t\x00") || config.Version == "" || len(config.Version) > 512 {
		return nil, fmt.Errorf("transfer: Renderer requires a stable ID and Version")
	}
	if config.Footer == nil && config.SelectAllLabels == nil && config.ListRender == nil {
		return nil, fmt.Errorf("transfer: Renderer requires at least one content callback")
	}
	if config.Footer != nil && props.Footer != nil || config.SelectAllLabels != nil && props.SelectAllLabels != nil || config.ListRender != nil && props.ListRender != nil {
		return nil, fmt.Errorf("transfer: use one declaration per content slot")
	}
	props, err := cloneProps(props)
	if err != nil {
		return nil, err
	}
	source := &transferRenderer[K]{config: config, bank: props.ID + "-render"}
	endpoint, err := event.NewEndpoint(path, func(_ context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != config.Version {
			return event.Result{}, fmt.Errorf("transfer: invalid Renderer version")
		}
		descriptor, err := request.Frame.JSON()
		if err != nil {
			return event.Result{}, err
		}
		frame, err := protocol.Decode[protocol.TransferRenderFrame]("TransferRenderFrame", descriptor)
		if err != nil {
			return event.Result{}, err
		}
		current := *source
		current.frame = &frame
		next := props
		next.renderer = &current
		return event.Result{Fragments: []event.Fragment{event.Replace(source.bank, New(next))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(source.bank))
	if err != nil {
		return nil, err
	}
	source.bind = endpoint.Binding()
	props.renderer = source
	return &Renderer[K]{props: props, endpoint: endpoint}, nil
}

func (r *Renderer[K]) Path() string { return r.endpoint.Path() }
func (r *Renderer[K]) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.endpoint.ServeHTTP(w, req)
}
func (r *Renderer[K]) Transfer() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		bank := r.props.renderer.bank
		selector := "[id=\"" + semanticstyles.Quote(bank) + "\"]"
		if err = scope.RegisterStyle(semanticstyles.ID(bank), bank, selector+"{display:contents}"); err != nil {
			return err
		}
		return render.Region(bank, New(r.props)).Render(ctx, w)
	})
}

func (r *transferRenderer[K]) wire(ctx context.Context) (map[string]any, error) {
	bind, err := control.Event(ctx, r.bind)
	if err != nil {
		return nil, err
	}
	if bind == nil {
		return nil, fmt.Errorf("transfer: missing Renderer binding")
	}
	return map[string]any{"version": r.config.Version, "bank": r.bank, "binding": bind}, nil
}
