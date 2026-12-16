package image

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

type RendererConfig struct{ Version string }

type previewImageSource struct {
	Src string  `json:"src"`
	Alt *string `json:"alt,omitempty"`
}

type previewFrame struct {
	Version   string             `json:"version"`
	Current   int                `json:"current"`
	Total     int                `json:"total"`
	Image     previewImageSource `json:"image"`
	Transform Transform          `json:"transform"`
	info      ImageInfo
}

type previewRenderer struct {
	version, bank string
	binding       event.Binding[previewFrame]
}

type Renderer struct {
	props    Props
	endpoint *event.Endpoint[previewFrame]
}
type GroupRenderer struct {
	props    GroupProps
	endpoint *event.Endpoint[previewFrame]
}

func imageRendererID(id string, ref Ref) (string, error) {
	if ref.ID() != "" {
		if id != "" && id != ref.ID() {
			return "", fmt.Errorf("image: ID and Ref disagree")
		}
		id = ref.ID()
	}
	if id == "" || strings.ContainsAny(id, " \r\n\t\x00") {
		return "", fmt.Errorf("image: Renderer requires a stable ID")
	}
	return id, nil
}

func NewRenderer(path string, p Props, cfg RendererConfig) (*Renderer, error) {
	p = cloneProps(p)
	id, err := imageRendererID(p.ID, p.Ref)
	if err != nil {
		return nil, err
	}
	q, enabled, err := preview(p.Preview)
	if err != nil {
		return nil, err
	}
	if !enabled {
		return nil, fmt.Errorf("image: Renderer requires Preview")
	}
	endpoint, source, err := newPreviewRenderer(path, id, p.PrefixCls, p.PreviewPrefixCls, q, nil, cfg, func(f *previewFrame) error {
		if f.Current != 0 || f.Total != 1 {
			return fmt.Errorf("image: invalid single preview frame")
		}
		f.info = ImageInfo{Src: q.Src.Or(p.Src), Alt: pointer(q.Alt), Width: p.Width, Height: p.Height}
		if f.info.Alt == nil {
			f.info.Alt = pointer(p.Alt)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	q.renderer = source
	p.Preview = q
	return &Renderer{props: p, endpoint: endpoint}, nil
}

func NewGroupRenderer(path string, p GroupProps, cfg RendererConfig) (*GroupRenderer, error) {
	p = cloneGroup(p)
	id, err := imageRendererID(p.ID, p.Ref)
	if err != nil {
		return nil, err
	}
	q, err := groupPreview(p.Preview)
	if err != nil {
		return nil, err
	}
	prefix := p.PrefixCls
	if prefix == "" {
		prefix = p.PreviewPrefixCls
	}
	endpoint, source, err := newPreviewRenderer(path, id, prefix, "", q.Preview, q.CountRender, cfg, func(f *previewFrame) error {
		if p.Items != nil {
			if f.Total != len(p.Items) {
				return fmt.Errorf("image: invalid preview group total")
			}
			item := p.Items[f.Current]
			f.info = ImageInfo{Src: item.Src, Alt: pointer(item.Alt)}
		}
		if alt := pointer(q.Alt); alt != nil {
			f.info.Alt = alt
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	q.renderer = source
	p.Preview = q
	return &GroupRenderer{props: p, endpoint: endpoint}, nil
}

func newPreviewRenderer(path, id, rootPrefix, previewPrefix string, p Preview, count func(float64, float64) content.Node, cfg RendererConfig, resolve func(*previewFrame) error) (*event.Endpoint[previewFrame], *previewRenderer, error) {
	if cfg.Version == "" || len(cfg.Version) > 512 || p.ImageRender == nil && p.ActionsRender == nil && count == nil {
		return nil, nil, fmt.Errorf("image: Renderer requires Version and at least one render callback")
	}
	source := &previewRenderer{version: cfg.Version, bank: id + "-live-preview"}
	endpoint, err := event.NewEndpoint(path, func(ctx context.Context, f previewFrame) (event.Result, error) {
		t := f.Transform
		if f.Version != cfg.Version || f.Total <= 0 || f.Current < 0 || f.Current >= f.Total ||
			!finite(t.X) || !finite(t.Y) || !finite(t.Rotate) || !finite(t.Scale) || t.Scale <= 0 {
			return event.Result{}, fmt.Errorf("image: invalid preview render frame")
		}
		f.info = ImageInfo{Src: f.Image.Src, Alt: f.Image.Alt}
		if err := resolve(&f); err != nil {
			return event.Result{}, err
		}
		if err := url(f.info.Src); err != nil {
			return event.Result{}, err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return event.Result{}, err
		}
		prefix, err := config.Prefix(ctx, "image", rootPrefix)
		if err != nil {
			return event.Result{}, err
		}
		preview := previewPrefix
		if preview == "" {
			preview = prefix + "-preview"
		}
		v := view{ID: id, Prefix: prefix, PreviewPrefix: preview}
		parts := previewPartsBank(v, p, f.info, settings.IconPrefixCls, settings.Direction == config.RTL, &f, count)
		payload := sourceTemplate(templ.Attributes{"data-antgo-image-live": id}, parts)
		return event.Result{Fragments: []event.Fragment{event.Replace(source.bank, payload)}}, nil
	}, event.WithKind(event.Query), event.WithRegions(source.bank))
	if err != nil {
		return nil, nil, err
	}
	source.binding = endpoint.Binding()
	return endpoint, source, nil
}

func (r *Renderer) Image() templ.Component { return New(r.props) }
func (r *Renderer) Path() string           { return r.endpoint.Path() }
func (r *Renderer) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.endpoint.ServeHTTP(w, req)
}
func (r *GroupRenderer) PreviewGroup(children ...templ.Component) templ.Component {
	return PreviewGroup(r.props, children...)
}
func (r *GroupRenderer) Path() string { return r.endpoint.Path() }
func (r *GroupRenderer) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.endpoint.ServeHTTP(w, req)
}

func (r *previewRenderer) wire(ctx context.Context) (*protocol.ImageRenderer, error) {
	binding, err := control.Event(ctx, r.binding)
	if err != nil {
		return nil, err
	}
	if binding == nil {
		return nil, fmt.Errorf("image: missing Renderer binding")
	}
	return &protocol.ImageRenderer{Version: r.version, Bank: r.bank, Binding: *binding}, nil
}

func previewRoot(v view, p Preview) templ.Component {
	if p.renderer == nil {
		return rootTemplate(v)
	}
	return render.Group(rootTemplate(v), render.Region(p.renderer.bank))
}
