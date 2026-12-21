package selectboxdemo

const SelectExample = `city := state.New("city", (*string)(nil))
selectbox.New(selectbox.Props[*string]{
    ID: "city-picker",
    Bind: state.Bind(city),
    AllowClear: true,
    Placeholder: "请选择城市",
    Options: []selectbox.Option{
        {Value: "beijing", Label: content.Text("北京")},
        {Value: "shanghai", Label: content.Text("上海")},
    },
})`

const SelectSearchExample = `optionLabel := expr.Get(expr.Get(expr.Value(), expr.Literal("option")), expr.Literal("label"))
query := expr.Get(expr.Value(), expr.Literal("inputValue"))
selectbox.New(selectbox.Props[*string]{
    Options: choices,
    ShowSearch: selectbox.SearchConfig{
        FilterOption: expr.Call("includes", expr.Lower(expr.String(optionLabel)), expr.Lower(query)),
    },
})`

const SelectDataExample = `selectbox.New(selectbox.Props[*string]{
    FieldNames: selectbox.FieldNames{Value: "code", Label: "name", Options: "cities", GroupLabel: "region"},
    ShowSearch: selectbox.SearchConfig{OptionFilterProp: []string{"name", "pinyin"}},
    Options: []selectbox.Option{{
        Data: map[string]any{"region": "华东"},
        Options: []selectbox.Option{
            {Data: map[string]any{"code": "hz", "name": "杭州", "pinyin": "hangzhou"}},
            {Data: map[string]any{"code": "sh", "name": "上海", "pinyin": "shanghai"}},
        },
    }},
})`

const SelectPlaceholderExample = `selectbox.New(selectbox.Props[*string]{
    Placeholder: content.View(element.HTML("strong")(nil,
        antgo.Text("请选择城市"))),
    Options: cities,
})`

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
