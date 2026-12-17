package paginationdemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"
)

func total(info pagination.TotalInfo) content.Node {
	return content.Text(fmt.Sprintf("Total %g items", info.Total))
}

// Demo: basic
func Basic() templ.Component {
	return pagination.New(pagination.Props{DefaultCurrent: option.Some(1.0), Total: 50})
}

// Demo: align
func Align() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		pagination.New(pagination.Props{DefaultCurrent: option.Some(1.0), Total: 50, Align: "start"}),
		pagination.New(pagination.Props{DefaultCurrent: option.Some(1.0), Total: 50, Align: "center"}),
		pagination.New(pagination.Props{DefaultCurrent: option.Some(1.0), Total: 50, Align: "end"}),
	)
}

// Demo: more
func More() templ.Component {
	return pagination.New(pagination.Props{DefaultCurrent: option.Some(6.0), Total: 500})
}

// Demo: changer
func Changer() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		pagination.New(pagination.Props{DefaultCurrent: option.Some(3.0), Total: 500, ShowSizeChanger: true}),
		pagination.New(pagination.Props{DefaultCurrent: option.Some(3.0), Total: 500, Disabled: true, ShowSizeChanger: true}),
	)
}

// Demo: jump
func Jump() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		pagination.New(pagination.Props{DefaultCurrent: option.Some(2.0), Total: 500, ShowQuickJumper: true}),
		pagination.New(pagination.Props{DefaultCurrent: option.Some(2.0), Total: 500, Disabled: true, ShowQuickJumper: true}),
	)
}

// Demo: mini
func Mini(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	pager0, err := renderPages(mux, app, "pagination-mini-0", pagination.Props{Total: 50, Size: "small", ShowTotal: total})
	if err != nil {
		return nil, err
	}
	pager1, err := renderPages(
		mux,
		app,
		"pagination-mini-1",
		pagination.Props{
			Total:           50,
			Size:            "small",
			Disabled:        true,
			ShowQuickJumper: true,
			ShowSizeChanger: true,
			ShowTotal:       total,
		},
	)
	if err != nil {
		return nil, err
	}
	pager2, err := renderPages(mux, app, "pagination-mini-2", pagination.Props{Total: 50, Size: "large", ShowTotal: total})
	if err != nil {
		return nil, err
	}
	pager3, err := renderPages(
		mux,
		app,
		"pagination-mini-3",
		pagination.Props{
			Total:           50,
			Size:            "large",
			Disabled:        true,
			ShowQuickJumper: true,
			ShowSizeChanger: true,
			ShowTotal:       total,
		},
	)
	if err != nil {
		return nil, err
	}

	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Small")),
		pagination.New(pagination.Props{Total: 50, Size: "small"}),
		pagination.New(pagination.Props{Total: 50, Size: "small", ShowQuickJumper: true, ShowSizeChanger: true}),
		pager0,
		pager1,
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Large")),
		pagination.New(pagination.Props{Total: 50, Size: "large"}),
		pagination.New(pagination.Props{Total: 50, Size: "large", ShowQuickJumper: true, ShowSizeChanger: true}),
		pager2,
		pager3,
	), nil
}

// Demo: simple
func Simple() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		pagination.New(pagination.Props{DefaultCurrent: option.Some(2.0), Total: 50, Simple: true}),
		pagination.New(pagination.Props{
			DefaultCurrent: option.Some(2.0),
			Total:          50,
			Simple:         pagination.SimpleConfig{ReadOnly: option.Some(true)},
		}),
		pagination.New(pagination.Props{DefaultCurrent: option.Some(2.0), Total: 50, Disabled: true, Simple: true}),
	)
}

// Demo: total
func Total(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	pager0, err := renderPages(
		mux,
		app,
		"pagination-total-0",
		pagination.Props{Total: 85, DefaultPageSize: option.Some(20.0), DefaultCurrent: option.Some(1.0), ShowTotal: total},
	)
	if err != nil {
		return nil, err
	}
	pager1, err := renderPages(
		mux,
		app,
		"pagination-total-1",
		pagination.Props{
			Total:           85,
			DefaultPageSize: option.Some(20.0),
			DefaultCurrent:  option.Some(1.0),
			ShowTotal: func(info pagination.TotalInfo) content.Node {
				return content.Text(fmt.Sprintf("%g-%g of %g items", info.Range[0], info.Range[1], info.Total))
			},
		},
	)
	if err != nil {
		return nil, err
	}

	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		pager0,
		pager1,
	), nil
}

// Demo: all
func All(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	pager0, err := renderPages(
		mux,
		app,
		"pagination-all-0",
		pagination.Props{Total: 85, ShowQuickJumper: true, ShowSizeChanger: true, ShowTotal: total},
	)
	if err != nil {
		return nil, err
	}

	return pager0, nil
}

// Demo: controlled
func Controlled() templ.Component {
	current := state.New("pagination-page", 3.0)
	return pagination.New(pagination.Props{Total: 50, Bind: state.Bind(current)})
}

// Demo: itemRender
func ItemRender(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	pager0, err := renderPages(
		mux,
		app,
		"pagination-itemRender-0",
		pagination.Props{
			Total: 500,
			ItemRender: func(info pagination.ItemRenderInfo) content.Node {
				switch info.Type {
				case pagination.Prev:
					return info.Render(element.HTML("a"), antgo.Text("Previous"))
				case pagination.Next:
					return info.Render(element.HTML("a"), antgo.Text("Next"))
				}
				return info.Original
			},
		},
	)
	if err != nil {
		return nil, err
	}

	return pager0, nil
}

// Demo: components
func Components() templ.Component {
	return pagination.New(pagination.Props{
		Total:           500,
		DefaultCurrent:  option.Some(3.0),
		ShowSizeChanger: true,
		Components: pagination.Components{SizeChanger: func(info pagination.SizeChangerInfo) templ.Component {
			attrs := info.Attributes

			attrs["type"] = "number"
			attrs["min"] = "1"
			attrs["step"] = "1"
			attrs["aria-label"] = "Page Size"
			return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				if _, err := io.WriteString(w, "<input"); err != nil {
					return err
				}
				if err := templ.RenderAttributes(ctx, w, attrs); err != nil {
					return err
				}
				_, err := io.WriteString(w, ">")
				return err
			})
		}},
	})
}

// Demo: style-class
func StyleClass() templ.Component {
	style := semantic.Style{"border": "2px dashed #ccc", "padding": "8px"}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		pagination.New(pagination.Props{Total: 500, Style: style, Styles: semantic.Styles{"item": {"border-radius": "999px"}}}),
		pagination.New(pagination.Props{
			Total: 500,
			Size:  "small",
			Style: style,
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				if info.Props.(pagination.Props).Size == "small" {
					return semantic.Slots{Styles: semantic.Styles{"item": {"background-color": "rgba(200,200,200,0.3)", "margin-inline-end": "4px"}}}
				}
				return semantic.Slots{}
			},
		}),
	)
}

func renderPages(mux *http.ServeMux, app *antgo.App, id string, p pagination.Props) (templ.Component, error) {
	p.Ref = pagination.NewRef(id)
	renderer, err := pagination.NewRenderer("/queries/showcase/"+id, p, pagination.RendererConfig{Version: "v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return renderer.Pagination(), nil
}
