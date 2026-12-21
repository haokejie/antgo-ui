package tourdemo

const TourExample = `opened := state.New("guide-open", false)
antgo.Group(
    button.New(button.Props{
        OnClick: event.Do[button.Click](state.Set(opened, true)),
    }, antgo.Text("开始引导")),
    tour.New(tour.Props{
        BindOpen: state.Bind(opened), DefaultOpen: option.Some(false),
        Steps: []tour.Step{
            {Target: tour.Target{ID: "save-button"},
                Title: content.Text("保存"),
                Description: content.Text("在这里保存当前内容。")},
        },
    }),
)`
