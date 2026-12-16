package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/selectbox"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
)

const SelectRendererExample = `renderer, err := selectbox.NewRenderer("/actions/city-content",
    selectbox.Props[*string]{Ref: selectbox.NewRef("city"), Options: cities},
    selectbox.RendererConfig{
        Version: "cities-v1",
        Option: func(ctx context.Context, info selectbox.OptionRenderInfo) (content.Node, error) {
            return content.View(cityDetails(info)), nil
        },
    })
// Handle err, register once, then render renderer.Select().
mux.Handle(renderer.Path(), app.EventHandler(renderer))`

type selectRendererCity struct {
	Code   string `json:"code"`
	Name   string `json:"name"`
	Region string `json:"region"`
}

func SelectRendererScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	regions := []string{"华东", "华南", "华北", "西南"}
	options := make([]selectbox.Option, 1000)
	for i := range options {
		options[i] = selectbox.Option{Data: selectRendererCity{
			Code: fmt.Sprintf("city-%04d", i), Name: fmt.Sprintf("城市 %04d", i), Region: regions[i%len(regions)],
		}}
	}
	selected := "city-0038"
	renderer, err := selectbox.NewRenderer("/actions/select-renderer-cities", selectbox.Props[*string]{
		Ref: selectbox.NewRef("select89-renderer-cities"), Options: options,
		FieldNames:   selectbox.FieldNames{Value: "code", Label: "name"},
		DefaultValue: option.Some(&selected), ShowSearch: selectbox.SearchConfig{OptionFilterProp: []string{"name"}}, AllowClear: true,
		Placeholder: "搜索城市", Style: semantic.Style{"width": "320px", "max-width": "100%"},
	}, selectbox.RendererConfig{
		Version: "cities-v1",
		Option: func(_ context.Context, info selectbox.OptionRenderInfo) (nodes.Node, error) {
			var city selectRendererCity
			if err := info.Option.Decode(&city); err != nil {
				return nodes.Node{}, err
			}
			return nodes.View(flex.New(flex.Props{Gap: 8, Align: "center"},
				element.HTML("strong")(nil, antgo.Text(city.Name)),
				element.HTML("small")(nil, antgo.Text(city.Region)),
			)), nil
		},
		Label: func(_ context.Context, info selectbox.LabelRenderInfo) (nodes.Node, error) {
			var city selectRendererCity
			if err := info.Option.Decode(&city); err != nil {
				return nodes.Node{}, err
			}
			return nodes.View(element.HTML("strong")(nil, antgo.Text(city.Name))), nil
		},
		Popup: func(_ context.Context, info selectbox.PopupRenderInfo) (nodes.Node, error) {
			return nodes.View(antgo.Group(info.Origin(), element.New("div", element.Props{
				Style: semantic.Style{"padding": "8px 12px", "color": "var(--ant-color-text-secondary)", "border-top": "1px solid var(--ant-color-border-secondary)"},
			}, antgo.Text("共 1000 个城市，可输入名称搜索")))), nil
		},
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return []Scenario{{ID: "select-renderer-cities", Title: "自定义城市内容", Description: "搜索和浏览城市，在选项中查看所属地区。", Content: renderer.Select()}}, nil
}
