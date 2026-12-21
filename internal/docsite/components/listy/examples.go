package listydemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/listy"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"strconv"
)

type item struct {
	ID    int    `json:"id"`
	Label string `json:"label"`
}

func numbered(count int) listy.Props[item] {
	items := make([]item, count)
	for i := range items {
		items[i] = item{i, fmt.Sprintf("Item %d", i)}
	}
	return listy.Props[item]{
		RowKey:     "id",
		Items:      items,
		Height:     option.Some(400.0),
		ItemRender: func(_ context.Context, r item, _ int) (content.Node, error) { return content.Text(r.Label), nil },
	}
}

// Demo: basic
func Basic() templ.Component {
	return listy.New(numbered(20))
}

// Demo: virtual
func Virtual() templ.Component {
	p := numbered(10000)
	p.Virtual = option.Some(true)
	return listy.New(p)
}

func groups(key func(item) any) *listy.Group[item] {
	return &listy.Group[item]{
		Key: key,
		Title: func(_ context.Context, v value.Value, _ []item) (content.Node, error) {
			var label string
			if err := v.Decode(&label); err != nil {
				return content.Node{}, err
			}
			return content.Text(label), nil
		},
	}
}

// Demo: horizontal
func Horizontal() templ.Component {
	p := numbered(1000)
	p.Virtual = option.Some(true)
	p.Sticky = true
	p.ScrollWidth = option.Some(1000.0)
	p.Style = semantic.Style{"max-width": "600px", "width": "100%"}
	p.Group = groups(func(r item) any { start := r.ID / 50 * 50; return fmt.Sprintf("User %d - %d", start, start+49) })
	p.ItemRender = func(_ context.Context, r item, _ int) (content.Node, error) {
		cell := func(value string) templ.Component {
			return element.HTML("span")(nil, antgo.Text(value))
		}
		status, color := "Inactive", "default"
		if r.ID%2 == 1 {
			status, color = "Active", "green"
		}
		return content.View(element.HTML("div")(
			templ.Attributes{"class": "demo-listy-contact"},
			antgo.Group(
				cell(fmt.Sprintf("User %d", r.ID)),
				cell(fmt.Sprintf("user.%d@ant.design", r.ID)),
				cell(fmt.Sprintf("No. %d Zhongshan Road, Xihu District, Hangzhou, Zhejiang", r.ID)),
				tag.New(tag.Props{Color: option.Some(color)}, antgo.Text(status)),
			),
		)), nil
	}
	return listy.New(p)
}

func initial(name string, index int) templ.Component {
	colors := []string{"#f56a00", "#7265e6", "#ffbf00", "#00a2ae", "#87d068"}
	return avatar.New(avatar.Props{
		Size:  "small",
		Body:  content.Text(name[:1]),
		Style: semantic.Style{"background-color": colors[index%len(colors)], "flex": "none"},
	})
}

// Demo: group
func Group() templ.Component {
	names := []string{
		"Aaron Baker",
		"Alice Adams",
		"Bella Carter",
		"Brian Diaz",
		"Chloe Evans",
		"Colin Foster",
		"Daisy Garcia",
		"David Hayes",
		"Elena Ingram",
		"Eric Jensen",
		"Fiona Kim",
		"Frank Lopez",
		"Grace Miller",
		"Gavin Nguyen",
		"Hannah Ortiz",
		"Henry Parker",
		"Iris Quincy",
		"Ivan Reed",
		"Jack Smith",
		"Julia Turner",
	}
	p := numbered(len(names))
	for i, name := range names {
		p.Items[i].Label = name
	}
	p.Sticky = true
	p.Group = groups(func(r item) any { return r.Label[:1] })
	p.ItemRender = func(_ context.Context, r item, _ int) (content.Node, error) {
		return content.View(flex.New(flex.Props{Align: "center", Gap: 8}, initial(r.Label, int(r.Label[0]-'A')), antgo.Text(r.Label))), nil
	}
	return listy.New(p)
}

