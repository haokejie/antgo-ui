package datepicker

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/pickerfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"io"
	"net/http"
	"strings"
)

type rendererRequest struct {
	RenderContext               *protocol.DatePickerRangeRenderContext `json:"renderContext,omitempty"`
	RangeValues                 *RangeValue                            `json:"rangeValues,omitempty"`
	RangePickerValues           *RangeValue                            `json:"rangePickerValues,omitempty"`
	RangeModes                  *[2]PanelMode                          `json:"rangeModes,omitempty"`
	ActiveIndex                 *int                                   `json:"activeIndex,omitempty"`
	rangePresent                bool
	Version                     string       `json:"version"`
	Value                       date.Value   `json:"value,omitempty"`
	Values                      []date.Value `json:"values,omitempty"`
	Disabled                    bool         `json:"disabled,omitempty"`
	ValueKind                   string       `json:"valueKind,omitempty"`
	ValueZone                   string       `json:"valueZone,omitempty"`
	ValueOffsetSeconds          *int         `json:"valueOffsetSeconds,omitempty"`
	valuePresent, valuesPresent bool
	PickerValue                 date.Value `json:"pickerValue,omitempty"`
	Mode                        PanelMode  `json:"mode,omitempty"`
	Now                         date.Value `json:"now"`
}

func (r *rendererRequest) UnmarshalJSON(raw []byte) error {
	type plain rendererRequest
	var parsed plain
	if e := json.Unmarshal(raw, &parsed); e != nil {
		return e
	}
	var fields map[string]json.RawMessage
	if e := json.Unmarshal(raw, &fields); e != nil {
		return e
	}
	*r = rendererRequest(parsed)
	_, r.valuePresent = fields["value"]
	_, r.valuesPresent = fields["values"]
	_, r.rangePresent = fields["rangeValues"]
	return nil
}

type rendererState struct {
	config          RendererConfig
	bank            string
	binding         event.Binding[rendererRequest]
	request         *rendererRequest
	tagRender       func(context.Context, TagInfo) (content.Node, error)
	panelComponents bool
}
type Renderer struct {
	props    Props
	source   *rendererState
	endpoint *event.Endpoint[rendererRequest]
}

func (c RendererConfig) cellRenderer() func(context.Context, date.Value, CellInfo) (content.Node, error) {
	if c.CellRender != nil || (c.DateRender == nil && c.MonthCellRender == nil) {
		return c.CellRender
	}
	return func(ctx context.Context, current date.Value, info CellInfo) (content.Node, error) {
		if info.Type == Date && c.DateRender != nil {
			return c.DateRender(ctx, current, info.Today)
		}
		if info.Type == Month && c.MonthCellRender != nil {
			return c.MonthCellRender(ctx, current, info.Locale)
		}
		return content.View(info.Origin()), nil
	}
}

func NewRenderer(path string, p Props, config RendererConfig) (*Renderer, error) {
	id := p.ID
	if p.Ref.ID() != "" {
		if id != "" && id != p.Ref.ID() {
			return nil, fmt.Errorf("datepicker: ID and Ref disagree")
		}
		id = p.Ref.ID()
	}
	if id == "" || strings.ContainsAny(id, " \t\r\n\x00") {
		return nil, fmt.Errorf("datepicker: Renderer requires a stable ID or Ref")
	}
	if config.Version == "" || len(config.Version) > 512 || strings.ContainsRune(config.Version, '\x00') {
		return nil, fmt.Errorf("datepicker: Renderer requires source Version")
	}
	config.CellRender = config.cellRenderer()
	r := &Renderer{props: clone(p), source: &rendererState{config: config, bank: id + "-render", panelComponents: len(p.Components.Panels) != 0}}
	endpoint, e := event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if request.Version != config.Version {
			return event.Result{}, fmt.Errorf("datepicker: obsolete renderer source")
		}
		if r.props.rangeState == nil && !validPanelMode(request.Mode, r.props.Mode.Or(Date) == Time) {
			return event.Result{}, fmt.Errorf("datepicker: invalid renderer mode")
		}
		if r.props.rangeState != nil {
			if e := validateRangeRenderContext(request.RenderContext); e != nil {
				return event.Result{}, e
			}
			if !request.rangePresent || request.valuePresent || request.valuesPresent || request.RangePickerValues == nil || request.RangeModes == nil || request.ActiveIndex == nil {
				return event.Result{}, fmt.Errorf("datepicker: range renderer requires only rangeValues")
			}
			_, family := pickerfamily.Consume(ctx)
			for _, mode := range request.RangeModes {
				if !validPanelMode(mode, family != nil) {
					return event.Result{}, fmt.Errorf("datepicker: invalid range renderer mode")
				}
			}
			if e := validRangePair(request.RangeValues); e != nil {
				return event.Result{}, e
			}
			if _, _, e := rangeRepresentation(r.props, request.RangeValues, &request); e != nil {
				return event.Result{}, e
			}
			for _, v := range request.RangePickerValues {
				if e := accepted(v, false); e != nil {
					return event.Result{}, e
				}
			}
			if *request.ActiveIndex < 0 || *request.ActiveIndex > 1 {
				return event.Result{}, fmt.Errorf("datepicker: invalid range index")
			}
		} else if r.props.multiple != nil {
			if !request.valuesPresent || request.valuePresent {
				return event.Result{}, fmt.Errorf("datepicker: multiple renderer requires only values")
			}
			if _, _, e := multipleRepresentation(r.props, request.Values, &request); e != nil {
				return event.Result{}, e
			}
		} else {
			if !request.valuePresent || request.valuesPresent {
				return event.Result{}, fmt.Errorf("datepicker: single renderer requires only value")
			}
			if e := accepted(request.Value, true); e != nil {
				return event.Result{}, e
			}
		}
		if r.props.rangeState == nil {
			if e := accepted(request.PickerValue, false); e != nil {
				return event.Result{}, e
			}
		}
		if e := accepted(request.Now, false); e != nil {
			return event.Result{}, e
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
func (r *Renderer) DatePicker() templ.Component {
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
	b, e := control.Event(ctx, s.binding)
	if e != nil {
		return nil, e
	}
	if b == nil {
		return nil, fmt.Errorf("datepicker: missing Renderer binding")
	}
	return map[string]any{"version": s.config.Version, "bank": s.bank, "binding": b, "cell": s.config.CellRender != nil || s.config.TimeCellRender != nil, "panel": s.config.PanelRender != nil || s.panelComponents, "footer": s.config.RenderExtraFooter != nil, "disabledDate": s.config.DisabledDate != nil, "tag": s.tagRender != nil}, nil
}
