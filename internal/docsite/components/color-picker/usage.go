package colorpickerdemo

const ColorPickerExample = `blue, err := colorpicker.Parse("#1677ff")
if err != nil { return err }
accent := state.New("accent-color", blue)
colorpicker.New(colorpicker.Props{
    ID: "accent", Bind: state.Bind(accent), ShowText: true,
    Mode: []colorpicker.Mode{colorpicker.Single, colorpicker.GradientMode},
    AllowClear: true,
})
// Color 保留单色、渐变及透明状态；ToCSS()/ToRGB() 等方法返回 (value,error)。
// 连续依赖颜色的 Go TextRender 使用显式 NewRenderer；静态 PanelRender 可直接组合 Go 内容。`
