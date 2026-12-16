package timepicker

import (
	"context"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/internal/pickerfamily"
	"io"
	"net/http"

	"github.com/a-h/templ"
)

type MultipleRef = datepicker.MultipleRef
type MultipleChange = datepicker.MultipleChange
type MultipleCalendarChange = datepicker.MultipleCalendarChange
type MultipleOk = datepicker.MultipleOk
type MultipleRendererConfig = datepicker.MultipleRendererConfig

type MultipleProps struct {
	datepicker.MultipleProps
	Time TimeOptions
}

func NewMultipleRef(id string) MultipleRef { return datepicker.NewMultipleRef(id) }

func Multiple(p MultipleProps) templ.Component {
	child := datepicker.Multiple(p.MultipleProps)
	frame := pickerfamily.Frame{Time: p.Time}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return child.Render(pickerfamily.With(ctx, frame), w)
	})
}

type MultipleRenderer struct {
	inner *datepicker.MultipleRenderer
	frame pickerfamily.Frame
}

func NewMultipleRenderer(path string, p MultipleProps, config MultipleRendererConfig) (*MultipleRenderer, error) {
	inner, err := datepicker.NewMultipleRenderer(path, p.MultipleProps, config)
	if err != nil {
		return nil, err
	}
	return &MultipleRenderer{inner: inner, frame: pickerfamily.Frame{Time: p.Time}}, nil
}

func (r *MultipleRenderer) Path() string { return r.inner.Path() }
func (r *MultipleRenderer) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.inner.ServeHTTP(w, req.WithContext(pickerfamily.With(req.Context(), r.frame)))
}
func (r *MultipleRenderer) Multiple() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return r.inner.Multiple().Render(pickerfamily.With(ctx, r.frame), w)
	})
}