func team() []string {
	return []string{"Olivia", "Liam", "Emma", "Noah", "Ava", "Ethan", "Sophia", "Lucas"}
}

// Demo: rich
func Rich() templ.Component {
	users := team()
	messages := []string{
		"commented on your merge request",
		"invited you to the quarterly planning review. Please confirm your availability before Friday so the agenda can be finalized in time.",
		"mentioned you in the design review thread",
		"assigned you a task that is due next Monday. It covers the remaining accessibility issues found in the latest audit.",
		"starred the report you shared yesterday",
		"requested changes on your pull request. Most of the comments are about naming and the test coverage of the new cache layer.",
	}
	p := numbered(12)
	p.ItemRender = func(_ context.Context, r item, _ int) (content.Node, error) {
		i := r.ID
		user := users[i%len(users)]
		heading := flex.New(
			flex.Props{Justify: "space-between", Gap: 8},
			element.New("strong", element.Props{}, antgo.Text(user)),
			antgo.Text(fmt.Sprintf("%02d:%02d", (8+i)%24, i*17%60)),
		)
		return content.View(flex.New(
			flex.Props{Gap: 16, Align: "flex-start"},
			initial(user, i%4),
			flex.New(
				flex.Props{Orientation: flex.Vertical, Flex: "auto", Style: semantic.Style{"min-width": "0"}},
				heading,
				antgo.Text(messages[i%len(messages)]),
			),
		)), nil
	}
	return listy.New(p)
}

// Demo: drag-sorting
func DragSorting() templ.Component {
	p := numbered(20)
	p.ItemRender = func(_ context.Context, r item, _ int) (content.Node, error) {
		return content.View(element.New(
			"div",
			element.Props{
				Class: "demo-listy-sortable",
				Style: semantic.Style{"cursor": "move"},
				Attrs: templ.Attributes{"draggable": "true"},
			},
			icons.HolderOutlined(), antgo.Text(" "+r.Label),
		)), nil
	}
	return listy.New(p)
}

// Demo: infinite
func Infinite(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "listy-loading-items"
	ref := listy.NewRef("listy-loading")
	var next event.Binding[button.Click]
	render := func(n int, more event.Binding[button.Click]) templ.Component {
		p := numbered(n)
		p.Ref = ref
		p.Virtual = option.Some(true)
		return antgo.Group(
			listy.New(p),
			button.New(
				button.Props{Type: button.Text, Block: true, Class: "demo-listy-load-next", Disabled: option.Some(!more.IsSet()), OnClick: more},
				antgo.Text(fmt.Sprintf("%d items loaded", n)),
			),
		)
	}
	for n := 1000; n > 50; n -= 50 {
		more := next
		ep, err := event.NewEndpoint[button.Click](
			"/actions/listy/page/"+strconv.Itoa(n),
			func(context.Context, button.Click) (event.Result, error) {
				return event.Result{
					Fragments: []event.Fragment{event.Replace(id, render(n, more))},
					Commands:  []event.Command{event.Send(ref.ScrollTo(listy.ScrollOptions{Key: n - 51, Align: "bottom"}))},
				}, nil
			},
			event.WithRegions(id),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(ep.Path(), app.EventHandler(ep))
		next = ep.Binding()
	}
	return antgo.Region(id, render(50, next)), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	users := team()
	p := numbered(len(users))
	for i, user := range users {
		p.Items[i].Label = user
	}
	p.Height = option.Some(260.0)
	p.Sticky = true
	p.Group = groups(func(r item) any { return []string{"Design", "Engineering", "Marketing"}[r.ID/3] })
	p.Styles = semantic.Styles{
		"root":        {"border": "1px solid #91caff", "border-radius": "8px"},
		"groupHeader": {"color": "#1677ff", "background": "#e6f4ff"},
		"item":        {"font-style": "italic"},
	}
	return listy.New(p)
}
