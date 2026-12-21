package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
)

// Demo: multiple
func Multiple() templ.Component {
	ellipsis := icons.EllipsisOutlined()
	items := []menu.Item{
		{Key: key.String("1"), Label: content.Text("1st item")},
		{Key: key.String("2"), Label: content.Text("2nd item")},
		{Key: key.String("3"), Label: content.Text("3rd item")},
	}
	more := dropdown.New(dropdown.Props{
		Placement: dropdown.BottomRight,
		RenderTrigger: dropdown.ButtonTrigger(button.Props{
			Icon: ellipsis, Attrs: templ.Attributes{"aria-label": "More actions"},
		}),
		Menu: &menu.Props{Items: items},
	})
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small", Align: "flex-start"},
		button.New(button.Props{Type: button.Primary}, antgo.Text("primary")),
		button.New(button.Props{}, antgo.Text("secondary")),
		space.Compact(space.CompactProps{}, button.New(button.Props{}, antgo.Text("Actions")), more),
	)
}
