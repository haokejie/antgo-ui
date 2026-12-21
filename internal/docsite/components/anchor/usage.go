package anchordemo

const AnchorExample = `anchor.New(anchor.Props{
    Affix: false,
    Target: container.Element("article-scroll"),
    TargetOffset: option.Some(12.0),
    Items: []anchor.Item{
        {Key: key.String("intro"), Href: "#intro", Title: "介绍"},
        {Key: key.String("usage"), Href: "#usage", Title: "使用方法"},
    },
})`
