package buttondemo

const buttonExample = `import (
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/button"
    "github.com/a-h/templ"
)

func SaveButton() templ.Component {
    return button.New(button.Props{Type: button.Primary}, antgo.Text("保存"))
}`

const buttonPartsExample = `button.New(button.Props{
    ClassNames: button.Semantic{Root: "save-button"},
    Styles: semantic.Styles{
        "content": {"font-weight": "600"},
    },
}, antgo.Text("保存"))`

const buttonTokenExample = `config.Provider(config.Props{
    Theme: &theme.Config{
        Components: map[string]theme.Component{
            "Button": {Token: theme.Token{"iconGap": 6, "fontWeight": 500}},
        },
    },
}, button.New(button.Props{Type: button.Primary}, antgo.Text("保存")))`
