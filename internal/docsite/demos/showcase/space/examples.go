package spacedemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/popconfirm"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/timepicker"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"strconv"
)

// Demo: base
func Base() templ.Component {
	return space.New(
		space.Props{Wrap: true},
		antgo.Text("Space"),
		button.New(button.Props{Type: button.Primary}, antgo.Text("Button")),
		upload.New(
			upload.Props{BeforeUpload: upload.BeforeRule{Decision: upload.Keep}},
			button.New(button.Props{Icon: icons.UploadOutlined()}, antgo.Text("Click to Upload")),
		),
		popconfirm.New(
			popconfirm.Props{
				Title:      content.Text("Are you sure delete this task?"),
				OkText:     content.Text("Yes"),
				CancelText: content.Text("No"),
			},
			button.New(button.Props{}, antgo.Text("Confirm")),
		),
	)
}

// Demo: vertical
func Vertical() templ.Component {
	var cards []templ.Component
	for range 3 {
		cards = append(
			cards,
			card.New(
				card.Props{Title: content.Text("Card"), Size: "small"},
				element.New("p", element.Props{}, antgo.Text("Card content")),
				element.New("p", element.Props{}, antgo.Text("Card content")),
			),
		)
	}
	return space.New(space.Props{Orientation: "vertical", Size: "medium", Style: semantic.Style{"display": "flex"}}, cards...)
}

// Demo: size
func Size() templ.Component {

	const id = "space-size"
	current := "small"
	var options []radio.GroupOption[string]
	for _, label := range []string{"small", "medium", "large", "customize"} {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		radio.Group(radio.GroupProps[string]{ID: id + "-size", Options: options, DefaultValue: option.Some(&current)}),
		element.New("div", element.Props{ID: id + "-custom", Attrs: templ.Attributes{"hidden": true}},
			slider.New(slider.Props[float64]{AriaLabelForHandle: "Custom gap"})),
		space.New(space.Props{ID: id, Size: "small", Wrap: true},
			button.New(button.Props{Type: button.Primary}, antgo.Text("Primary")),
			button.New(button.Props{}, antgo.Text("Default")),
			button.New(button.Props{Type: button.Dashed}, antgo.Text("Dashed")),
			button.New(button.Props{Type: button.Link}, antgo.Text("Link")),
		))
}

// Demo: align
func Align() templ.Component {
	var rows []templ.Component
	for _, align := range []string{"center", "start", "end", "baseline"} {
		rows = append(
			rows,
			space.New(
				space.Props{Align: align, Style: semantic.Style{"padding": "4px", "border": "1px solid #1677ff"}},
				antgo.Text(align),
				button.New(button.Props{Type: button.Primary}, antgo.Text("Primary")),
				element.New(
					"div",
					element.Props{Style: semantic.Style{"padding": "32px 8px", "background-color": "rgba(150,150,150,.2)"}},
					antgo.Text("Block"),
				),
			),
		)
	}
	return flex.New(flex.Props{Wrap: true, Gap: "small"}, rows...)
}

// Demo: wrap
func Wrap() templ.Component {
	var items []templ.Component
	for range 20 {
		items = append(items, button.New(button.Props{}, antgo.Text("Button")))
	}
	return space.New(space.Props{Size: []any{8, 16}, Wrap: true}, items...)
}

// Demo: separator
func Separator() templ.Component {
	link := typography.Link(typography.LinkProps{}, antgo.Text("Link"))
	return space.New(space.Props{Separator: content.View(divider.New(divider.Props{Orientation: "vertical"}))}, link, link, link)
}

