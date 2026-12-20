package docsite

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/table"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
)

type delivery struct {
	Key    string `json:"key"`
	City   string `json:"city"`
	Status string `json:"status"`
}

func deliveryTable(mode antgo.RenderMode) templ.Component {
	return table.New(table.Props[delivery]{
		ID:         "render-" + string(mode),
		RenderMode: mode,
		DataSource: []delivery{{"A01", "北京", "已签收"}, {"A02", "杭州", "运输中"}, {"A03", "广州", "待发货"}},
		Columns: []table.Column[delivery]{
			{Key: "key", DataIndex: "key", Title: nodes.Text("订单")},
			{Key: "city", DataIndex: "city", Title: nodes.Text("目的地")},
			{Key: "status", DataIndex: "status", Title: nodes.Text("状态")},
		},
		Pagination: table.PaginationConfig{DefaultPageSize: option.Some(2.0)},
	})
}

const renderExample = `// 应用默认策略
app, err := antgo.New(antgo.Options{RenderMode: antgo.Auto})
if err != nil {
    return err
}

// 报表页优先由 Go 生成首屏，局部交互区优先使用浏览器
page := antgo.PageProps{Config: config.Props{RenderMode: antgo.Server}}
controls := config.Provider(config.Props{RenderMode: antgo.Browser},
    slider.New(slider.Props[float64]{ID: "amount"}),
    qrcode.New(qrcode.Props{Value: "order-A01", RenderMode: antgo.Server}),
)
return app.Document(page, controls).Render(ctx, w)`

const tableExample = `type Order struct {
    Key  string
    City string
}

orders := table.New(table.Props[Order]{
    RenderMode: antgo.Browser,
    RowKey: "Key",
    DataSource: []Order{{Key: "A01", City: "北京"}, {Key: "A02", City: "杭州"}},
    Columns: []table.Column[Order]{
        {Key: "city", DataIndex: "City", Title: content.Text("目的地")},
    },
})`
