package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/config"
)

// Demo: color-variant
func ColorVariant() templ.Component {
	matrix := func(size config.Size) templ.Component {
		var rows []templ.Component
		for _, color := range []string{"default", "primary", "danger", "pink", "purple", "cyan"} {
			item := func(variant button.Variant, label string) templ.Component {
				return button.New(button.Props{Color: color, Variant: variant}, antgo.Text(label))
			}
			rows = append(rows, flex.New(flex.Props{Gap: "small", Wrap: true},
				item(button.Solid, "Solid"), item(button.Outlined, "Outlined"),
				item(button.DashedVariant, "Dashed"), item(button.Filled, "Filled"),
				item(button.TextVariant, "Text"), item(button.LinkVariant, "Link"),
			))
		}
		return config.Provider(config.Props{ComponentSize: size},
			flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, rows...),
		)
	}
	return grid.Row(grid.RowProps{},
		grid.Col(grid.ColProps{Span: 24, XXL: 0}, matrix(config.Small)),
		grid.Col(grid.ColProps{Span: 0, XXL: 24}, matrix(config.Medium)),
	)
}
