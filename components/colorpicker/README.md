# ColorPicker

`colorpicker.New(Props)` 提供单色与渐变选择，使用真实 Popover、Slider、Input、InputNumber、Select、Segmented 和 Collapse。普通 Go 与 templ 使用相同组件，消费者无需 Node 或手写客户端脚本。

```go
blue, err := colorpicker.Parse("#1677ff")
if err != nil {
    return err
}
accent := state.New("accent", blue)
view := colorpicker.New(colorpicker.Props{
    ID: "accent-picker",
    Bind: state.Bind(accent),
    ShowText: true,
    AllowClear: true,
    Mode: []colorpicker.Mode{colorpicker.Single, colorpicker.GradientMode},
})
```

`Color` 是不可变值。`Parse` 沿固定上游解析颜色字符串；`FromRGB(r,g,b,alpha...)`、`FromHSB(h,s,b,alpha...)` 和 `FromHSL(h,s,l,alpha...)` 接受原通道值，可选 alpha 使用 0..1。`Gradient([]Stop)` 保留颜色、百分比与顺序。`ToCSS`、`ToHexString`、`ToRGB`、`ToHSB` 等方法返回结果和错误，`Stops` 返回独立的渐变声明。

颜色值保留原 HSB 精度与颜色缓存，不通过 CSS 字符串重新解析模型。零值 `Undefined()`、`Null()` 和 `Parse("")` 得到的已清除颜色分别保留；`IsCleared` 与 `IsGradient` 检查实际颜色状态。值使用现有原子 value codec，支持嵌套模型、Form、事件与 Region。快照在写入时固定，后续渲染或颜色转换不会回填模型中的缓存。

`Value`、`DefaultValue` 与 `Bind` 沿共享值所有权约定。`Open`、`BindOpen` 管理浮层；`Format`、`DefaultFormat` 支持 `FormatHex`、`FormatRGB` 和 `FormatHSB`。`Mode` 接受单个 Mode 或数组，模式、颜色和渐变缓存由固定原状态管理。

`DisabledAlpha`、`DisabledFormat` 分别控制透明度与格式切换。`Presets` 接受真实 Go 标题及单色或渐变；未指定与空数组保留各自的面板语义。`OnChange` 提供 `Value` 与 `CSS`，`OnChangeComplete` 提供原完成通知，`OnFormatChange` 保留格式的 undefined 状态；回调次数与顺序沿上游执行。

`TextRender`、`PanelRender` 与 `RenderTrigger` 接受 Go 内容。需要随颜色持续更新的 `TextRender` 使用 `NewRenderer(path, props, RendererConfig{Version: "v1"})`，注册 `app.EventHandler(renderer)` 并输出 `renderer.ColorPicker()`；静态 `PanelRender` 与 `RenderTrigger` 可直接使用 `New`。源版本变化须更新 Version。PanelRender 收到原内容和实际 Picker、Presets 声明；不把 Go 函数传到浏览器。

默认关闭保留真实 Popover 内容与输入草稿；`DestroyOnHidden` 在浮层实际销毁后清理对应状态。Region 沿稳定 ID 恢复当前组件与 Go 内容，不将离开页面的内容保存成另一份业务模型。

`config.ColorPickerConfig` 提供语义样式与箭头设置，局部非 nil 对象整体覆盖父对象。触发器支持 `root`、`body`、`content` 和 `description`。浮层支持 `popup.root`（别名 `popup`）和面板容器 `popup.container`。Provider、组件和语义回调仍可传入旧样式 `popupOverlayInner`。同名样式优先使用 `popup.container`，开发模式下会提示迁移。组件没有公开的专属默认 token，使用原 alias 与组件主题覆盖。

完整兼容状态与尚未验收范围见 `tests/conformance/coverage.json`；文档演示入口为 `/components/color-picker`。
