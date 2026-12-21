package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/option"
)

// Demo: chinese-space
func ChineseSpace() templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true},
		button.New(button.Props{Type: button.Primary, AutoInsertSpace: option.Some(false)}, antgo.Text("确定")),
		button.New(button.Props{Type: button.Primary, AutoInsertSpace: option.Some(true)}, antgo.Text("确定")),
	)
}
