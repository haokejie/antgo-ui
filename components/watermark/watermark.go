// Package watermark draws tamper-resistant text and image watermarks in the browser.
package watermark

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
	"strings"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Matrix [6]float64
type ColorStop = protocol.WatermarkColorStop
type LinearGradient struct {
	X0, Y0, X1, Y1 float64
	Stops          []ColorStop
	Transform      *Matrix
}
type RadialGradient struct {
	X0, Y0, R0, X1, Y1, R1 float64
	Stops                  []ColorStop
	Transform              *Matrix
}
type ConicGradient struct {
	StartAngle, X, Y float64
	Stops            []ColorStop
	Transform        *Matrix
}
type Pattern struct {
	// Image and ElementID are mutually exclusive. ElementID refers to a real canvas/image/video.
	Image, ElementID string
	Repetition       string
	Transform        *Matrix
}
type Font struct {
	Color                any
	FontSize, FontWeight any
	FontStyle, TextAlign string
	FontFamily           option.Value[string]
}
type Text struct {
	Text string
	Font Font
}
type Remove struct{}
type Props struct {
	// RenderMode chooses browser Canvas or an initial static SVG.
	RenderMode                    rendering.Mode
	ID, Class, RootClass          string
	Ref                           Ref
	Key                           key.Value
	Attrs                         templ.Attributes
	Events                        event.DOMEvents
	Bind                          Bindings
	Content                       any
	Font                          Font
	Image                         string
	Width, Height, Rotate, ZIndex option.Value[float64]
	Gap, Offset                   []float64
	Inherit                       option.Value[bool]
	OnRemove                      event.Binding[Remove]
	Style                         semantic.Style
}

type wireFont = protocol.WatermarkFont
type wirePaint = protocol.WatermarkPaint
type wireText = protocol.WatermarkText
type wireConfig = protocol.WatermarkConfig

func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := cloneProps(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		ctx, body := render.Children(ctx, nodes)
		if err := validate(p); err != nil {
			return err
		}
		font, err := encodeFont(p.Font)
		if err != nil {
			return err
		}
		lines, err := encodeContent(p.Content)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Watermark
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		if defaults.Resolve.IsSet() || len(defaults.ClassNames) > 0 || len(defaults.Styles) > 0 {
			return fmt.Errorf("watermark: Provider supports Class and Style only")
		}
		state := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", semantic.Style{"position": "relative", "overflow": "hidden"}, defaults.Style, p.Style)}}
		if err = semanticstyles.Validate([]protocol.SemanticState{state}, "root"); err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("watermark: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, p.ID, "watermark", p.Key)
		if err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSS(id, []protocol.SemanticState{state})
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		remove, err := control.Event(ctx, p.OnRemove)
		if err != nil {
			return err
		}
		live, err := bindings(ctx, p)
		if err != nil {
			return err
		}
		wire := wireConfig{Bindings: live, Content: lines, Font: font, Image: p.Image, Width: number(p.Width), Height: number(p.Height), Rotate: number(p.Rotate), ZIndex: number(p.ZIndex), Gap: p.Gap, Offset: p.Offset, Inherit: p.Inherit.Or(true), Semantics: []protocol.SemanticState{state}, Events: events, OnRemove: remove}
		encoded, err := protocol.Marshal("WatermarkConfig", wire)
		if err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		classes := slices.DeleteFunc([]string{defaults.Class, p.Class, p.RootClass}, func(name string) bool { return name == "" })
		maps.Copy(attrs, templ.Attributes{"id": id, "class": strings.Join(classes, " "), "data-antgo-component": "watermark", "data-antgo-state-key": render.StateKey(p.ID, p.Key), "data-antgo-theme": theme, "data-antgo-props": string(encoded), "data-antgo-semantic-owner": id, "data-antgo-semantic-state": "static", "data-antgo-reset": "false"})
		mode, preview, err := choosePreview(ctx, scope, id, p, wire, settings.RenderMode)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		attrs["data-antgo-render-mode"] = string(mode)
		scope.Require("watermark")
		return template(attrs, render.Group(render.Group(body...), preview)).Render(ctx, w)
	})
}

func number(p option.Value[float64]) *float64 {
	if n, ok := p.Get(); ok {
		return &n
	}
	return nil
}
