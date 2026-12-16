package calendar

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"io"
	"net/http"
	"strings"
)

type rendererRequest struct {
	Version string     `json:"version"`
	Value   date.Value `json:"value"`
	Mode    Mode       `json:"mode"`
	Now     date.Value `json:"now"`
}
type cellRenderer = func(context.Context, date.Value, CellInfo) (content.Node, error)

func (c RendererConfig) cellRenderer(kind string) (cellRenderer, bool) {
	if c.FullCellRender != nil {
		return c.FullCellRender, true
	}
	inline, full := c.DateCellRender, c.DateFullCellRender
	if kind == "month" {
		inline, full = c.MonthCellRender, c.MonthFullCellRender
	}
	if full != nil {
		return func(ctx context.Context, v date.Value, _ CellInfo) (content.Node, error) { return full(ctx, v) }, true
	}
	if c.CellRender != nil {
		return c.CellRender, false
	}
	if inline != nil {
		return func(ctx context.Context, v date.Value, _ CellInfo) (content.Node, error) { return inline(ctx, v) }, false
	}
	return nil, false
}

func (c RendererConfig) hasCells() bool {
	days, _ := c.cellRenderer("date")
	months, _ := c.cellRenderer("month")
	return days != nil || months != nil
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

func NewRenderer(path string, p Props, config RendererConfig) (*Renderer, error) {
	id := p.ID
	if p.Ref.ID() != "" {
		if id != "" && id != p.Ref.ID() {
			return nil, fmt.Errorf("calendar: ID and Ref disagree")
		}
		id = p.Ref.ID()
	}
	if id == "" || strings.ContainsAny(id, " \t\r\n\x00") {
		return nil, fmt.Errorf("calendar: Renderer requires a stable ID or Ref")
	}
	if config.Version == "" || len(config.Version) > 512 || strings.ContainsRune(config.Version, '\x00') {
		return nil, fmt.Errorf("calendar: Renderer requires source Version")
	}
	r := &Renderer{props: clone(p), source: &rendererState{config: config, bank: id + "-render"}}
	endpoint, e := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != config.Version {
			return event.Result{}, fmt.Errorf("calendar: obsolete renderer source")
		}
		if request.Mode != Month && request.Mode != Year || !request.Value.IsValid() || !request.Now.IsValid() {
			return event.Result{}, fmt.Errorf("calendar: invalid renderer state")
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
func (r *Renderer) ServeHTTP(w http.ResponseWriter, request *http.Request) {
	r.endpoint.ServeHTTP(w, request)
}
func (r *Renderer) Calendar() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		selector := "[id=\"" + semanticstyles.Quote(r.source.bank) + "\"]"
		if e = scope.RegisterStyle(semanticstyles.ID(r.source.bank), r.source.bank, selector+"{display:contents}"); e != nil {
			return e
		}
		return render.Region(r.source.bank, New(r.props)).Render(ctx, w)
	})
}
func (s *rendererState) wire(ctx context.Context) (map[string]any, error) {
	binding, e := control.Event(ctx, s.binding)
	if e != nil {
		return nil, e
	}
	if binding == nil {
		return nil, fmt.Errorf("calendar: missing Renderer binding")
	}
	return map[string]any{"version": s.config.Version, "bank": s.bank, "binding": binding, "disabledDate": s.config.DisabledDate != nil}, nil
}
