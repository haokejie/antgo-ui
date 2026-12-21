package inputdemo

const inputExample = `input.New(input.Props{
    ID: "email", Prefix: content.Text("@"), AllowClear: true,
    ShowCount: true, MaxLength: option.Some(30),
    DefaultValue: option.Some("A😀B"),
    ClassNames: semantic.ClassNames{"input": "email-native"},
    Styles: semantic.Styles{"root": {"border-radius": "12px"}, "count": {"color": "var(--ant-color-primary)"}},
})`
