package spin

import (
	"context"
	"fmt"
	"io"
	"maps"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
)

// PercentCSS is the current, unclamped numeric percent for Spin's semantic styles.
// For example, use "calc(" + PercentCSS + " / 100)" as an opacity value.
// BindPercent and AutoPercent update it locally without rerunning Go callbacks.
const PercentCSS = "var(--antgo-spin-percent)"

// PercentIndicator renders the current percentage as text. Use it as
// Props.RenderIndicator. Explicit values retain their precision and auto
// progress displays whole percentages. An omitted percent has no label.
func PercentIndicator(attrs templ.Attributes, _ templ.Component) templ.Component {
	root := maps.Clone(attrs)
	if root == nil {
		root = templ.Attributes{}
	}
	root["data-antgo-spin-percent-text"] = "true"
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		text := ""
		if value, ok := root["percent"]; ok {
			n, ok := value.(float64)
			if !ok {
				return fmt.Errorf("spin: expected a numeric percent")
			}
			text = themeengine.NumberString(n) + "%"
		}
		return element.HTML("span")(root, contents.Render(content.Text(text), nil)).Render(ctx, w)
	})
}

// Scope the variable to its owner, including during SSR and before a delayed
// spinner appears. Keep the ordinary immutable stylesheet for all other spins.
func percentCSS(css, id string, hasPercent bool, percent float64) string {
	if !hasPercent || !strings.Contains(css, PercentCSS) {
		return css
	}
	return css + `[data-antgo-component="spin"][data-antgo-semantic-owner="` + semanticstyles.Quote(id) + `"]{--antgo-spin-percent:` + themeengine.NumberString(percent) + `;}`
}