// Demo: compact
func Compact() templ.Component {
	field := func(width, value string) templ.Component {
		return input.New(input.Props{Style: semantic.Style{"width": width}, DefaultValue: option.Some(value)})
	}
	region := func() templ.Component {
		return selectbox.New(selectbox.Props[string]{
			DefaultValue: option.Some("Zhejiang"),
			Options: []selectbox.Option{
				{Value: "Zhejiang", Label: content.Text("Zhejiang")},
				{Value: "Jiangsu", Label: content.Text("Jiangsu")},
			},
		})
	}
	row := func(children ...templ.Component) templ.Component {
		return space.Compact(space.CompactProps{Block: true}, children...)
	}
	submit := button.New(button.Props{Type: button.Primary}, antgo.Text("Submit"))
	search := func(width, value string) templ.Component {
		return input.Search(input.SearchProps{Props: input.Props{Style: semantic.Style{"width": width}, DefaultValue: option.Some(value), AllowClear: true}})
	}
	return space.New(
		space.Props{Orientation: "vertical", Style: semantic.Style{"width": "100%"}},
		row(field("20%", "0571"), field("30%", "26888888")),
		space.Compact(space.CompactProps{Size: "small", Block: true}, field("calc(100% - 200px)", "https://ant.design"), submit),
		row(field("calc(100% - 200px)", "https://ant.design"), submit),
		row(
			field("65%", "git@github.com:ant-design/ant-design.git"),
			tooltip.New(tooltip.Props{Title: content.Text("copy git url")}, button.New(button.Props{}, icons.CopyOutlined())),
		),
		row(region(), field("50%", "Xihu District, Hangzhou")),
		row(search("30%", "0571"), search("50%", "26888888"), search("20%", "+1")),
		row(
			region(),
			field("50%", "input content"),
			inputnumber.New(inputnumber.Props[float64]{DefaultValue: option.Some(12.0)}),
		),
		row(field("50%", "input content"), datepicker.New(datepicker.Props{Style: semantic.Style{"width": "50%"}})),
		row(
			datepicker.Range(datepicker.RangeProps{}),
			field("30%", "input content"),
			button.New(button.Props{Type: button.Primary}, antgo.Text("Search")),
		),
		row(field("30%", "input content"), datepicker.Range(datepicker.RangeProps{})),
		row(region(), region()),
		row(
			region(),
			input.New(input.Props{Placeholder: "Minimum"}),
			space.Addon(space.AddonProps{}, antgo.Text("~")),
			input.New(input.Props{Placeholder: "Maximum"}),
		),
		row(timepicker.New(timepicker.Props{}), region()),
	)
}

func buttons(kind button.Type, prefix string, count int) []templ.Component {
	var out []templ.Component
	for i := range count {
		out = append(out, button.New(button.Props{Type: kind}, antgo.Text(prefix+strconv.Itoa(i+1))))
	}
	return out
}

// Demo: compact-buttons
func CompactButtons() templ.Component {
	var iconButtons []templ.Component
	for i, label := range []string{"Like", "Comment", "Star", "Heart", "Share", "Download", "More"} {
		glyph := []icons.Component{icons.LikeOutlined, icons.CommentOutlined, icons.StarOutlined, icons.HeartOutlined, icons.ShareAltOutlined, icons.DownloadOutlined, icons.EllipsisOutlined}[i]
		iconButtons = append(
			iconButtons,
			tooltip.New(
				tooltip.Props{Title: content.Text(label)},
				button.New(button.Props{Attrs: templ.Attributes{"aria-label": label}, Icon: glyph()}),
			),
		)
	}
	var rows = []templ.Component{space.Compact(space.CompactProps{}, iconButtons...)}
	for _, kind := range []button.Type{button.Primary, button.Default} {
		items := buttons(kind, "Button ", 4)
		for _, disabled := range []bool{true, false} {
			items = append(
				items,
				tooltip.New(
					tooltip.Props{Title: content.Text("Tooltip")},
					button.New(button.Props{Type: kind, Disabled: option.Some(disabled), Icon: icons.DownloadOutlined()}),
				),
			)
		}
		rows = append(rows, space.Compact(space.CompactProps{}, items...))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Style: semantic.Style{"overflow-x": "auto"}}, rows...)
}

// Demo: compact-button-vertical
func CompactButtonVertical() templ.Component {
	var rows []templ.Component
	for _, kind := range []button.Type{button.Default, button.Dashed, button.Primary} {
		rows = append(rows, space.Compact(space.CompactProps{Orientation: "vertical"}, buttons(kind, "Button ", 3)...))
	}
	return space.New(space.Props{Wrap: true}, rows...)
}

// Demo: style-class
func StyleClass() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		space.New(space.Props{
			Wrap:       true,
			Separator:  content.Text("•"),
			ClassNames: semantic.ClassNames{"root": "demo-space-root", "item": "demo-space-item", "separator": "demo-space-separator"},
			Styles: semantic.Styles{
				"root":      {"padding": "8px", "border": "1px dashed #ccc"},
				"separator": {"color": "red", "font-weight": "700"},
			},
		}, buttons(button.Default, "Styled Button ", 3)...),
		space.New(space.Props{
			Wrap: true,
			Size: "large",
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "#e6f7ff", "padding": "8px", "border-color": "#1890ff"}}}
			},
		}, buttons(button.Default, "Large Space Button ", 3)...),
	)
}
