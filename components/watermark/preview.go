package watermark

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"math"
	"regexp"
	"strconv"
	"unicode/utf8"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/rendering"
)

// The initial SVG does not have browser font metrics. Use explicit dimensions
// when supplied and let Canvas take over after the document fonts load.
type preview struct {
	pattern, fill, family, weight, fontStyle, image         string
	width, height, tileWidth, tileHeight, x, y, size, angle float64
	lines                                                   []wireText
}

var svgColor = regexp.MustCompile(`^(?:#[0-9a-fA-F]{3,8}|[A-Za-z]+|(?:rgb|hsl)a?\([0-9.% ,/+-]+\))$`)

func choosePreview(ctx context.Context, scope *render.Scope, id string, p Props, w wireConfig, inherited rendering.Mode) (rendering.Mode, templ.Component, error) {
	ok := w.Bindings == nil && (w.Image == "" || w.Width != nil && w.Height != nil)
	if w.Font.Color != nil && (w.Font.Color.Value == nil || !svgColor.MatchString(*w.Font.Color.Value)) {
		ok = false
	}
	for _, line := range w.Content {
		f := line.Font
		if f.Color != nil || f.FontStyle != nil || f.TextAlign != nil || f.FontFamily != nil || f.FontWeight != nil || f.FontSize != nil {
			ok = false
		}
	}
	var size float64
	if w.Font.FontSize != nil && (json.Unmarshal(w.Font.FontSize, &size) != nil || size <= 0) {
		ok = false
	}
	if w.Font.TextAlign != nil && *w.Font.TextAlign != "center" {
		ok = false
	}
	policy := render.PreferBrowser
	if !ok {
		policy = render.BrowserOnly
	}
	mode, err := render.ResolveMode(p.RenderMode, inherited, policy)
	if err != nil {
		return "", nil, fmt.Errorf("watermark: %w (Server requires static centered text or a sized image)", err)
	}
	if mode == rendering.Browser {
		return mode, templ.NopComponent, nil
	}
	theme, err := configuration.CurrentStyle(ctx)
	if err != nil {
		return "", nil, err
	}
	if size == 0 {
		size, ok = theme.Token["fontSizeLG"].(float64)
		if !ok {
			return "", nil, fmt.Errorf("watermark: Server requires numeric fontSizeLG")
		}
	}
	fill, _ := theme.Token["colorFill"].(string)
	v := preview{lines: w.Content, image: w.Image, size: size, pattern: semanticstyles.ID(id + "-watermark-pattern"), angle: p.Rotate.Or(-22), fill: fill, family: "sans-serif", weight: "400", fontStyle: "normal"}
	if w.Font.FontFamily != nil {
		v.family = *w.Font.FontFamily
	}
	if w.Font.FontStyle != nil {
		v.fontStyle = *w.Font.FontStyle
	}
	if w.Font.FontWeight != nil {
		if w.Font.FontWeight[0] == '"' {
			if err = json.Unmarshal(w.Font.FontWeight, &v.weight); err != nil {
				return "", nil, err
			}
		} else {
			v.weight = string(w.Font.FontWeight)
		}
	}
	if w.Font.Color != nil {
		v.fill = *w.Font.Color.Value
	}
	if !svgColor.MatchString(v.fill) {
		return "", nil, fmt.Errorf("watermark: Server requires a solid color")
	}
	width := 120.
	for _, line := range w.Content {
		width = math.Max(width, float64(utf8.RuneCountInString(line.Text))*size)
	}
	v.width = p.Width.Or(width)
	v.height = p.Height.Or(math.Max(1, float64(len(w.Content))) * (size + 3))
	at := func(pair []float64, index int, def float64) float64 {
		if index < len(pair) {
			return pair[index]
		}
		return def
	}
	gx, gy := at(p.Gap, 0, 100), at(p.Gap, 1, 100)
	v.tileWidth, v.tileHeight = v.width+gx, v.height+gy
	if v.width <= 0 || v.height <= 0 || v.tileWidth <= 0 || v.tileHeight <= 0 {
		return "", nil, fmt.Errorf("watermark: Server requires positive tile dimensions")
	}
	v.x = at(p.Offset, 0, gx/2) - gx/2
	v.y = at(p.Offset, 1, gy/2) - gy/2
	if err = scope.ClaimID(v.pattern); err != nil {
		return "", nil, err
	}
	z, explicit := p.ZIndex.Get()
	if !explicit {
		base, ok := theme.Token["zIndexPopupBase"].(float64)
		if !ok {
			return "", nil, fmt.Errorf("watermark: Server requires numeric zIndexPopupBase")
		}
		z = base - 1
	}
	css := `[id="` + semanticstyles.Quote(id) + `"]>[data-antgo-watermark-preview]{position:absolute;inset:0;pointer-events:none;z-index:` + strconv.FormatFloat(z, 'f', -1, 64) + `}`
	return mode, initialWatermark(v), scope.RegisterStyle(semanticstyles.ID(id)+"-preview", id+":preview", css)
}
