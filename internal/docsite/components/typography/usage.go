package typographydemo

const TypographyExample = `typography.Title(typography.TitleProps{
    BlockProps: typography.BlockProps{
        Props: typography.Props{Content: content.Text("开始使用 AntGo UI")},
    },
    Level: option.Some(2.0),
})
typography.Paragraph(typography.ParagraphProps{
    Props: typography.Props{Content: content.Text("使用 Go / templ 组织正文。")},
    Copyable: true,
})`

const TypographyCopyExample = `mux.HandleFunc("/sources/report-copy", func(w http.ResponseWriter, r *http.Request) {
    if r.Method != http.MethodPost {
        w.WriteHeader(http.StatusMethodNotAllowed)
        return
    }
    w.Header().Set("Content-Type", "application/json; charset=utf-8")
    json.NewEncoder(w).Encode("本次复制的项目说明")
})
typography.Paragraph(typography.ParagraphProps{
    Props: typography.Props{Content: content.Text("复制项目说明")},
    Copyable: &typography.CopyConfig{
        Text: typography.CopyTextSource{
            URL: "/sources/report-copy",
            Headers: map[string]string{"X-Copy-Source": "report"},
        },
        Format: "text/plain",
    },
})
// 每次点击才 POST，来源不接收正文或 DOM 参数；响应必须是 JSON string。
// 空字符串沿原规则复制 children。Format 也可设为 text/html。`
