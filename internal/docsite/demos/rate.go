package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/rate"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"
	"strconv"
)

const RateExample = `rate.New(rate.Props{
    DefaultValue: option.Some(2.5),
    AllowHalf: true,
    Tooltips: []any{"很差", "较差", "一般", "满意", "非常满意"},
    OnChange: changed.Binding(),
})`

func RateScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	score := state.New("rate-live-score", 2.0)
	renderer, err := rate.NewRenderer("/queries/rate/character", rate.Props{
		Ref: rate.NewRef("rate-live"), Bind: state.Bind(score), AllowHalf: true,
		Character: rate.CharacterFunc(func(info rate.CharacterInfo) content.Node {
			value, err := info.Value.Float64()
			if err != nil {
				return content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return err }))
			}
			symbol := icons.HeartOutlined()
			if float64(info.Index) < value {
				symbol = icons.HeartFilled()
			}
			attrs := templ.Attributes{"data-score": strconv.FormatFloat(value, 'f', -1, 64), "data-focused": strconv.FormatBool(info.Focused), "aria-hidden": "true"}
			return content.View(element.HTML("span")(attrs, symbol))
		}),
	}, rate.RendererConfig{Version: "hearts@2"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return []Scenario{
		{ID: "rate-renderer", Title: "动态评分字符", Description: "悬停、点击或按方向键时，由 Go 根据当前分数更新心形图标。支持半分。", Content: renderer.Rate()},
		{ID: "rate-basic", Title: "基本评分", Description: "点击选择星级，再次点击相同星级可以清除。悬停可查看说明。", Content: rate.New(rate.Props{ID: "rate-normal-basic", DefaultValue: option.Some(3.0), Tooltips: []any{"很差", "较差", "一般", "满意", "非常满意"}})},
		{ID: "rate-half", Title: "半星", Description: "每颗星支持左右半区，初始值为 2.5。", Content: rate.New(rate.Props{ID: "rate-normal-half", AllowHalf: true, DefaultValue: option.Some(2.5)})},
		{ID: "rate-sizes", Title: "尺寸", Description: "支持小、默认和大三种尺寸。", Content: antgo.Group(
			rate.New(rate.Props{ID: "rate-normal-small", Size: config.Small, DefaultValue: option.Some(3.0)}),
			rate.New(rate.Props{ID: "rate-normal-medium", DefaultValue: option.Some(3.0)}),
			rate.New(rate.Props{ID: "rate-normal-large", Size: config.Large, DefaultValue: option.Some(3.0)}))},
		{ID: "rate-readonly", Title: "只读与自定义字符", Description: "只读评分展示既有结果；字符也可以代替默认星形。", Content: antgo.Group(
			rate.New(rate.Props{ID: "rate-normal-readonly", Disabled: option.Some(true), Value: option.Some(3.5), AllowHalf: true}),
			rate.New(rate.Props{ID: "rate-normal-character", Character: content.Text("好"), DefaultValue: option.Some(3.0)}))},
	}, nil
}
