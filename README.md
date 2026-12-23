# AntGo UI

用 Go 和 templ 构建 Ant Design 风格的交互页面。需要 Go 1.26.0 或更高版本，无需安装 Node.js 或 npm。

## 使用方式

> **旧版项目请尽快[迁移到最新正式版](#从旧版迁移)。** 从 v1.1.0 起，组件和资源统一生成到业务模块的 `internal/antgo/`，旧项目需要更新导入路径。

### 安装

在业务模块根目录执行以下两条命令。新建项目时，先在空目录运行 `go mod init example.com/shop`。已有 `go.mod` 的项目跳过初始化。

```sh
go get -tool github.com/haokejie/antgo-ui/cmd/antgo@latest
go tool antgo generate
```

### 运行第一个页面

将下面的代码保存为 `main.go`。如果你的模块名不是 `example.com/shop`，请将导入路径中的 `example.com/shop` 换成 `go.mod` 中的模块名。

```go
package main

import (
    "log"
    "net/http"

    "github.com/a-h/templ"
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/button"
    "example.com/shop/internal/antgo/components/message"
    "example.com/shop/internal/antgo/event"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil {
        log.Fatal(err)
    }
    hello := button.New(button.Props{
        Type: button.Primary,
        OnClick: event.Do[button.Click](message.Success("你好，AntGo UI！")),
    }, antgo.Text("点击体验"))

    mux := http.NewServeMux()
    mux.Handle(app.AssetPrefix(), app.Assets())
    mux.Handle("/", templ.Handler(app.Document(
        antgo.PageProps{Title: "AntGo UI"}, hello,
    )))
    log.Fatal(http.ListenAndServe("127.0.0.1:8083", mux))
}
```

运行 `go run .`，打开 <http://127.0.0.1:8083/>。按下“点击体验”按钮，页面会显示“你好，AntGo UI！”。

## 从旧版迁移

仍在使用 v1.0.x 或更早版本的项目，请尽快升级到[最新正式版](https://github.com/haokejie/antgo-ui/releases/latest)。新版用纯 Go 生成组件和资源，减少了 DatePicker 等组件在服务端的重复计算。

1. 在业务模块根目录执行[安装](#安装)中的两条命令。生成器的安装路径仍为 `github.com/haokejie/antgo-ui/cmd/antgo`。
2. 修改业务 Go 代码和 `.templ` 模板的导入路径。以模块 `example.com/shop` 为例，根包从 `github.com/haokejie/antgo-ui` 改为 `example.com/shop/internal/antgo`，按钮包从 `github.com/haokejie/antgo-ui/components/button` 改为 `example.com/shop/internal/antgo/components/button`。
3. 移除旧版工具在应用入口包中生成的 `antgo_assets_gen.go` 和 `antgo_assets/`。如果修改了业务模板，运行 `templ generate`。
4. 运行 `go build ./...` 和项目测试。自行托管资源时，一起部署同一次生成的 manifest、JS 和 CSS。

已经使用 `internal/antgo` 的项目升级时，重新执行[安装](#安装)中的两条命令，再构建应用即可。

## 日常构建与 CI

- `go get -tool` 将生成器和版本写入 `go.mod`。提交 `go.mod`、`go.sum` 和业务源码，将 `/internal/antgo/` 加入 `.gitignore`。生成器会拒绝覆盖手动修改的文件，请将自定义代码放在生成目录外。
- 新工作区和 CI 在测试或编译前运行 `go tool antgo generate`，沿用 `go.mod` 中的版本。只改业务 Go 代码时直接编译。多个入口共用同一份生成结果，例如 `go build ./cmd/server` 会将资源嵌入可执行文件。
- 首次生成会从 npm Registry 下载[四个锁定的前端依赖](internal/webdeps/README.md)，校验 SHA-512 后写入用户缓存。后续生成复用缓存，升级时只下载缺失或校验不通过的包。可用 `ANTGO_CACHE_DIR` 指定 CI 缓存目录，用 `ANTGO_NPM_REGISTRY` 指定 HTTPS 镜像。Go 模块和前端缓存准备好后，运行 `GOPROXY=off ANTGO_OFFLINE=1 go tool antgo generate` 可离线生成。

## 兼容范围与示例

AntGo UI 以 Ant Design React **6.7.4**（`f7d669e065e0d1a4cc0f36c9afbb37a98a699812`）为基准，涵盖 75 项公开组件及基础能力。[兼容性清单](tests/conformance/coverage.json)列出 API 对照、验证依据和 Go 使用边界。文档站的 `/conformance` 分别统计快速检查与完整验证。项目代码采用 [MIT 许可](LICENSE)。第三方代码、样式和资源沿用各自的许可，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

仓库中的 [net/http 示例](examples/nethttp/main.go)和 [templ 示例](examples/templ/page.templ)使用组件库自身的模块路径。复制到业务项目时，请改用当前模块下的 `internal/antgo`。

[运行示例](#本地运行) · [渲染模式](#渲染模式) · [接入严格 CSP](#接入严格-csp) · [状态与事件](#声明式状态与事件) · [表单](#类型化表单) · [开发组件](CONVENTIONS.md)

## 渲染模式

`RenderMode` 决定组件的首屏内容由谁生成。大多数页面可省略此参数。文档站的 [渲染模式](http://127.0.0.1:8080/rendering) 用三张可翻页的订单表演示差异。

| 模式 | 首屏 | 推荐场景 |
| --- | --- | --- |
| `antgo.Auto` | 按数据量、虚拟滚动和 Go 回调选择 | 默认策略，混合页面 |
| `antgo.Browser` | Go 输出容器、必要结构和配置，由浏览器生成数据行、图形或面板 | 大表格、虚拟树、日期和颜色选择 |
| `antgo.Server` | Go 生成初始视图，浏览器继续处理交互 | 首屏要能读到的报表、需要立即显示的 SVG 二维码 |

```go
app, err := antgo.New(antgo.Options{RenderMode: antgo.Auto})
if err != nil {
    return err
}
page := antgo.PageProps{Config: config.Props{RenderMode: antgo.Server}}
body := config.Provider(config.Props{RenderMode: antgo.Browser},
    slider.New(slider.Props[float64]{ID: "amount"}),
    qrcode.New(qrcode.Props{Value: "order-A01", RenderMode: antgo.Server}),
)
return app.Document(page, body).Render(ctx, w)
```

优先级从高到低依次为组件、最近的 Provider、页面和应用。留空表示继承，显式 `antgo.Auto` 会重置上层偏好。上层偏好与组件能力冲突时，组件保留支持的路径。直接在组件上指定不支持的模式会返回渲染错误，例如 `Server` 配合显式 Canvas。组件声明节点的 `data-antgo-render-mode` 标明实际选择。

- [Table](components/table/README.md) 的普通数据达到 100 行或开启虚拟滚动时，Auto 优先由浏览器生成行。Tree 的普通数据达到 100 个节点或启用带高度的虚拟滚动时使用相同策略。List 支持直接传入 `[]string` 生成可分页的文本列表。
- Select 的普通选项达到 100 条时在浏览器生成选中项。普通 Cascader、Calendar、DatePicker、Slider 和单色 ColorPicker 优先在浏览器准备交互视图。Go 内容插槽、定制面板和 Renderer 受各组件的 API 约束。
- Modal、Drawer 默认由浏览器挂载。Server 可在完整页面中直接显示初始打开的弹层。Watermark 可为静态居中文字或指定宽高的图片生成服务端 SVG 预览。QRCode 可独立选择编码位置和显示格式。
- Button、Tag、Card、Input、Form 等基础结构始终由 Go 输出。没有 RenderMode 参数的组件保持原渲染方式。

渲染位置与取数方式相互独立。只要数据已下发，本地翻页、排序和拖拽都可在浏览器运行。需要查询新数据时，显式使用 [事件端点](#声明式状态与事件) 或局部更新。浏览器能读取下发的所有字段，业务服务应先完成权限过滤和字段裁剪。

## 本地运行

在仓库根目录生成本地资源后启动文档站，访问 <http://127.0.0.1:8080>。

```sh
go tool antgo generate
go run ./cmd/docs
```

文档站使用上一步生成的压缩资源。修改组件库源码时，用 `go run ./tools/dev` 启动[开发服务](CONVENTIONS.md#日常开发)，保存后自动刷新。开发服务提供未压缩的 JS、CSS 和用于调试 TypeScript 的 source map。`antgo.Options.Development` 控制运行时诊断，不切换资源版本。

生成资源后，也可以直接运行以下示例。文档站和 net/http 示例共用 8080 端口，请分开运行。

| 示例 | 根目录命令 | 地址 |
| --- | --- | --- |
| [net/http](examples/nethttp/main.go) | `go run ./examples/nethttp` | <http://127.0.0.1:8080> |
| [templ](examples/templ/page.templ) | `go run ./examples/templ` | <http://127.0.0.1:8081> |
| [严格 CSP](examples/csp/main.go) | `go run ./examples/csp` | <http://127.0.0.1:8082> |

## 接入严格 CSP

启动文档站后打开 [CSP 接入指南](http://127.0.0.1:8080/configuration/csp)，可以直接切换主色验证动态样式。也可以运行 [独立 net/http 示例](examples/csp/main.go)，在 <http://127.0.0.1:8082> 点击“获取服务器时间”，验证 Go 请求、Region 局部更新和 Alert 资源按需加载。

宿主决定策略并设置 `Content-Security-Policy` 响应头。每次生成 HTML 时，用标准库 `crypto/rand` 的 `rand.Text()` 生成一个随机值，将它同时用于响应头中的脚本和样式 nonce，以及 `antgo.PageProps{Nonce: nonce}`。传给 Go 的是原始值，省略 `nonce-` 前缀。不要让共享缓存复用这份 HTML，示例使用 `Cache-Control: no-store`。带指纹的静态资源仍可缓存。

| 使用场景 | 示例策略与适用范围 |
| --- | --- |
| 入口脚本和模块 | `script-src 'nonce-<本次随机值>' 'strict-dynamic'` 允许受信任的入口加载后续模块。 |
| 样式表、主题和组件样式 | `style-src 'self' 'nonce-<本次随机值>'` 允许同源 CSS 和受管 style 元素，可保留 `style-src-attr 'none'`。 |
| 资源校验、事件和局部更新 | `connect-src 'self'` 允许同源请求。即使没有业务端点，首屏也会通过 fetch 校验 CSS。跨域上传按需增加目标源。 |
| 图片、预览和水印 | `img-src` 按实际图片来源配置。Upload 本地缩略图可能使用 `blob:` 和 `data:`，Watermark 生成的图片使用 `data:`。 |

`Document` 和 `Prepare` 使用同一个 nonce 入口。宿主自定义的 `PageProps.Head` 内容需单独处理。Region 进入现有页面后沿用页面 nonce。若已配置 `script-src-elem` 或 `style-src-elem`，也要检查这些元素指令。完整响应头见[示例源码](examples/csp/main.go)，策略语义见 [MDN 内容安全策略](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/CSP)。

启用 `antgo.Options{Development: true}` 时，浏览器在加载样式前执行独立诊断脚本。控制台的 `[antgo: CSP]` 会指出能归因到 AntGo UI 的实际拦截、相关指令和检查建议。生产模式不加载该脚本。若它也被策略阻止，先查浏览器原生 CSP 错误和 HTML 最终响应头，再核对页面源码中的 nonce、模块和 fetch 请求。HTTP 错误、校验失败或 Report-Only 报告本身不会触发这条提示。

## Button 按钮

```go
button.New(button.Props{
    Color: "purple", Variant: button.Filled,
    Size: button.Large, Shape: button.Round,
}, antgo.Text("保存"))
```

Color / Variant 显式成对声明时优先于 Type / Danger；单独 `Variant: button.Solid` 使用主要色。六种外观覆盖默认、主要、危险与全部预设颜色，Ghost 将 solid 转为 outlined，text / link 忽略 Ghost。Size / Shape / Block、禁用、hover / active / focus-visible 通过同一套样式与主题变量计算；Provider 不额外写入 Button 的 dir / lang，显式原生属性可经 Attrs 传入。

没有内容且有图标或可见 loading 时使用仅图标布局，延迟 loading 显示时同步调整尺寸。`HasContent: option.Some(true)` 可保留不透明空 Go / templ 片段的内容身份；false 跳过隐藏内容，未指定时以单次渲染的非空输出判断。语义样式为 root / icon / content，普通 Style 最后覆盖 root。`paddingBlock` / `contentLineHeight` token 保留公开值，但固定上游没有在 Button 几何中使用它们。

`/components/button` 展示完整颜色/外观矩阵及暗色、紧凑、组合、自定义主题。Provider、延迟加载、Region 与紧凑布局的验证范围见[兼容性清单](tests/conformance/coverage.json)。

## Icon 图标

[图标列表](http://127.0.0.1:8080/components/icon)提供 848 个 Ant Design 图标，可按名称和风格搜索。点击图标复制 Go 调用，开启「预览」后可以调整颜色、大小和旋转角度。

```go
import (
    "example.com/shop/internal/antgo/components/button"
    "example.com/shop/internal/antgo/content"
    "example.com/shop/internal/antgo/icons"
)

// 接收 templ.Component 的位置可直接传入图标。
button.New(button.Props{Icon: icons.SearchOutlined()})

// 接收 content.Node 的位置使用 content.View。
help := content.View(icons.CustomerServiceOutlined(icons.Props{Size: 20}))
heart := icons.HeartTwoTone(icons.Props{TwoToneColor: "#eb2f96"})
```

图标默认继承字号和文字颜色。通过 `Spin` 开启动画，`Rotate` 指定角度。双色图标会根据主色推算辅色，也可以传入 `SecondaryColor`。自有 SVG 用 `icons.Custom` 包装，页面内的 SVG symbol 用 `icons.Symbol("my-logo")` 引用。

需要 `element.Renderer` 时使用 `icons.Renderer(icons.LoadingOutlined)`。Provider 中的图标和其他 Go 内容一样，先用 `content.Definition` 注册到 `antgo.Options.Contents`，再传入 `content.Use(ref)`。

按函数名调用时，Go 链接器可以剔除未使用的图标。需要按字符串选择时使用 `icons.Lookup("SmileOutlined")` 或 `icons.New("SmileOutlined")`，两者会把整套图标链接进 Go 程序。浏览器只接收页面实际渲染的 SVG，无需加载图标字体。

## QRCode 二维码

Auto 默认由浏览器编码和绘制。Go 校验参数和容量，输出控件及配置。页面首次显示就要能扫码、打印或在禁用 JavaScript 时使用，可让 Go 输出完整的内联 SVG。

```go
// 浏览器绘制 Canvas
qrcode.New(qrcode.Props{Value: link})

// 浏览器生成 SVG
qrcode.New(qrcode.Props{Value: link, Type: qrcode.SVG})

// Go 生成首屏 SVG
qrcode.New(qrcode.Props{Value: link, RenderMode: antgo.Server})
```

`RenderMode` 只决定首屏编码位置。服务端模式可省略 `Type` 或指定 `qrcode.SVG`，与显式 `qrcode.Canvas` 组合会报错。两种模式都会将二维码内容交给浏览器。页面启动后，`Bind`、`BindSize` 和 `BindErrorLevel` 的变化由浏览器处理。

## Flex 弹性布局

```go
flex.New(flex.Props{
    Component: element.HTML("section"),
    Gap: "middle",
    Wrap: true,
    Justify: "space-between",
}, antgo.Text("直接子节点"))
```

支持方向、换行、全部固定上游对齐类、预设/CSS/数字间距、Provider、自定义 Go/templ 原生根、Ref 和原生事件快照。`Component` 接收完整 attrs 与惰性 children，不添加 item 包装；`Gap` 数字用 px，CSS 字符串不转换数字字符串，显式非预设 Gap/Flex 最后覆盖普通 Style。Flex 保留宿主及 UA 字体和盒模型；演示与参数见 `/components/flex`。

## Divider 分割线

```go
divider.New(divider.Props{
    TitlePlacement: divider.Start,
    Variant: divider.Dashed,
    Size: config.Medium,
}, antgo.Text("章节标题"))
```

支持水平/垂直、逻辑与物理标题位置、线型、尺寸、Plain、ConfigProvider 与函数语义样式；Go 和 templ children 使用同一入口。未指定 Size 保留上游未配置状态；方向配置控制标题位置归一，DOM 的 dir/lang 沿真实属性和祖先继承。Title 可直接使用 content.Bool(true)、content.Number(0) 或 content.View(templ.NopComponent)，与 children 互斥；HasTitle 保留不透明 Go/templ 内容的显式存在性桥。垂直模式不会执行隐藏内容。OrientationMargin 保留字符串 CSS 值，OrientationMarginNumber 保留原生数值长度；两者互斥。Ref.ID() 定位原生 div，三部位语义分别为 root、rail、content。

Divider 使用 theme.Config.Hashed 与 ZeroRuntime 的独立布尔配置，沿 Provider 继承（inherit=false 仍保留父样式模式）。正常模式按前缀和 hash 收集 nonce 结构样式；ZeroRuntime=true 停止该结构 hook，需要显式在 Head 或内容中加入 divider.Styles()，加载使用默认前缀的静态 CSS。主题变量和语义样式仍由原作用域管理。

## CSS 变量命名空间

```go
content := config.Provider(config.Props{ID: "brand", Theme: &theme.Config{
    CSSVar: &theme.CSSVar{Prefix: option.Some("MyBrand"), Key: "brand-theme"},
    Token: theme.Token{"colorPrimary": "#722ed1"},
}}, switcher.New(switcher.Props{DefaultChecked: option.Some(true)}))
_ = content
```

公开变量为 `--my-brand-color-primary`、`--my-brand-switch-track-height` 等，修改它们会直接改变控件。`Prefix: option.Some("")` 保留空前缀；省略 Prefix 继承。Theme=nil 沿父 key，显式空 Theme 生成新的稳定 key；显式非空 Key 用作实际变量作用域类。`inherit=false` 重置 token 并保留父前缀。`config.CurrentConfig` 的 CSSVar 返回所在渲染作用域最终前缀和 key。动态切换、Region 和消息沿同一作用域更新；示例见 `/themes/css-vars`。同 key 会共享变量，不同前缀请使用不同 key；hashed/zeroRuntime 及同 key 不同前缀的原生冲突边界仍待后续验收。

## 全局空状态与弹层容器

`config.Props.RenderEmpty` 按组件名配置空内容，`"*"` 用作默认项，例如 `map[string]content.Node{"Select": content.Text("暂无选项")}`。显式组件属性优先。Provider 接受文本、注册的内容引用和 `content.Null()`，并在 Region 更新时保留配置。

Select、Tooltip、Modal、Drawer 和 Notification 可以将弹层放入开放 ShadowRoot 内的指定元素。页面先从 App 输出的浏览器 ES module 导入 `mount`，调用 `await mount(shadowRoot)` 登记，再按组件容器配置传元素 ID 或选择器。销毁该树时调用同一模块的 `destroy(shadowRoot)`。

局部主题、静态样式到动态 Hashed 的切换和空内容演示见 `/configuration?capabilities=1`。

Select 可用 `PopupContainer` 覆盖当前弹层容器，用 `ShowAction` 加入聚焦打开，并用 `ShowScrollBar`、`PopupAlign`、`BuiltinPlacements`、`Animation` 和 `TransitionName` 配置弹层。`Components.Root` 与 `Components.Input` 接收 Go 原生元素工厂。默认前缀的 ZeroRuntime 样式由 `selectbox.Styles()` 加载。用法见 `/components/table?capabilities=1` 的项目筛选。

## 开发诊断

默认生产模式不会输出迁移提示。开发时显式启用；Go 在成功准备页面/响应后向 `WarningHandler` 发送诊断，未设置 handler 时使用标准日志。浏览器在成功挂载后输出同一契约的控制台提示。

```go
app, err := antgo.New(antgo.Options{
    Development: true,
    WarningHandler: func(w antgo.Warning) {
        log.Print(w.Message, w.Deprecated)
    },
})
if err != nil { panic(err) }
page := app.Document(antgo.PageProps{
    Config: config.Props{Warning: &config.WarningConfig{
        Strict: option.Some(false),
    }},
}, switcher.New(switcher.Props{Size: switcher.Default}))
_ = page
```

`Strict=false` 只聚合弃用信息，usage/breaking 仍逐条输出；省略 Warning 继承父配置，`&config.WarningConfig{}` 整体重置为默认严格模式。Switch 仅显式 `Default` 提示改为 `Medium`，`Middle` 不触发该提示。Go 按请求去重并提供完整独立快照；浏览器按页面去重，首次聚合 warn 的对象后续继续更新。Go 请求可并发调用 handler，接收端应自行同步；服务端成功渲染与浏览器成功挂载分别发布，失败不会伪造成功或污染下一次诊断。演示见 `/configuration/warnings`，生产对照见同页 `?mode=production`。

## 组件组合

```go
app, err := antgo.New(antgo.Options{AssetPrefix: "/_antgo/"})
if err != nil { log.Fatal(err) }
mux := http.NewServeMux()
mux.Handle(app.AssetPrefix(), app.Assets())
mux.Handle("/", templ.Handler(app.Document(
    antgo.PageProps{Title: "AntGo UI"},
    button.New(button.Props{Type: button.Primary}, antgo.Text("保存")),
)))
```

完整 import 与服务入口见 [普通 Go 示例](examples/nethttp/main.go)。使用 `App.Prepare` 可在现有布局分别输出 `Head()`、`Body()`、`Scripts()`，不会重复执行组件。组件需置于 `Document` 或 `Prepare` 的请求上下文中。

只用 Flex、Divider 和静态文本的页面可以省去浏览器运行时。用 `App.Document` 渲染，保持 `Development` 关闭且不传自定义 `Head`。加入事件、自动聚焦、状态绑定、Region 或交互组件后，页面会自动加载运行时。需要手动挂载组件的宿主可用 `App.Prepare` 保留启动脚本。

`App.Assets()` 按请求的 `Accept-Encoding` 为较大的发布资源提供 gzip 压缩。HTML 仍由宿主控制传输编码。部署时同步更新 HTML 和带内容指纹的资源，避免缓存中的旧页面请求已移除的脚本。

## 声明式状态与事件

```go
enabled := state.New("enabled", false)
checkbox.New(checkbox.Props{Bind: state.Bind(enabled)}, antgo.Text("允许继续"))
button.New(button.Props{DisabledWhen: state.Not(enabled)}, antgo.Text("继续"))
button.New(button.Props{OnClick: event.Do[button.Click](state.Toggle(enabled))}, antgo.Text("切换"))
```

通过 `event.NewEndpoint[E]` 声明类型化业务端点，并显式挂到 `app.EventHandler(endpoint)`；端点不会因渲染而自动公开。查询/校验支持取消过期等待，业务变更不自动重试。运行时检查协议、构建及事件 schema，旧响应不会覆盖后续用户编辑。宿主继续负责业务权限、CSRF 和业务条件校验。

在 `/runtime` 查看模型绑定、受控与非受控字段、清空、Go 端点和查询。模型支持布尔、字符串、安全整数、有限浮点数、数组、map、struct 和可空指针。日期使用 `date.Value` 区分日期、当地时间和带时区的时间点。未定义编解码规则的类型会报错。

### 本地联动与延时操作

输入、拖动和预览优先共享同一个 `state.Bind`。多个控件使用同一对象的不同字段时，用 `state.Field[float64](settings, state.Path("Percent"))` 绑定具体字段。这样调整进度时，绑定同一字段的 Slider 和 Progress 会一起更新，绑定其他字段的控件可以跳过这次更新。独立的高频状态也可以单独用 `state.New` 保存。

需要计算新值时，使用 `event.Do` 和 `state.Update`。例如，输入时在本地更新预览，停止输入一秒后隐藏提示。

```go
label := state.New("preview-text", "")
visible := state.New("preview-visible", false)
value := expr.Get(expr.Values(), expr.Literal("value"))
preview := antgo.Group(
    input.New(input.Props{
        OnChange: event.Do[input.Change](
            state.Update(label, expr.Trim(value)),
            state.Set(visible, true),
            event.After(time.Second, state.Set(visible, false)),
        ),
    }),
    antgo.ShowWhen(state.Truth(visible), antgo.TextBind(state.Bind(label))),
)
```

`expr.Value()` 读取当前目标模型的值，包含同组前面动作的结果。`expr.Previous()` 读取这一组动作执行前的值。`expr.Values()` 读取本地事件的 JSON 数据，例如 `expr.Get(expr.Values(), expr.Literal("value"))`。计算结果须符合目标模型的类型。详见 [Slider 事件示例](internal/docsite/components/slider/examples.go)。

`event.After` 在本地动作提交成功后开始计时，延迟使用正整数毫秒。同一控件再次触发同名事件时会重新计时，控件卸载时取消。它只能放在本地 `event.Do` 中，不能嵌套。真实请求的加载状态应跟随请求结果。

`antgo.TextBind` 只渲染文本。`antgo.ShowWhen` 保留子控件和输入状态，隐藏的内容仍会发送到浏览器。涉及权限的数据由服务端决定是否输出。对于大型内容或动态数据，使用按需查询或局部更新。

### 实时水印预览

让 Slider 和 Watermark 绑定同一个角度。拖动时浏览器直接重绘水印，保留底下的内容，无需注册事件端点。

```go
angle := state.Bind(state.New("watermark-angle", -22.0))
preview := antgo.Group(
    slider.New(slider.Props[float64]{
        Bind: angle, Min: option.Some(-180.0), Max: option.Some(180.0),
    }),
    watermark.New(watermark.Props{
        Content: "Ant Design", Bind: watermark.Bindings{Rotate: angle},
    }, antgo.Text("页面内容")),
)
```

每个参数可以独立绑定。已绑定的参数不能同时设置静态值。文字、颜色、字号、层级、间距和偏移的联动见 [Watermark 示例](internal/docsite/components/watermark/examples.go)。

### 大整数与高精度小数

订单号超过 JavaScript 安全整数范围（±9,007,199,254,740,991）时，用 `value.ParseBigInt` 从十进制文本创建值。需要保留小数位时用 `value.ParseDecimal`，直接传入原始文本。已经通过浮点数舍入的位数无法恢复。

```go
id, err := value.ParseBigInt("9007199254740993")
if err != nil { return err }
amount, err := value.ParseDecimal("123.000000000000000001")
if err != nil { return err }

orderID := state.New("order-id", &id)
total := state.New("order-total", &amount)
fields := antgo.Group(
    inputnumber.New(inputnumber.Props[*value.BigInt]{
        Bind: state.Bind(orderID), StringMode: true,
    }),
    inputnumber.New(inputnumber.Props[*value.Decimal]{
        Bind: state.Bind(total), StringMode: true, Step: "0.000000000000000001",
    }),
)
_ = fields
```

- 两种类型的零值都表示 0。`String()` 返回十进制文本，可保留负号和小数末尾的零。支持负数，整数部分必须有数字，除 0 本身外不能有前导零。小数点后至少一位。空白、正号、科学计数法、NaN 和 Infinity 会报错。
- State、Event、Form 和 Region 传递带类型的值，例如 `{"kind":"decimal","text":"1.2300"}`。普通字符串不自动转换。普通整数超出安全范围仍报错。HTTP 事件仍受请求体大小限制。
- InputNumber 的 Bind 和 OnChange 使用可空指针接收清空时的 `nil`。启用 `StringMode`，Min、Max、Step 使用整数或对应类型的十进制文本。控件编辑使用本地十进制运算，按 Precision 舍入，显示固定小数位时请显式指定 Precision。
- 表单字段使用同样的指针类型，命名 Form.Item 独占绑定。Go 端从 `form.Submit[T].Values` 读取类型化结果，用 `Field` 区分未提交和显式清空。精确的业务范围校验可在 Go 端处理。

可运行示例见 `/runtime#runtime-exact` 和 [订单表单与回执](internal/docsite/demos/runtime_exact.go)。

## 类型化表单

```go
ref := form.NewRef[Profile]("profile", option.Value[Profile]{})
form.New(form.Props[Profile]{Ref: ref, Layout: "vertical", OnFinish: save.Binding()},
    form.Item(form.ItemProps{
        Name: form.Path("name"), Label: "姓名",
        Rules: []form.Rule{form.Required("请输入姓名")},
    }, input.New(input.Props{})),
    button.New(button.Props{HTMLType: button.Submit}, antgo.Text("提交")),
)
```

`save` 使用显式 `event.NewEndpoint[form.Submit[Profile]]` 和路由注册；`OnFinishFailed` 对应 `form.Failed[Profile]`。`/components/form` 包含完整可运行场景。命名 Item 拥有一个输入控件（包括 Input、Checkbox/Group、Switch、Radio/Group），不能再传控件的值、默认值或 Bind。普通 Go / templ 共用该入口。

字段值保存在一个对象模型中，`ref.Values()` 可供 `state.Field[string](ref.Values(), form.Path("name"))` 等外部控件绑定。未给 InitialValues 时从 `{}` 开始，显示为空不提前写入；null、false、空字符串保留原意。可空字段使用 Go 指针；`e.Field(form.Path(...))` 返回原始提交值、是否存在和错误，可区分缺失与显式 null。宿主端点继续校验业务条件。字符串路径 `Path("a.b")` 表示字面键，`Path("rows", 0, "name")` 表示数组索引；当前拒绝稀疏数组赋值。

本地规则支持 required、类型、范围、长度、pattern、enum、whitespace、warningOnly 与首错停止；EqualTo 使用明确的字段路径和消息。Dependencies 在字段已触碰、已有初值或已执行校验时，随依赖变化重新校验。`ValidateTriggers` 在 Form 上默认为 `[]string{"change"}`。字段可用 `ValidateTriggers: []string{"blur"}` 改为失焦校验，也可同时指定 `change` 和 `blur`。nil 继承表单配置，空切片关闭自动校验。`Rule.ValidateTriggers` 只接受字段事件的子集，提交时仍检查全部规则。`ItemProps.Normalize` 在写入模型前同步计算表达式。校验文本沿所在配置的语言包解析，错误不执行任意脚本。

`config.Props{Form: &config.FormConfig{ValidateMessages: config.ValidateMessages{"required": "请填写 ${label}"}}}` 配置继承的校验模板，`form.Props.ValidateMessages` 可再次覆盖；嵌套分组使用 `map[string]any`，如 `"string": map[string]any{"min": "至少 ${min} 字"}`。只接受固定消息键与字符串值。`ItemProps.MessageVariables: map[string]string{"label": "显示名称"}` 可覆盖字段变量，`\${label}` 保留占位文本；Rule.Message 优先，消息按纯文本展示。

`form.SetFieldValue(ref, path, value)` 设置单字段，`ref.SetFieldsValue(value)` 深合并对象、替换数组；Go JSON tag 决定哪些属性被编码，显式零值可用 SetFieldValue 设置。`ref.Reset()` / `ref.Submit()` 返回声明式动作。重置恢复初值并重新挂载所属控件。稳定 ID/Ref 下整表单 Region 替换保留值与校验状态，挂载失败恢复旧表单。

`form.Props.Component` 默认生成 form，可使用原生容器标签（如 `"section"`）或 `element.Renderer`（如 `element.HTML("section")`）。真实根保留 Form 属性与原 submit/reset handler；自定义容器通常由显式 Ref 按钮提交、重置。`Component:false` 只输出控制器范围标记和原 children，不添加隐藏包装，不将根 class 或原生事件搬到子节点，也没有原生表单元素。字段、校验、`Submit/Reset/SetFieldsValue` 继续通过同一个 Ref 工作。

Item 独立承载自身 prefix、theme/hash/cssVar 与布局样式；透明模式不会凭空补出 Form 根的 inline flex 或 small/large 祖先规则，子控件尺寸与 variant 仍从上下文获得。嵌套 false 或自定义标签可使用独立 store 与 Ref；Form 会过滤外 Item 的 status/feedback，但保留原 NoStyle 错误汇总链。`NewListRenderer` 同样支持 `Component:false`，仍需注册实际端点并将 `renderer.Form()` 放在约定 Region 内，列表操作与 `Refresh()` 保留当前值及稳定列表 key。普通演示见 `/components/form?formComponent=normal`。


异步 Go 校验通过显式端点声明，普通使用者仍无需 JavaScript：

```go
check, err := form.NewValidator[Profile]("/actions/check-name",
    func(ctx context.Context, e form.Validation[Profile]) ([]string, error) {
        if e.Values.Name == "taken" { return []string{"该名称已被使用"}, nil }
        return nil, nil
    })
if err != nil { return err }
mux.Handle(check.Path(), app.EventHandler(check))
// 在同类型 Form 的命名 Item 中使用：
form.Item(form.ItemProps{
    Name: form.Path("name"), ValidateFirst: true,
    Rules: []form.Rule{form.Required("请输入名称"), {Validator: check.Binding()}},
}, input.New(input.Props{}))
```

`Validation[T]` 包含此次表单对象快照与 NamePath；`Field(path)` 保留缺失、null 与零值的区别。返回空消息表示通过，非空消息作为字段错误；返回 Go error 或无效 HTTP/协议响应进入明确错误路径，不伪装成业务校验通过或失败。端点只返回校验消息，不携带模型命令、资源或区域片段。路由、认证和 CSRF 沿用宿主配置。

校验器与 Form 的传输 codec 必须一致，包含字段类型和可空性；不匹配在 SSR 时失败。必填等内置检查可作为单独规则，`ValidateFirst` 先执行错误规则、后执行警告规则，遇到第一条有消息的规则停止；`ValidateParallel` 并行启动并选择最先完成的失败结果（含 warningOnly），两种选项互斥。`ValidateDebounce: 200*time.Millisecond` 延迟事件验证，重复输入/重置/销毁会取消旧等待，提交和依赖重检跳过等待。Validator 与 EqualTo 互斥，两个异步规则可拆成独立 Rule。跨字段检查通过 Dependencies 声明读取的其他字段；请求只携带该 Form 的值，不上传其他页面模型。

同字段的新校验、依赖变化、重置或销毁会取消旧等待。无关字段更新不会丢弃有效结果；提交等待全部规则，期间值变化产生 outOfDate，不能触发 OnFinish。Region 替换会取消旧实例的请求，新的表单在再次提交时重新校验。主题切换保留正在工作的表单。重置按最外层命名 Item 边界重新挂载其全部组件子内容，嵌套字段不会重复挂载。


`ItemProps.NoStyle` 不输出布局包装，多个字段可直接参与外层 Item 的布局。其错误/警告汇总到最近的有样式 Item；根级独立 NoStyle 字段仍校验，但不显示额外的错误区域。Hidden 优先于 NoStyle，隐藏字段继续收集和校验。组合项可用 `Required: option.Some(true)` 显式显示必填标记，`Some(false)` 关闭标记而不删除校验规则。

`Help` 使用 `option.Value[string]`：省略时展示自动校验消息，`Some("说明")` 固定显示该文本，`Some("")` 关闭文本区域。`HideHelp: true` 映射上游 Help=false，保留校验并关闭显示；用在 NoStyle 子项时停止向父项汇报错误。Help 与 HideHelp 互斥，null 报错。`Extra` 独立显示补充说明，不覆盖错误。

重置按字段的真实内容范围清理组件和异步任务，NoStyle 的多个兄弟节点也会重新挂载，嵌套边界不重复执行。

`Preserve` 默认 true，Form 级设置由 Item 显式值覆盖。移除非保留字段时恢复 Form 初值，无初值的对象属性删除；整表单卸载同样清理这些字段。`ClearOnDestroy` 默认 false，开启后在卸载时进一步清空模型，重新挂载合并新初值与当前模型。稳定身份的 Region 替换保留仍存在的同名字段；清理先进入事务预览，挂载失败回滚。外部替换沿用显式 `destroy` / `mount` 入口。

`Submit[T]` / `Failed[T]` 只投影已注册字段，普通数组支持乱序注册、部分索引与嵌套路径。未选中的数组项不会上传其模型值，索引保持原位；`Values` 中这些项表现为 Go 零值，通过 `Field(path)` 区分缺失、null 与显式零值。数组传输使用逐槽对象：`{}` 表示空位，`{"value": ...}` 表示选中值；对象字段仍按原名传输，`state.Sparse` 保持 length/entries 格式。读取整个数组字段的 RawMessage 时会看到该传输格式。解码后的事件再次 JSON 编码保留原始投影快照；手动构造事件会把给定的连续数组项全部标为存在。服务端 `Validation[T]` 接收完整模型快照，仍使用模型原本的数组格式。

Form 模型中的普通 `[]T` 保持连续数组契约。需要区分空位、null 和已赋值元素时，使用 `state.Sparse[T]`。

## Form 变化事件

`form.Props.Fields` 接收 `[]form.FieldData`。值和 metadata 复用 Ref.SetFields 的有类型描述，字段仍由同一个 Form 模型管理。重新渲染同身份 Form 时应用新声明；重置使用原 InitialValues 和 Item 初值。

`form.CustomControl[T](form.CustomControlProps{...})` 将一个原生 input 接入命名 Item。`GetValueFromEvent` 可读取事件的 type、value 和 checked；`GetValueProps` 读取字段值并返回 value、checked。两者使用同步 `expr.Expression`。通过 `LabelContent`、`HelpContent` 和 `ExtraContent` 提供 Go 富内容，表单状态更新保留这些内容的节点。

`Props[T].OnValuesChange` 使用 `event.Binding[form.ValuesChange]`，包含 ChangedValues 和 AllValues；`OnFieldsChange` 使用 `event.Binding[form.FieldsChange]`，包含 ChangedFields 和 AllFields。每个 `FieldState` 提供 Name、Value、Touched、Validating、Validated、Errors 与 Warnings。值使用 `value.Value`，保留 undefined、null、false、数组空位与字面路径，读取方式沿用 Lookup/Decode；完整动态值无法转换成普通 JSON 时明确报错。

```go
changed, err := event.NewEndpoint[form.ValuesChange]("/actions/changed",
    func(ctx context.Context, change form.ValuesChange) (event.Result, error) {
        name, exists, err := change.ChangedValues.Lookup("name")
        if err != nil { return event.Result{}, err }
        if exists && !name.IsUndefined() {
            var text string
            if err := name.Decode(&text); err != nil { return event.Result{}, err }
            return event.Result{Commands: []event.Command{message.Success(text)}}, nil
        }
        return event.Result{}, nil
    })
// 显式挂载 changed，再用于 form.Props[Profile]{OnValuesChange: changed.Binding()}。
```

用户输入先经过 normalize。值真正改变时，先报告 OnValuesChange 和普通字段变化，再调用控件自己的 OnChange，最后启动对应规则并报告校验开始、结束。没有规则的字段通常只有一次 OnFieldsChange；有规则的常见流程为三次，Validating 为 false/true/false。normalize 返回原标量或旧数组/对象引用时，不发送值变化与普通字段变化，控件自身 OnChange 和已配置的规则触发仍然执行。Checkbox/Group 与 NoStyle 共用该路径。

ChangedValues 只选本次变化路径。AllValues 基于注册字段并覆盖该路径，因此 List 结构操作会包含该 List 的完整当前值，列表外未注册保留字段不会自动上传。FieldState.Value 读取当前 store；初值缺失也会以明确 undefined 出现在已注册字段快照中。

已经参与编辑/校验或有初值的依赖字段先启动检查，并加入普通变化通知；未参与的依赖不被无条件触碰。SetFieldsValue、SetFieldValue、SetFields、reset、挂载与内部状态恢复不产生变化回调。显式 ValidateFields/提交仍报告规则开始和结束；ValidateOnly 保留显示 metadata，结束通知中的 Errors 来自本次结果，Warnings 沿用当前显示状态，与固定 rc-form 一致。传输失败报告运行时错误并通知校验结束 metadata，不伪造规则错误。重置、卸载和失败事务不发送旧尝试的后续通知。

List add/remove/move 在 Go 内容与模型原子提交后报告变化；refresh/reset 与失败、过期响应保持静默。编辑子字段只检查其自身规则，父 List 规则在结构操作、显式校验或提交时执行。Go 回调通过显式异步端点接收快照，不能把网络响应当成同步函数返回；本地动作使用现有 event.Do。需要每次通知均到达业务端点时使用默认 Mutation；显式 Query 沿现有通道只保留最新请求。

Form.Provider 的跨表单注册、实例映射和 change/finish 联动见下节；完整 Form 仍按 coverage 缺口推进。

## List 的字段区域更新

`NewListFieldsRenderer` 在 Form 内管理一个字段 Region。`Form(persistent...)` 把持久内容放在该区域外，结构操作和 Refresh 保持原 Form 实例及持久控件挂载；区域内 Go 内容使用当前模型和 List key 快照重新执行。

```go
type MemberFields struct {
    Members []string `json:"members"`
    Note string `json:"note,omitempty"`
}
listRef := form.NewRef("member-fields", option.Some(MemberFields{Members: []string{"甲", "乙"}}))
renderer, err := form.NewListFieldsRenderer("/actions/member-fields", "member-fields-region",
    form.Props[MemberFields]{Ref: listRef}, func() templ.Component {
        return form.List(form.ListProps{Name: form.Path("members")},
            func(fields []form.ListField, operations form.ListOperations) templ.Component {
                children := []templ.Component{}
                for _, field := range fields {
                    children = append(children, form.Item(form.ItemProps{Name: field.Path()}, input.New(input.Props{})))
                }
                return antgo.Group(children...)
            })
    })
// 显式将 renderer.Path() 注册到 app.EventHandler(renderer)。
renderer.Form(form.Item(form.ItemProps{Name: form.Path("note"), InitialValue: option.Some[any]("持久初值")},
    input.New(input.Props{ID: "member-fields-note"})))
```

该入口自动创建 Region，调用方直接渲染 Form；同一 ID 不能再包一层 Region。全部动态 List（包括嵌套 List）放在构造函数的内容回调中，持久内容可放普通 Item、按钮和其他非 List 子内容。原 NewListRenderer 的整 Form 区域方式和 Form() 用法继续有效。

模型与 List key/Next/路径在一个事务中同步；前缀、codec、绑定和其他 Form 配置保持原契约。重排按稳定 key 恢复字段 metadata、pending 校验和焦点，读取与动作使用当前路径；结构删除采用 List 快照，不逐个清理已经失效的旧数组索引。区域外编辑会使旧结构响应失效，配置/快照不符或挂载失败回滚模型、注册和 Form 配置。Reset/ResetFields 继续重挂相应字段控件，整表单重置也恢复持久 Item 声明的初值。

更新粒度为整个受管字段集合。为列表行指定稳定的 Key，重排时输入值、错误与活动下拉框会跟随所属行。异步校验按最新的字段路径执行，过期结果不会写到替换后的行。

## Form 内的局部 Item 更新

Region 可以直接包住一组完整 Item。事件响应使用 `form.Items(props, children...)`，传入与原 `form.New` 相同的显式 Ref 和 Form 配置：

```go
props := form.Props[Profile]{Ref: profileRef, Layout: "vertical"}
// 首屏：
form.New(props, antgo.Region("profile-fields", profileFields()))
// 已声明 profile-fields 目标的事件处理器：
return event.Result{Fragments: []event.Fragment{
    event.Replace("profile-fields", form.Items(props, profileFields())),
}}, nil
```

Items 复用 New 的字段绑定、规则、初值、保留策略和 Go 自定义反馈内容，不输出第二个 Form 或布局包装。Go 内容在每次响应中执行，模型仍由原 Form 管理；原 Form、区域外输入与事件绑定继续存活。保持字段 ID/路径的更新保留允许保留的状态，移除字段按 Preserve 处理；提交仅包含当前注册字段。外部赋值使用显式模型命令，Fragment.Reset 不重置共享模型。

浏览器核对目标 Form、前缀和字段协议配置，错误归属、重复字段或挂载失败回滚整份事务。Size/Disabled 继承目标 Region 当前的配置，Class/Attrs 只作用于原 Form 外壳；自定义 FeedbackIcons 由相同的服务端 Props 重新渲染，不作为可比较的浏览器配置。Items 要求 Region 上下文及显式 Ref；配置不能使用新默认值替代原 Form 的配置。完整 Item 的边界直接放在 Form 内容中；需要继承区域外 Item 时使用下述 ItemContent。动态 List 的字段集合使用上述 ListFieldsRenderer；独立行片段及 portal/虚拟组件组合继续按覆盖清单验证。

## 区域外 Item 的上下文

`form.ItemContent(parentProps, children...)` 在 `form.Items` 中重建已存在父 Item 的上下文，不再输出父包装、标签或错误容器。传入首屏同一份 ItemProps，嵌套父链从外到内声明；无名称父项需要显式 ID。父项的规则、名称、帮助文本或显示状态需要改变时，替换包含完整 Item 的外层 Region。

```go
parent := form.ItemProps{ID: "profile-name-item", Name: form.Path("name"), Label: "姓名"}
control := input.New(input.Props{ID: "profile-name"})
// 首屏：
form.New(props, form.Item(parent, antgo.Region("profile-control", control)))
// 局部响应：
event.Replace("profile-control", form.Items(props,
    form.ItemContent(parent, input.New(input.Props{ID: "profile-name", Placeholder: "更新后的内容"})),
))
```

对区域外 styled/NoStyle 父链也采用同样方式：在 ItemContent 中继续嵌套 ItemContent，最后渲染实际 Item/控件。错误归属与状态/图标继承沿原有两条父链解析，自定义反馈内容仍由相同 Go Props 渲染。命名父项的控件必须保持原 ID，一个父项只消费一个值控件；也可以返回文本等无控件内容以卸载该控件。卸载后不进入注册字段集合、提交和默认 GetFieldsValue；GetFieldValue 及 Preserve 查询仍按既有模型读取语义执行，值按 Preserve 保留或恢复。再次出现时重建注册。命名父包装与标签保留，ARIA 关联、焦点、选区及 pending 校验由同一 Form 生命周期协调。

浏览器核对 Item 的字段协议、显式状态及展示描述，并检查真实父级范围。错误父链、跨 Form、不同控件身份、多值控件及挂载失败明确拒绝或回滚。展示描述是原声明的快照，不把动态错误/触碰状态序列化为父配置；Go 反馈函数和内容不由浏览器提供。原生 Item 的单控件契约不变，ItemContent 的无控件分支用于明确的局部卸载。

## Form.Provider 跨表单联动

`form.Provider(form.ProviderProps{...}, children...)` 不增加布局包装。`Form.Props[T].Name` 使用 `option.Some("source")` 声明 Provider 的业务名称，与 Ref/ID 分开。省略名称的表单仍触发 Provider 事件，Name 为 undefined；显式空字符串保留空字符串事件值，两者都不进入 Forms 映射。

```go
finished, err := event.NewEndpoint[form.ProviderFinish]("/actions/form-finished",
    func(ctx context.Context, info form.ProviderFinish) (event.Result, error) {
        target, exists := info.Forms["target"]
        if !exists { return event.Result{}, nil }
        return event.Result{Commands: []event.Command{
            target.SetFieldValue(form.Path("name"), "通过 Provider 更新"),
            target.ValidateFields(form.ValidateOptions{}),
        }}, nil
    })
// 显式注册 finished 的路由。
form.Provider(form.ProviderProps{ID: "forms", OnFormFinish: finished.Binding()},
    form.New(form.Props[Profile]{Ref: sourceRef, Name: option.Some("source")}, sourceFields),
    form.New(form.Props[Profile]{Ref: targetRef, Name: option.Some("target")}, targetFields),
)
```

OnFormChange 接收 `ProviderChange{Name, ChangedFields, Forms}`，复用 OnFieldsChange 的普通变化/校验开始/结束时序；无需 Form 自己配置 OnFieldsChange。OnFormFinish 接收 `ProviderFinish{Name, Values, Forms}`，只在成功提交时触发；失败提交仍可产生字段状态通知。嵌套顺序为内层 Provider、外层 Provider、Form 自身回调。内层 Forms 只含自己的子树，外层也包含后代 Provider 的已命名表单。同名以后注册者为准；移除同名注册会删除该名称，不自动复活先前的实例，与固定 rc-form 一致。

Forms 的值为 `form.Instance`，包含实时查询和动作能力，不上传其他表单的 store。GetFieldValue/GetFieldsValue、全部 metadata 查询、Capture/Watch、ValidateFields、SetFields、Reset/ResetFields、Submit、FocusField/ScrollToField 复用 Ref 的实现；SetFieldValue/SetFieldsValue 接受匹配目标 codec 的普通 Go 值。查询仍在浏览器执行，例如 `form.Capture(info.Forms["target"].IsFieldTouched(form.Path("name")), capturedBool)`；Go 方法不会同步返回浏览器值。实例不提供一个冻结的 Values 模型来冒充 live store。

实例与当前挂载身份绑定。保持稳定 ID/Key 的 Region 更新及失败恢复保留身份；真正卸载、重建或重置片段使旧实例失效，动作/查询在完整事务预校验时明确报错。后端可以读取当前目标状态，已有模型版本规则仍防止延迟响应覆盖新编辑；实例动作与随后 Capture 共用同一顺序预览。文档站“跨表单 Provider 与活实例”展示完整 Go 联动、实时读取、重命名和注册生命周期。

Name、Values 与字段 Value 使用 `value.Value`；提交值按既定注册投影无损转换，false/null/undefined 与数组空位分开，Provider Values 中不暴露普通数组的内部逐槽包装。Provider 上下文随现有配置/Region 展示上下文恢复，局部内容不会退回根 Provider。`PrefixCls` 与固定上游一样被透明 Provider 忽略；组件样式仍由 ConfigProvider/Form 的前缀配置决定。

## Form 提交结果

`OnFinishFailed` 接收 `form.Failed[T]`：`Values`/`Field(path)` 保留注册字段投影；`ErrorFields` 按本次校验字段的注册顺序包含 Name、Errors 与 Warnings，纯警告字段不进入失败集合。`Message` 使用 `value.Value` 表示第一个失败字段的第一条错误；只有过期且没有字段错误时为 undefined，可先用 `IsUndefined()` 判断，再 `Decode(&text)` 读取字符串。

```go
failed, err := event.NewEndpoint[form.Failed[Profile]]("/actions/failed",
    func(ctx context.Context, result form.Failed[Profile]) (event.Result, error) {
        if result.Message.IsUndefined() {
            return event.Result{Commands: []event.Command{message.Error("结果已过期，请重新提交")}}, nil
        }
        var first string
        if err := result.Message.Decode(&first); err != nil { return event.Result{}, err }
        return event.Result{Commands: []event.Command{message.Error(first)}}, nil
    })
```

成功和失败都使用完成时的注册值，保留 false、null、缺失与数组空位的既定传输契约。失败字段消息来自本次规则结果，等待期间写入的手工消息不替换本次结果；无规则字段的手工错误不阻止成功。HTTP/协议错误进入运行时错误路径，不伪造成业务失败。

后发提交或显式/事件校验使旧尝试 OutOfDate；每个仍挂载的提交尝试分别回调，旧尝试不能假装成功。值变化也会使正在等待的提交过期。重置和 Form 卸载取消旧提交并清理回调。失败后按已有 ScrollToFirstError 设置定位第一个错误字段，只有过期而无字段错误时不滚动。

构造 `Failed[T]` 的传输数据时，必须提供 `message` 和每个失败字段的 `warnings`。Go 中 `Message` 的零值表示 undefined，`ErrorField.Name` 的类型为 `[]any`。重新编码已解码的事件会保留消息、警告和原始字段投影。

## 数组规则与 Checkbox.Group

`Rule.Fields` 为对象属性或数组中的指定位置配置子规则。对象键按原字符串读取，数组键使用从零开始的十进制索引。例如下列规则要求第一项为 `go`，并要求数组中每项都有值。

```go
form.Rule{
    Type: "array", Required: option.Some(true), Min: option.Some(1.0),
    Fields: map[string]form.Rule{
        "0": {Pattern: "^go$", Message: "第一项请选择 go"},
    },
    DefaultField: &form.Rule{Required: option.Some(true)},
}
```

只有父规则和指定位置的规则都通过后，外层 `DefaultField` 才会检查数组中存在的每一项。对象和数组可以嵌套，最多 16 层。

`form.Rule{Type: "array", DefaultField: &form.Rule{...}}` 在父规则通过后递归验证数组元素；可嵌套数组，也可使用 Go Validator。每个元素有独立取消通道，`Validation.Name` 包含完整路径及数值索引；`Validation.Values` 和 `Field` 仍读取此次验证的完整原始模型。父规则失败时不执行元素规则，元素消息按数组位置汇总。warningOnly 分类及事件触发范围由 Item 顶层规则控制，内层字段不建立独立触发或消息仓库。双端限制规则深度并拒绝循环配置。

```go
form.Item(form.ItemProps{
    Name: form.Path("languages"), Label: "语言",
    Rules: []form.Rule{{Type: "array", Min: option.Some(2.0),
        DefaultField: &form.Rule{Pattern: "^go-", Message: "无效元素 ${name}"}}},
}, checkbox.Group(checkbox.GroupProps[string]{
    Options: []checkbox.GroupOption[string]{{Value: "go-a"}, {Value: "go-b"}},
}))
```

`checkbox.Group[T]` 支持同类型字符串、布尔和数值选择，Value / DefaultValue / Bind 互斥；在命名 Item 内由 Form 独占普通数组模型。缺失或 null 的绑定值展示为空组，编辑后才写入模型；显式空数组清空，Some(nil) 报错。稀疏数组或含可空元素的数组不能作为选择组绑定。普通组件仍可在 Form 外使用受控/非受控模式。

`Options: []checkbox.GroupOption[T]` 非空时优先，否则用 `checkbox.Choice(GroupOption[T]{...})` 组合 Go 标签内容；字符串组也可直接使用带 Value 的 `checkbox.New` 子项。GroupOption 提供 Label、ID、Class、Title、Attrs、Disabled、Required、Indeterminate、AutoFocus 和类型化 OnChange。组内选项 Value 必须唯一。Disabled 继承组或通用配置，显式 false 覆盖禁用。未启用 SkipGroup 的组内成员的 Checked、DefaultChecked 与 Bind 由组管理，不能重复声明。`checkbox.Props{SkipGroup: true}` 保持独立复选框的值、模型和事件。

`event.Binding[checkbox.GroupChange[T]]` 收到按当前注册选项顺序排列的 Values，`ChoiceChange[T]` 收到单项 Checked 和类型化 Value。非受控内部值保留尚未注册项，事件只输出当前注册值；模型绑定以事件的已注册数组更新单一模型。显式 destroy/mount 和 Region 更新管理成员注册，稳定组恢复非受控值，新受控值优先。Form 重置及失败回滚复用现有字段机制，Group 通过 Item 标签关联无障碍组名称。`/components/checkbox` 和 Form 的“数组元素规则”提供可运行演示。

Sparse 值进入规则时保留逻辑空位，defaultField 只检查存在的槽位，不把空位伪造成 null 或连续元素；null 元素仍按规则检查。此边界避开固定 rc-form 在真实空位数组上的 TypeError，普通连续数组的结果与固定上游对照。`Rule.Transform` 和 `ItemProps.Normalize` 已接入下述同步表达式；表达式之外的业务函数映射、混合类型组值与完整 Checkbox 语义/视觉仍在后续范围。

## Form 同步转换表达式

`expr` 是不可变的同步计算描述，SSR 不执行用户脚本，浏览器在同一次输入/校验调用中求值：

```go
form.Item(form.ItemProps{
    Name: form.Path("amount"),
    Normalize: expr.Trim(expr.Value()),
    Rules: []form.Rule{{
        Transform: expr.Number(expr.Value()),
        Type: "number", Min: option.Some(10.0),
    }},
}, input.New(input.Props{}))
```

`Normalize` 可读取 `expr.Value()`（本次控件值）、`expr.Previous()`（旧字段值）和 `expr.Values()`（完整旧模型，包括未注册字段）。它只在用户输入时运行；初值、SetFieldValue/SetFieldsValue 和 reset 不经过 normalize。返回值必须符合字段 codec；undefined 删除可缺失的对象属性或 Sparse 槽，普通数组不能出现空位。计算或类型错误会恢复控件、保留模型并报告错误，不发送此次 change 回调。Input、Checkbox、Checkbox.Group 共用这一行为；组件 change 事件仍接收原始控件值。

Rule.Transform 只读取 Value，各规则独立使用原字段快照；转换值供本条内建规则及 Go Validator 使用，不写入模型、输入或提交。父数组规则成功后，DefaultField 仍检查原数组各存在元素，再应用自己的 Transform，沿用固定 rc-form 的顺序。警告、触发集合和过期请求取消保持原有规则。List 仅支持 custom Validator、Message、WarningOnly 与触发集合，拒绝 Transform。

Go 校验的 `request.Value` 是不可变 `value.Value`，代表当前规则转换值；`request.Values` 和 `request.Field(path)` 保留原始完整模型。`Value.Decode(&target)` / `JSON()` 只接受可无损表示为普通 JSON 的值；`Kind()`、`IsUndefined()`、`IsNull()`、`Lookup(keyOrIndex)`、`Len()` 和 `Float64()` 可处理 undefined、空位、NaN、Infinity、-0。Lookup 同时返回是否存在，可区分空位与存在的 undefined/null，不通过默认值吞掉差异；动态校验值最多嵌套 16 层，超限明确失败。

常用构造器包括 Literal、Object、Array、Get、If、Trim、Upper、Lower、String、Number、Boolean、Map、Filter、Reduce；其余操作使用 `expr.Call(op, args...)`。操作名与参数数量由 [操作目录](internal/schema/expressions/operations.json)统一定义。字符串操作包括 length/concat/slice/split/join/includes；数字操作包括 add/subtract/multiply/divide/remainder/round/floor/ceil/less/greater；判断包括 equal（JS 严格相等）、not/and/or/coalesce、has。显式 String/Number/Boolean 使用 JS 转换语义，其他字符串/数字操作要求对应类型。Get/has 只读对象或数组的自有属性，字符串索引可用 slice。

Map/Filter 的 body 可读取 Item/Index；Reduce 的 body 另可读取 Accumulator。If/and/or/coalesce 按 JS 短路求值，但整个描述仍先验证参数与作用域。表达式最多嵌套 16 层、2048 个节点，一次求值最多 100000 个节点步骤，数组长度最多 100000、字符串最多 1000000 UTF-16 单元；超限明确报错。这是受限数据表达式，不接收任意 JS/异步回调；目录外的业务算法尚需后续映射，不能当作任意函数已完整兼容。

用嵌套表达式指定转换顺序。例如 `Normalize: expr.Upper(expr.Trim(expr.Value()))` 先去掉首尾空白，再转为大写。参见 `/components/form` 的“同步 normalize 与规则 transform”示例。


## Form 反馈图标

`Item.HasFeedback` 控制 Input 的反馈图标，默认关闭。`Item.ValidateStatus` 可显式设置 StatusSuccess / StatusWarning / StatusError / StatusValidating；`option.Some(form.StatusNone)` 显式清空显示状态，未指定时按校验 metadata 自动计算。显示覆盖不改变真实校验结果、错误文本或提交条件。

```go
form.New(form.Props[Profile]{
    FeedbackIcons: form.FeedbackIcons{
        form.StatusWarning: {Content: antgo.Text("!")},
    },
}, form.Item(form.ItemProps{
    Name: form.Path("name"), HasFeedback: option.Some(true),
    Rules: []form.Rule{form.Required("请输入姓名")},
}, input.New(input.Props{AllowClear: true})))
```

Item.FeedbackIcons 整体覆盖 Form 默认映射，并自动启用反馈；空映射恢复全部默认 glyph，缺项或空 Content 使用对应默认图标。`FeedbackIcon{Hidden: true}` 隐藏该状态图标；Hidden 与 Content、Item.FeedbackIcons 与显式 HasFeedback=false 分别互斥。图标映射不会自动开启其他 Item 的反馈，StatusNone 没有图标。

NoStyle 在未指定 HasFeedback 时继承父项的反馈图标；控件自己的显示状态仍可覆盖父状态。比如父项 warning、子项 error 时，Input 可同时显示错误边框和父级警告图标。显式 HasFeedback=false 关闭继承，true 使用本项状态。已有 suffix、清除按钮与图标共同显示，状态切换保持输入节点与焦点。

自定义 Content 接受普通 Go/templ 内容，每个槽位只渲染一次；需要实时校验数据时使用 `form.FeedbackText(form.FeedbackTextProps{Source: form.FeedbackErrors, Separator: " / "})`。Source 还支持 FeedbackStatus、FeedbackWarnings、FeedbackErrorCount、FeedbackWarningCount。输出为纯文本，只有 Content 内可使用此投影；装饰容器 aria-hidden/inert，不额外朗读错误或抢占焦点。任意条件选择图标的同步回调仍待后续映射，不通过 HTTP 重执行 Go 冒充同步能力。

SetFields 仅清空错误不会把从未校验的字段变为成功；显式 `Validating: option.Some(false)` 才标记已校验。传输失败单独报告，不显示成功反馈。重置清理动态反馈，显式 ValidateStatus 保留；Region 更新、取消旧请求和失败回滚沿用字段生命周期；替换或回滚时未完成的校验会在新注册字段上按原触发重新执行。文档站的“字段反馈图标与显式状态”含 SSR、异步校验、自定义/隐藏、NoStyle、RTL、禁用和主题场景。

## Form 实例查询与 watch

`Ref` 的查询方法返回 `form.Query[R]` 描述，读取发生在浏览器当前事务或监听更新时。Go 服务端不持有用户正在编辑的同步值副本。

```go
ref := form.NewRef[Values]("profile", option.Value[Values]{})
captured := state.New("name-touched", false)
watch := form.Watch(form.WatchProps[value.Value]{
    ID: "name-watch", Query: ref.GetFieldValue(form.Path("name")), Placeholder: "尚未填写",
})
inspect := event.Do[button.Click](form.Capture(ref.IsFieldTouched(form.Path("name")), captured))
// watch 可放在相应 Form 之前；Form 与 watch 都需渲染到页面。
```

| 查询 | 结果 |
| --- | --- |
| GetFieldValue / GetFieldsValue / GetFieldInstance | `value.Value`，保留 undefined、null、数组空位和特殊键 |
| GetFieldError / GetFieldWarning | `[]string` |
| GetFieldsError(names) | `[]form.FieldErrors`，包含 Name、Errors、Warnings |
| IsFieldTouched / IsFieldsTouched(names, allTouched) | bool，指定父路径时检查已注册后代 |
| IsFieldValidating / IsFieldsValidating(names) | bool，按完整路径匹配 |

`GetFieldsValue()` 返回已注册字段；`form.ValuesOptions{All: true}` 返回完整 store。`Names` 为 nil 时选择全部注册项，显式空 slice 选择零项；父路径展开已注册后代，未注册路径保留显式 undefined。List 自身不覆盖子字段投影，空 List 补空数组。`Filter` 接受同步 `expr.Expression`，Value 为字段的 touched、validating、errors、warnings、name、validated 元数据，未注册项为 null。`All` 与 `Names` 互斥；All 配合 Filter 仍筛选注册字段。固定 rc-form 1.8.6 不实现 strict 配置，本接口不提供无效 Strict 开关。

`form.Select(query, expression)` 将前一查询的逻辑结果作为 Value 投影，结果仍为无损 `value.Value`。使用同一表达式目录与预算，不通过 HTTP 执行任意同步 Go 函数。`GetFieldInstance` 返回 `{id, root, component}` 描述或 undefined，DOM 对象留在浏览器，聚焦与滚动使用现有动作。

`Capture(query, outputRef)` 将结果写入显式、相同类型的输出模型，可同 SetFields、模型赋值/patch/toggle 组合。按命令顺序读取前面的值和 metadata，后续命令读取捕获值；全部预校验，提交失败一起回滚。List 的结构操作和带 List 的 Reset 需等待 Go renderer，紧随其后的同步 Capture 读取结构响应完成前的当前状态。

`WatchProps[R]` 接收 Query、Preserve、Format、Placeholder 与可选 `event.Binding[R]` OnChange。Format 为 text（默认）或 json，所有输出通过 textContent 写入；SSR 输出 Placeholder，浏览器挂载后读取。默认只观察注册值，Preserve=true 可读取未注册保留值；监听结果变化按固定 useWatch 的 JSON.stringify 语义比较，事务结束后合并通知，初次挂载不调用 OnChange。同值重渲染和失败回滚不重复通知，字段注销/挂载、Region 替换会更新订阅；Form 实例卸载期间显示 Placeholder，重新挂载后恢复连接。

watch 在本地运行；仅显式 OnChange 会发送类型化 Go 事件，`value.Value` 接收原始无损值。局部 Item 片段及其他 Form 缺口仍见 coverage.json，当前阶段不代表完整 Form 验收。

## Form 按字段重置

`ref.ResetFields(names)` 返回本地动作；nil 与 `ref.Reset()` 一样重置整表单，显式空 slice 不修改模型、状态或 DOM，也不发送 List 请求。

```go
ref.ResetFields([]form.NamePath{form.Path("profile", "city")})
ref.ResetFields([]form.NamePath{form.Path("members")}) // List renderer 路径
```

值先恢复 Form 原始初值，再应用完全匹配字段/列表的 InitialValue；false、null、零值与缺失分开处理。字符串中的点按字面键，数值部分为数组索引。未注册但模型已声明的字段也可重置值；未知路径明确报错。父路径重置其值，只有名称完全匹配的字段重置 metadata；不把未注册父路径冒充对子字段的显式重置。例如只重置 profile 时，city 的旧消息/touched 保留，随后精确重置 profile/city 才清理它们。

普通 Form 的选中 Item、NoStyle 范围及其组件子内容重新挂载，局部非受控状态恢复默认；未选控件保持节点、输入选区和消息。选中项实际包含的子字段也因挂载获得 fresh metadata。重置取消选中字段及其相关值/依赖已变化的旧校验，未选且无相关变化的等待继续；失败回滚恢复原模型、原 DOM、本地状态、焦点与待完成检查。重置和紧随其后的 Capture 共用事务预览，不读取旧 touched 状态。

List 与其普通字段的重置都经过现有 Go renderer，重新执行内容一次，版本检查防止等待期间的新编辑被覆盖。响应保持未选字段状态和焦点，再重置选中边界；只选中某行字段不重置兄弟行或列表外字段。选中 List 时保留其自身已有位置 key，重置范围内重新挂载的嵌套 List 使用新的 key 管理器。List 的无布局包装起止标记界定全部子内容，包含没有绑定的自定义控件。同步命令链不会等待结构响应，紧随 List ResetFields 的 Capture 仍读响应完成前的当前状态。

恢复不存在的普通数组槽会违反连续数组契约，需要显式使用 `state.Sparse` 才能保留空位；库不会补 null 或删除、重排兄弟槽。ResetFields([]) 保持无操作，nil 恢复完整初值。

## Form 显式校验

`ref.ValidateFields(form.ValidateOptions{...})` 返回本地异步动作，不调用 Submit、OnFinish 或 OnFinishFailed，也不自动滚动。它在命令事务成功后读取最终 store 并启动规则；组合赋值与校验时，先放赋值动作。校验结果由显式、类型化回调接收，Go 调用不会同步返回浏览器值。

```go
ref.ValidateFields(form.ValidateOptions{
    Names: []form.NamePath{form.Path("profile")},
    Recursive: true,
    ValidateOnly: true,
    OnSuccess: valid.Binding(),   // event.Endpoint[value.Value]
    OnFailure: invalid.Binding(), // event.Endpoint[form.ValidateFailed]
})
```

Names 为 nil 时检查全部注册字段，显式空 slice 不检查任何字段并返回空对象。默认只检查完全匹配名称的规则，Recursive 包含所选父路径的后代；返回值仍按 GetFieldsValue 的注册字段投影。Dirty 仅筛选规则，不缩小返回值：输入或 SetFields 使字段 dirty，已执行的普通校验、Form/Item 初值也纳入；只聚焦/blur、ValidateOnly 不使未触碰字段 dirty。无规则字段不被显式校验标为已验证；其手工消息保留显示，也不作为显式校验或提交的规则失败。

ValidateOnly 复用全部规则与 Go validator，保持现有错误、警告、touched、dirty、validating 和反馈图标。并行静默检查与界面校验分别拥有取消信号；不会互相取消请求。普通校验更新所选字段 metadata，warningOnly 不阻止成功。

OnSuccess 接收 `value.Value`；`form.ValidateFailed` 包含 Values、Message、ErrorFields（Name/Errors/Warnings）和 OutOfDate。Values 和 Message 使用无损值，只有过期而无字段错误时 Message 为 undefined。缺失属性与数组空位不会伪造为 null；`value.Value.JSON()` 不能表示它们时明确报错，可用 Lookup/Decode/Float64 按存在性读取，或 MarshalJSON 保留传输结构。

新校验尝试使旧结果过期，相关值/依赖变化与重置取消旧校验；传输错误独立报告，不作为业务失败回调。Form 销毁取消所属请求与回调，保留字段的界面校验沿既有 Region 恢复策略继续；局部事务失败不启动新校验，并恢复此前被赋值取消的待完成校验。

外部 SetFieldsValue 仅对实际变化的字段清空消息，标为 touched/dirty/validated 并取消旧请求；同值保留原 metadata。SetFieldValue（以及同模型的路径 patch）对完全匹配的注册字段清空消息、标为 touched/dirty，即使值相同；保留原 validated。父路径赋值保留后代未指定的消息/触碰标记。值变化仍按本库已明确的异步契约取消过时 Go 校验，避免旧请求改写新值的状态。普通 SetFields 继续保留省略的 metadata。重置建立初值基线后再挂载子内容，保持 fresh metadata。

变化事件和 Provider 联动仍在后续范围，见 coverage.json。

## Form 字段状态与定位

`ref.SetFields(...form.FieldData)` 返回可供 `event.Do` 或 Go 端点 `event.Result.Commands` 使用的动作，按字段路径修改 Value、Errors、Warnings、Touched 和 Validating。Value 使用 `option.Value[any]`：省略保留现值，`option.Null[any]()` 仅用于可空字段；所有值仍按模型 codec 校验。消息 slice 为 nil 时保留，显式 `[]string{}` 清空；Touched/Validating 的 `option.Some(false)` 保留显式关闭语义。字段值仍只有模型一个来源。

```go
ref.SetFields(form.FieldData{
    Name: form.Path("name"),
    Errors: []string{"该名称已被使用"},
    Touched: option.Some(true),
    Validating: option.Some(false),
})
ref.ScrollToField(form.Path("name"), form.ScrollOptions{Focus: true})
ref.FocusField(form.Path("name"))
```

`SetFields` 值更新保留未指定的字段消息；外部 `SetFieldsValue`/`SetFieldValue` 沿现有模型赋值语义清理受影响消息。单纯设置错误不会中止正在执行的校验，需要以该错误为最终结果时同时传 `Validating: option.Some(false)`；重置、值变化和销毁也会使旧校验失效。批量消息保持纯文本，多次设置同一路径按声明顺序生效。尚未注册字段的 metadata 不创建假字段，已声明模型路径上的值可先赋值。

`ScrollOptions` 支持 Behavior（auto/smooth/instant）、Block/Inline（start/center/end/nearest）、ScrollMode（if-needed/always）、Focus、Boundary（容器元素 ID）与 SkipOverflowHiddenElements。默认只在需要时滚动到最近位置。不存在的字段实例不滚动或聚焦；指定的边界不存在时明确报错。`FocusField` 使用控件本身的聚焦行为，`ScrollToField` 的 Focus 保持选定的滚动位置。List 通过当前路径解析实际控件，重排后重新渲染的动作使用新路径。

`form.Props[T]{ScrollToFirstError: option.Some(true), ScrollOptions: form.ScrollOptions{Focus: true}}` 在提交失败时定位首个错误字段；默认不开启。根配置和 `config.Provider` 的 `Form: &config.FormConfig{ScrollToFirstError: ..., ScrollOptions: ...}` 提供继承值，Form 显式 true/false 优先；显式 true 使用本 Form 的滚动选项。ScrollOptions 须与 ScrollToFirstError 一起声明，防止无效配置。文档站的“字段状态与滚动定位”展示 Go 返回错误、消息保留、取消校验及容器内定位。

## 动态 Form.List 与 Go 内容

```go
renderer, err := form.NewListRenderer("/actions/members", "members-editor",
    form.Props[Values]{Ref: ref, Layout: "vertical"},
    func() templ.Component {
        return form.List(form.ListProps{Name: form.Path("members")},
            func(fields []form.ListField, ops form.ListOperations) templ.Component {
                children := make([]templ.Component, 0, len(fields)+1)
                for _, field := range fields {
                    children = append(children,
                        form.Item(form.ItemProps{Name: field.Path("name"), Label: "姓名"},
                            input.New(input.Props{})),
                        button.New(button.Props{OnClick: event.Do[button.Click](ops.Remove(field.Index))},
                            antgo.Text("删除")),
                    )
                }
                children = append(children,
                    button.New(button.Props{OnClick: event.Do[button.Click](ops.Add(Member{}))},
                        antgo.Text("新增")),
                )
                return antgo.Group(children...)
            })
    })
if err != nil { log.Fatal(err) }
mux.Handle(renderer.Path(), app.EventHandler(renderer))
// 放在 Document 或 Prepare 的内容中：
antgo.Region("members-editor", renderer.Form())
```

`Values` 包含 `Members []Member`，`Member` 的 JSON 字段名为 `name`，`ref` 提供 Form 初值。`ops.Add(value)` 追加，`Add(value, index)` 插入；越界插入按基准追加。`Remove(index...)` 去重并忽略越界项，`Move(from, to)` 越界或位置相同不改值。操作值必须符合数组元素 codec，未指定的 Go 值需显式传入合适零值；不把 undefined 隐式转换为 null。`List` 要求连续数组，缺失/null 数组初始展示为空；Sparse 用于独立的无损空位场景。

`field.Index` 为当前位置，`field.Key` 为稳定身份，`field.Path(...)` 为绝对字段路径，`field.Value` 是当前项的模型 JSON 快照。默认 Item/控件 ID 按稳定 key 派生，显式 ID 也应基于稳定 key。嵌套 List 使用父字段的 `Path`。List 自身注册为数组字段，提交其完整值，包括未单独渲染为 Item 的属性；需要过滤时由业务提交契约明确处理。

Go 内容回调在初次 SSR 及每次结构操作时重新执行；这条路径需要 HTTP 往返，结构操作和重置等待期间会禁用对应按钮。字段仍可编辑，后续编辑使整份旧响应失效；失败保留原表单。外部赋值改变数组长度时自动刷新列表结构；`renderer.Refresh()` 返回显式刷新动作，可在同长度数据变化后重新执行 Go 内容。宿主负责端点鉴权与 CSRF。`/components/form` 的“动态列表与 Go 内容”演示包括嵌套标签、移动、清空、重置及真实 Go 提交。完整字段/实例与组合覆盖仍随 Form 任务推进。

`ListProps.Rules` 支持 `Rule{Validator: check.Binding()}`、可选 Message 与 WarningOnly；校验器使用相同 `form.Validation[Values]` 与完整模型，Name 为数组路径。内置字段规则放到各 Item；List 的非自定义规则明确报错。使用 `form.ErrorList(form.ErrorListProps{Name: form.Path("members")})` 展示错误/警告，可在 List 回调内部或同 Form 的其他位置输出。结构变化会重检已触碰或已校验的列表，空列表同样参与提交验证；旧请求沿现有字段机制取消。

`form.ErrorList(form.ErrorListProps{Errors: []string{"错误说明"}})` 可独立显示转义后的静态文本，继承当前配置的前缀、语言、方向和主题。Name 与 Errors 互斥，静态文本不成为校验结果或新的值仓库。

### 字段与列表专属初值

`ItemProps.InitialValue`、`ListProps.InitialValue` 接受 `option.Value[any]`，例如 `option.Some[any]("姓名")`、`option.Some[any](false)`、`option.Some[any]([]Member{})`；可空字段用 `option.Null[any]()`。省略表示没有专属初值，Some(nil) 报错。值始终按目标 codec 校验；Form 初值和当前已存在值优先，空字符串、false、空数组与 null 不会被替换。

List 新增项的嵌套列表可有自己的初值，Go 渲染计算出的值与新结构一起提交；不能在 List 内配置 Item InitialValue。普通 Form 的原生/Ref 重置在本地恢复 Form 原始初值及字段默认值，List renderer 的重置通过显式端点重建结构。字段被移除时沿 Preserve 处理原始 Form 初值，重新挂载才初始化新字段；失败会回滚模型与注册信息。`/components/form` 的“字段与列表初值”包含 null、false、嵌套、新增、重置和 Form 优先场景。

初值只改变本次请求的模型快照；同一 Ref 在其他请求中的定义保持不变。SSR 按内容声明顺序初始化，绑定读取当时的请求快照；涉及其他位置先行读取的共享初值，优先在 Form/Ref 初始化时完整声明。

## 无损数组空位

普通 `[]T` 用于连续数组。字段可能被移除、尚未赋值或需要区分空位与 null 时，使用 `state.Sparse[T]`：

```go
tail := "tail"
names := state.NewSparse(
    option.Value[*string]{}, // 空位
    option.Null[*string](),  // 显式 null，元素类型必须可空
    option.Some(&tail),
    option.Value[*string]{}, // 保留末尾空位与长度
)
// 在表单 struct 中声明 Names state.Sparse[*string]，路径仍为 form.Path("names", 0)。
_ = names.Len()             // 4
_ = names.At(0).IsSet()     // false
_ = names.At(1).IsNull()    // true
next, err := names.With(0, option.Some(&tail)) // 返回副本，不修改 names
_, _ = next, err
```

零值表示空数组。`With` 可以扩展长度，传入未指定值保留空位。整个数组使用明确的 `{length, entries}` 数据 codec，Go 和浏览器都校验长度、规范索引及元素类型；它不会被猜测为普通对象，调用者不需要手写传输 JSON。数值 NamePath 访问逻辑数组项，不能通过路径访问内部元数据。最大长度为 JavaScript 数组上限 2³²−1，最大索引为 2³²−2。

绑定、局部校验、Go 校验、提交与重置共用该 codec。提交保留已注册空位的长度，移除字段不会将 null/false 当作空位或移动兄弟项。`SetFieldsValue` 的对象合并会整体替换数组，Sparse 与普通数组遵循同一规则；标准校验器接收逻辑数组，模型和传输继续保留明确编码。

## 区域更新

`antgo.Region("profile", view)` 声明区域，端点用 `event.WithRegions("profile")` 明确可替换目标，并返回 `event.Result{Fragments: []event.Fragment{event.Replace("profile", view)}}`。`/regions` 提供可运行示例。

相同组件类型及稳定 ID/Key 保留非受控字段、焦点、选区与滚动；受控新值优先。`Fragment.Reset` 重置本地非受控状态，模型赋值仍使用显式命令。`key.String("1")` 与 `key.Int(1)` 保持不同身份。列表应提供稳定业务 Key，不能依赖渲染顺序。

运行时先校验完整响应、资源构建/指纹及目标 revision，再提交替换；资源或挂载失败保留/恢复旧区域。父区域或宿主外部更新会使旧请求失效。服务端业务变更不因页面回滚而撤销。局部主题、复杂表单、虚拟列表等组合仍需后续验证。

## 主题计算

```go
tokens, err := theme.Compute(theme.Config{
    Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm},
    Token: theme.Token{"colorPrimary": "#7b2cbf", "borderRadius": 0},
})
```

`example.com/shop/internal/antgo/theme` 计算完整 seed/map/alias token，算法顺序与重复执行遵循上游规则。省略 Algorithm 使用默认算法，显式空列表报错；Token 中省略字段采用默认 seed 及派生值，零值和 false 保持原意，未知名称、null、错误类型和参与派生的未识别颜色格式明确报错。结果是独立 map，修改不会影响其他请求。`theme.Resolve` 同时计算继承配置与组件 token。

内置规则在库内维护，由 Go 统一编译，Go 无需 Node。维护者使用 `npm --prefix tools/web run test:theme` 对照真实上游；128 组 fixture 对比完整结果，期望值仅在显式执行 `node tools/web/theme-fixtures.mjs --update` 时更新。

## 主题作用域与本地切换

```go
config.Provider(config.Props{ID: "editor", Theme: &theme.Config{
    Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm},
    Token: theme.Token{"colorPrimary": "#7b2cbf"},
    Components: map[string]theme.Component{
        "Button": {Token: theme.Token{"paddingInline": 8}},
    },
}}, content)
```

`config.Provider` 不增加 DOM 包装。`PageProps.Config` 使用相同配置入口设置根主题；本地作用域 ID/Key 由 Provider 指定，根作用域使用 `config.RootScope`。`Inherit: option.Some(false)` 从上游默认值开始；其余情况按字段继承父级 token 和组件设置。各组件的可用 token 和默认值见文档站对应组件页。

### 拖动时实时更新主题

把同一个状态绑定到输入组件和 `config.Props.TokenBindings`，可以让整个作用域跟着变。下面的滑块控制按钮圆角，也可以用 `PageProps.Config.TokenBindings` 绑定根主题。

```go
radius := state.Bind(state.New("radius", 6.0))
preview := config.Provider(config.Props{
    TokenBindings: config.TokenBindings{"borderRadius": radius},
}, slider.New(slider.Props[float64]{
    Bind: radius, Min: option.Some(0.0), Max: option.Some(16.0),
    AriaLabelForHandle: "圆角", Style: semantic.Style{"width": "180px"},
}), button.New(button.Props{Type: button.Primary}, antgo.Text("预览按钮")))
```

绑定接受 `state.Bind` 或 `state.Field` 提供的字符串、数字和布尔值，初值必须存在且符合 token 的类型。Go 用初值渲染首屏，浏览器按帧应用最新值。ColorPicker 的颜色对象可在 `OnChange` 中用 `state.Update(primary, expr.Get(expr.Values(), expr.Literal("css")))` 提取 CSS 颜色字符串，再将 `state.Bind(primary)` 绑定给 `colorPrimary`。可运行示例见[首页](internal/docsite/home_theme.go)和[主题页](internal/docsite/demos/themes.go)。

每个 token 只有一个值来源。绑定后请更新模型，同一作用域的 `Theme.Token` 和 `SetToken` 不能重复指定该项。切换内置算法时保留绑定。绑定作用域及继承它的子主题使用浏览器可执行的算法。自定义 Go 算法请在拖动结束后通过显式的 `SetTokenFrom` 应用，或在独立的 `Inherit: option.Some(false)` 作用域中使用。

### 显式更新主题

组件默认直接覆盖 token。设置 `Algorithm: option.Some(true)` 使用全局算法重新派生，`option.Some(false)` 关闭派生；`Algorithms` 选择独立的内置算法组合，与 `Algorithm` 互斥。

```go
primary := state.New("editor-primary", "#7b2cbf")
button.New(button.Props{OnClick: event.Do[button.Click](
    config.SetTokenFrom(config.TokenTarget{Scope: "editor", Name: "colorPrimary"}, primary),
)}, antgo.Text("应用主色"))
```

`SetToken` 设置字面量；`SetTokenFrom` 在执行时读取模型，包括同组先前的 state.Set。`SetTheme` 替换该作用域的本地配置，再解析继承。切换保留 DOM、字段、选区、模型及消息到期时间，并发送 `antgo:theme-change` 事件。它不重新执行业务 Go 内容。

首屏主题样式在 body 前输出。设置 `PageProps.Nonce` 后，新建及更新的主题样式复用该 nonce。Region 请求按 schema 携带展示配置，服务端校验后恢复目标上下文；新增 scope 随事务提交，失败恢复样式与状态，异步资源等待期间的新主题选择保持有效。展示上下文不替代宿主重新读取业务数据。

`/themes`、`/themes/region` 提供可运行场景；`/themes/region?csp=1` 启用严格 nonce CSP。42 组嵌套/组件 token fixture 对照上游 React SSR，刷新入口为 `node tools/web/theme-scope-fixtures.mjs --update`。其余 ConfigProvider 设置与全部组件的主题组合仍在实施。

## 通用配置与语言

```go
config.Provider(config.Props{
    ID: "workspace", PrefixCls: "acme", Direction: config.RTL,
    ComponentSize: config.Large, ComponentDisabled: option.Some(true),
    Locale: locale.ArEG(),
}, button.New(button.Props{
    Disabled: option.Some(false), Size: button.Small,
}, antgo.Text("显式启用")))
```

根配置使用相同的 `PageProps.Config` 字段。Radio / Result 的语义默认值与 Tag / Alert 的样式、图标及关闭默认值，在根和局部使用同一编码入口。非 nil 空组件配置整体清除继承对象，组件自身参数优先。`/configuration/components` 展示根配置、局部替换、主题与 Region 恢复。设置按字段继承；Button / Input 的显式尺寸优先，Button / Input / Checkbox 的 `Disabled` 使用 `option.Value[bool]`：省略继承，`Some(false)` 显式启用，`Some(true)` 禁用，null 报错。`DisabledWhen` 条件继续参与最终禁用判断。Checkbox 沿用上游固定尺寸；主题的 `Inherit: Some(false)` 只重置主题，通用设置继续继承。

全局 `Variant` 与 Form 原始覆盖已接入 Card 和 Input。`config.SetVariant(scope, value)` 与 `ref.SetVariant(value)` 在本地更新现有节点；空值清除当前覆盖，继续读取父配置或组件默认值：

```go
type Values struct { Draft string `json:"draft"` }
ref := form.NewRef[Values]("editor", option.Value[Values]{})
config.Provider(config.Props{ID: "variant-scope", Variant: config.Underlined,
    Input: &config.InputConfig{Variant: config.Filled},
}, form.New(form.Props[Values]{Ref: ref, Variant: config.Borderless},
    input.New(input.Props{AllowClear: true, Status: "warning", DefaultValue: option.Some("草稿")}),
    button.New(button.Props{OnClick: event.Do[button.Click](ref.SetVariant(""))}, antgo.Text("恢复继承")),
    button.New(button.Props{OnClick: event.Do[button.Click](config.SetVariant("variant-scope", config.Outlined))}, antgo.Text("全局描边")),
))
```

优先级为显式 `Variant` → `Bordered=false` → 最近 Form 的原始 `Variant` → 对应组件默认 `Variant` → 全局 `Variant` → outlined。`Bordered=true` 保留继承。Input 接受四种外观；Card 显式/组件默认仅接受 outlined、borderless，但 Form/global 的 filled、underlined 会传入 Card 语义回调并保留边框。切换保留 Input 的 DOM、值、焦点和选区；Card 纯 Go resolver 预备有限状态，children 仍只渲染一次。`/configuration/variants` 包含实时切换、区域替换和共享浮层来源演示。Input 主体已接入 bare/affix 与六个语义部位；Input 家族与 Form 的组合及验证范围见[兼容性清单](tests/conformance/coverage.json)。


Input 无装饰时以原生 input 为根；Prefix/Suffix、清除、基础计数或反馈需要装饰时才增加 affix wrapper。Class、RootClass 和 Style 始终作用最外根；bare 时 root 和 input 样式在同一节点，root 后覆盖。六个语义部位支持静态对象、局部纯 Go resolver 和 Provider 注册引用：

```go
input.New(input.Props{
    ID: "email", Prefix: content.Text("@"), AllowClear: input.ClearOptions{TabIndex: option.Some(0), Label: option.Some("清空邮箱")},
    ShowCount: true, MaxLength: option.Some(30), DefaultValue: option.Some("A😀B"),
    ClassNames: semantic.ClassNames{"input": "email-native"},
    Styles: semantic.Styles{"root": {"border-radius": "12px"}, "count": {"color": "var(--ant-color-primary)"}},
})
```

`Prefix` 和 `Suffix` 支持 `content.Node` 和 `templ.Component` 插槽。基础 ShowCount 使用 UTF-16 长度，`A😀B` 为4；可组合 count 策略/formatter/exceed 见下文，任意跨端 Go 回调仍在兼容缺口中。`config.InputConfig` 包含 semantic.Config、Variant、AutoComplete、AllowClear，空对象整体清除继承默认值。AllowClear 可为 bool 或 ClearOptions，隐藏按钮保留 DOM 并由原生 Tab 跳过；OnClear 在清除值的通知后发送。`/components/input` 展示语义合并、禁用、主题、Form 反馈和真实 HTTP 结构更换。有限语义状态不代表浏览器持续执行任意 Go 函数；Events 沿现有 event.DOMEvents 绑定原生键盘、焦点、composition、指针等事件；OnPressEnter 使用同一个 DOMEvent 快照。PressEnterOptions 的 PreventDefault/StopPropagation 只作用于通过 Enter 锁和 isComposing 检查的按下。Input Ref 绑定实际 input ID，提供 Focus/Blur/Select/SetSelectionRange；其他 Input 子型和 count 扩展仍见覆盖缺口。

`Count` 使用 `CountConfig`：`Max` 是独立于原生 `MaxLength` 的显示/告警上限，不自动截断；`Show` 优先于 `ShowCount`，可为 bool、`CountFormatter` 或表达式。nil 表示未声明，`option.Value[bool]{}` 表示显式 undefined 覆盖，`option.Null[bool]()` 表示 null 关闭。formatter 返回 null/false/空串时仍保留计数槽，返回 0 则显示 0。

```go
strategy := expr.Call("length", expr.Graphemes(expr.Value()))
value := expr.Get(expr.Value(), expr.Literal("value"))
max := expr.Get(expr.Value(), expr.Literal("max"))
clip := expr.Call("join", expr.Call("slice", expr.Graphemes(value), expr.Literal(0), max), expr.Literal(""))
count := expr.Get(expr.Value(), expr.Literal("count"))
input.New(input.Props{
    ID: "counted", DefaultValue: option.Some("é👨‍👩‍👧‍👦🇨🇳ABC"),
    Count: &input.CountConfig{
        Max: option.Some(5.0), Strategy: strategy, ExceedFormatter: clip,
        Show: input.CountElement("strong", nil, input.CountText(count)),
    },
})
```

`Strategy` 接收字符串 `expr.Value()`；formatter 接收 `{value,count,maxLength}`（上限缺失时字段值为 undefined），`ExceedFormatter` 接收 `{value,max}`。表达式支持分支、算术、数组、map/reduce、UTF-16 slice 与 code point 分解；`expr.Graphemes` 是 Input Count 专属能力，按随库提供的 Unicode 17 UAX #29 数据分词，普通 Form normalize/transform 上下文明确拒绝它。SSR 用纯 Go VM 执行同一份受信任计算程序；普通消费者无需 Node 或 JavaScript。`CountElement` 只接受安全的行内元素与 class/title/aria/data 属性，不接收脚本、style、id 或保留的 data-antgo 属性；字符串始终按文本转义。

exceed 只在非 composition 的输入或 compositionEnd 且 `Count.Max` 为 truthy、策略结果超限时执行一次，允许返回仍超限的字符串。初值、外部模型更新、Region 恢复与清除均不裁剪；原生 `MaxLength` 仍独立限制真实键入。真实 Go/templ 函数不会在浏览器同步执行，任意持续回调和动态组件内容仍见兼容缺口。


`input.Search` 组合既有 Input、Button 和 Compact，Props 内嵌普通 Input 参数。示例：

```go
input.Search(input.SearchProps{
    Props: input.Props{Ref: input.NewRef("query"), Placeholder: "搜索内容", AllowClear: true},
    EnterButton: content.Text("搜索"),
    OnSearch: searchEndpoint.Binding(), // event.NewEndpoint[input.SearchEvent] 并显式注册
})
```

省略 EnterButton 使用搜索图标，true 使用 primary 图标按钮；content.Text/Go/templ 内容作为标准按钮内容，SearchIcon 仅用于布尔按钮。SearchEvent 提供 Value、Source（input/clear）和原生 DOMEvent 快照。清除按 Search→Change→Clear 发布，受控 Input 的搜索提议仍为空；按钮读取当前原生值，Enter 先通知 OnPressEnter，再搜索，IME/loading 期间忽略 Enter。Loading 不禁止编辑或清除。Class/RootClass/Style、root 语义和 data-* 在 Compact 根，aria-* 和实际 Ref ID 在输入；其他六部位沿用 Input，ButtonClassNames/ButtonStyle 设置标准按钮。Input 默认 Variant 只影响输入，显式/全局/Form 外观同时影响标准按钮，并支持本地外观更新。命名 Form Item 仍只拥有实际输入，不另建值仓库。InputSearch 独立默认对象、局部/注册纯 Go resolver 和标准按钮嵌套语义已接入：`config.InputSearchConfig` 嵌入 `semantic.Config`，另有 `Variant`、`SearchIcon`；对象整体替换，未设置图标继承，显式 null/false/0 清空。`ClassNames` / `Styles` 使用 `button.root`、`button.icon`、`button.content`（`button` 为 root 别名）；class 逐层拼接，Search 内层每个 button 子部位的样式对象整体替换。独立 `config.ButtonConfig` 提供三部位 class/style 与注册 `Resolve` 默认，连同 `Color` / `Variant` / `Shape` / `AutoInsertSpace` / `LoadingIcon` 整对象继承；空对象恢复 Button 默认。标准按钮与克隆按钮均由唯一 Button 合并入口解析，Search 子部位样式浅替换后仍保留 Button 默认层；浏览器 CSSOM 处理 shorthand/longhand 空值清除，SSR 保留有效原始声明。`Button.Props.Styles` 使用相同三部位。Search resolver 接收 `input.SearchProps` 的独立快照；size/disabled 按 Go 合同归一，EnterButton 省略为 false，Variant 空串表示未配置；SSR 预备有限外观/禁用组合，由现有运行时选择，不能在浏览器执行任意持续 Go 函数。Button Provider 和局部 resolver 分别接收独立的合并 Props，有限禁用/实际 loading/Search 外观状态在 SSR 预备；任意持续 Go 回调及其余完整 Button/API 仍按兼容清单推进。运行示例见 `/components/input`。

`EnterButton` 可直接传 `button.New` 或原生 `element.New("button", element.Props{...}, children...)` 声明，`element.HTML("button")` 声明也可识别。克隆保留原 ID、内容与事件，不修改原声明；任意 templ 输出保持普通内容，不解析 HTML 猜测按钮。原生按钮保留自己的 class/style/type，省略 type 时仍采用浏览器 submit 默认。Antd 按钮保留自己的 color/variant/icon/语义，size 由 Search 覆盖，loading 按 `Search || own` 合并；Search loading=true 会覆盖原 delay/icon 对象。Search 的嵌套 button 语义只注入标准按钮，克隆按钮使用自己的 Button Provider 与局部语义。

原按钮事件先执行，再执行 Search；`preventDefault` / `stopPropagation` 不取消同一次合成搜索。mousedown 在原事件之后检查实际焦点，click 在原事件之后读取实际输入值。Button 的 `Events` 与原生 `element.Props.Events` 使用既有 DOMEvents 选项和快照合同；同步选项在通知快照前应用。可同步完成的本地动作在当前事件内生效，HTTP 或需远程计算的 Go 回调不会阻塞浏览器默认动作，也不模拟任意同步 JS 函数或 throw。只有 Search 自身 loading 抑制输入 Enter；按钮自身 loading 只抑制按钮 click，保留 mousedown 与祖先事件传播。

`button.Props.ResolveSemantic` 接收独立的 `button.Props` 快照，type/color/variant/danger/shape/size/disabled/iconPlacement 已解析，`Loading.Active` 表示当前可见 loading，Delay/Icon 保留 Go 声明元信息。SSR 预备有效 disabled、延迟 loading 和克隆 Search 类的有限状态；timer 与局部外观更新选择同一结果。`Href` 禁用时移除链接并在启用时恢复。

```go
ownButton := button.New(button.Props{Color: "danger", Variant: button.Outlined}, antgo.Text("检索"))
input.Search(input.SearchProps{
    Props: input.Props{Ref: input.NewRef("custom-query"), Size: "small"},
    EnterButton: ownButton,
    OnSearch: searchEndpoint.Binding(),
})
```

`input.Password` 复用实际 Input 的值、Form 字段和 Ref。`VisibilityToggle` 省略/true 显示图标，false 隐藏图标但仍保留 suffix 结构；对象可设置 `TabIndex`、静态 `Visible`、独立布尔 `Bind` 和 `OnVisibleChange`。静态 Visible 的回调只提出下一值，Bind 自动更新模型；两者互斥。只读允许显隐，禁用阻止显隐；click/hover 均支持 Enter、Space，长按 repeat 不重复切换，鼠标按下/抬起保留输入焦点与选区。外部 Type 被显隐状态的 password/text 覆盖。

```go
visible := state.New("password-visible", false)
passwordRef := input.NewRef("account-password")
input.Password(input.PasswordProps{
    Props: input.Props{Ref: passwordRef, Placeholder: "密码", AllowClear: true},
    VisibilityToggle: input.VisibilityToggle{Bind: state.Bind(visible)},
    IconRender: func(show bool) content.Node {
        if show { return content.Text("隐藏") }
        return content.Text("显示")
    },
})
```

`IconRender` 是纯函数，SSR 为两个布尔状态各准备一次内容，只挂载当前分支；可以返回 null、false、0、文本或 Go/templ 内容。两个 managed 分支沿现有全域 ID 契约使用独立显式 ID；不静默改写调用方 ID。`config.InputPasswordConfig` 独立提供 `semantic.Config`、Variant 和相同有限 IconRender，非 nil 空对象整体清继承；Provider 的 Go 内容使用既有 content.Registry Ref。Password 先合并自己的六部位默认与局部样式，再由 Input 合并其底层默认。Password resolver 收到 PasswordProps，保留原 Type/Size/VisibilityToggle，解析 disabled/variant；Input resolver 收到实际 password/text 类型及既有归一 size。前缀不匹配时保留原生未命中 icon CSS 的行为。

受控显隐按固定上游以 effect 同步收到的布尔值；它与密码字符串模型分离。挂载、focus、blur、实际 change 和隐藏请求沿原生时点异步移除密码的 value attribute，保留当前 IDL 值及选区，不把这种 DOM 属性清理描述为删除模型或服务器数据。默认 SVG 的原生 hover 会因图标子树替换重复触发 mouseover；需要稳定悬停演示时可采用上例文本图标。文档站提供 click、独立显隐模型、自定义 hover 和 Ref 实例。

`input.TextArea` 提供原生多行输入。`Rows`/`Cols` 保留显式零值，`wrap`、`hidden` 等原生属性通过 `Attrs` 传入。`AutoSize` 可为 bool 或 `AutoSizeOptions`，按实际值（空值时用 placeholder）、字体、宽度和换行测量；有限的零值、分数和倒置行数范围遵循固定上游及浏览器 CSS 赋值，不强行改成整数或 controlHeight。关闭 AutoSize 后恢复声明的高度、resize 与 overflow。

```go
notes := state.New("notes", "第一行\n第二行 😀")
ref := input.NewRef("notes-input")
input.TextArea(input.TextAreaProps{
    Ref: ref, Bind: state.Bind(notes), AllowClear: true,
    AutoSize: input.AutoSizeOptions{MinRows: option.Some(2.0), MaxRows: option.Some(5.0)},
    Count: &input.CountConfig{Max: option.Some(100.0), Show: true},
    Attrs: templ.Attributes{"aria-label": "备注"},
})
```

`config.TextAreaConfig` 在独立 TextArea 字段提供 AllowClear、AutoComplete、Variant 及语义默认；空对象整体替换，不继承 Input 默认对象。四部位为 `root`、`textarea`、`clear`、`count`。resolver 接收原始 `TextAreaProps`，不注入 Provider 的 disabled/size/variant；`DisabledWhen` 保持 Go 声明快照，影响实际控件和状态 selector。bare 时 root 与 textarea 是同一原生节点，root/普通 Style 最后合并；有包装时 textarea 样式独立，root 的 resize 按上游传给 textarea。

TextArea 的 `OnPressEnter` 在每次非 native isComposing 的 Enter keydown 发出，包含 repeat；compositionEnd 先触发 Change，再发外部 compositionEnd 快照。`OnResize` 传递实际 textarea 的布局宽高；内部 resize 观察不依赖用户是否绑定回调。Ref 的 Focus/Blur 操作真实 textarea，已有 Select/SetSelectionRange 是 Go 对原生 textarea 的动作映射，不提供 React resizableTextArea 对象。普通 Go 与 templ 仍不需要 Node。

`input.OTP` 提供逐格输入，`Length` 默认 6，支持整串粘贴、同步 `Formatter`、按索引返回内容的 `Separator`、`Mask`（bool 或字符串）、`Type`、`InputMode`、AutoComplete 与独立 `OTPRef`。Length 保留有限的零、负数和分数，实际格数按原生数组长度取整；分数长度下不会触发完整值通知。

```go
ref := input.NewOTPRef("verification-code")
input.OTP(input.OTPProps{
    Ref: ref,
    Length: option.Some(6.0),
    AutoComplete: option.Some("one-time-code"),
    Formatter: expr.Upper(expr.Value()),
    OnInput: entered,   // event.Binding[input.OTPInput]
    OnChange: complete, // event.Binding[input.OTPChange]
})
```

`OnInput.Values` 是每次有效输入后的逐格草稿。输入法组合期间保留原值，组合结束提交一次，忽略同帧重复 input，`OnChange.Value` 只在全部填满且内容改变时通知；两者使用 `value.Value` 保留 UTF-16 单元及 undefined，通过 JSON/IsUndefined/Decode 读取。内部仍使用真实 Input，继承 Input 的 clear/语义默认；clear 不提交 OTP 草稿。`Bind` 和命名 Form 只接收完整值，部分草稿属于 OTP 自己。Value 的变化在首次提交后镜像，父级重复同值不会覆盖本地草稿；独立 Value 可与显示用 DefaultValue 共存，命名 Form/Bind 沿既有单值来源规则。

`config.OTPConfig` 独立提供 Variant 与 `root`/`input`/`separator` 三部位语义，空对象整体替换。variant 依次从局部、Form、OTP defaults、Input defaults、全局配置解析。OTP resolver 只补默认 length 与有效 variant，保留原始 size/disabled。Ref Focus 聚焦首格，Blur 对全部格失焦；Form 的字段聚焦与滚动聚焦使用同一首格。服务端 UTF-8 不表示孤立 surrogate，SSR 显示替换字符；客户端逐格 UTF-16 与 callback JSON 保留原单元。Go DOMEvent 是快照，不复制 React 的事件对象、select/beforeInput 合成插件或 JS 同步函数调度。React hydrate 的 parsed 密码清理与 Go 的 SSR 保值分开验证；OnInput 的 Go HTTP echo 是异步端点，晚于 focus RAF 的回包更新值会把光标移到末端。HTTP Region 通过稳定 key 恢复草稿与原生选区，真实节点身份随片段替换。分隔符可嵌入 `element.New("input", element.Props{...})` 无皮肤原生编辑器，Style、DOMEvents、Disabled/DisabledWhen 与编辑快照沿既有 runtime；未编辑的原生编辑器保留 HTML parser 的初始选区；编辑后沿真实选区恢复。Class 保持调用方声明，主题变量仍随所在作用域更新。void input 不接受实际子内容，`element.HTML` 仍只接容器。

Input 的方法通过既有本地或 Go 响应事务执行；焦点回调先于 cursor 设置，失败恢复原焦点、选区与滚动并丢弃暂态回调。方法不向 Go 暴露 DOM 对象，也不等于直接同步调用浏览器方法：

```go
ref := input.NewRef("editor")
input.New(input.Props{Ref: ref, DefaultValue: option.Some("A😀B")})
button.New(button.Props{OnClick: event.Do[button.Click](
    ref.Focus(input.FocusOptions{Cursor: input.CursorAll, PreventScroll: true}),
)}, antgo.Text("聚焦并全选"))
```

`config.CurrentConfig(ctx)` 读取有效通用配置，`config.Current(ctx)` 读取主题；`config.Prefix(ctx, suffix, custom)` 解析组件前缀。三个现有组件也支持独立 `PrefixCls`。前缀使用单个 class token，支持中文，拒绝 ASCII 空白、控制字符和损坏的 Unicode；样式和客户端查找使用保留的组件/part 标记，实际 class 随前缀输出，内部 CSS 变量名保持稳定。组件按各自上游规则输出或继承方向和语言；Input 使用 RTL 样式并从 DOM 继承语言，清除文案仍由配置语言提供。消息沿创建者的配置解析；Region 携带并校验目标配置，非法上下文在业务回调前失败。

`locale.EnUS()`、`locale.ZhCN()` 等 73 个语言函数来自固定上游完整数据；`locale.Load(name)` 校验动态名称，`locale.Supported()` 返回内置清单。语言值不可变，`With(overrides)` 深合并已知字段并返回新快照，`locale.New(name, data)` 创建使用同一字段契约的自定义语言包。未知字段、null 和错误类型报错；`Text(path...)` 对缺失文本使用固定英文包的同一路径，存在但非文本的值报错。日期/时间数据保持原样，日期组件的解析与时区行为随组件实现验证。

浏览器只接收实际作用域声明的语言包和用于缺失文本的英文基础数据，不打包全部语言翻译。73 份完整数据通过 `go test ./locale` 验证传输摘要；`npm --prefix tools/web run test:locale` 对照独立上游 oracle，默认只读，更新期望须显式 `node tools/web/locale-fixtures.mjs --update`。`/configuration` 展示继承、显式覆盖、RTL、自定义前缀、嵌套输入及 Region，支持 `?csp=1`。全组件配置覆盖仍在推进。

## 自定义 Go 算法

```go
const brand theme.Algorithm = "go:brand@1"
registry, err := theme.NewRegistry(theme.Definition{
    Name: brand,
    Derive: func(seed, previous theme.Token) (theme.Token, error) {
        seed["controlHeight"] = seed["controlHeight"].(float64) + 4
        return theme.Builtin(theme.DefaultAlgorithm, seed, previous)
    },
})
if err != nil { return err }
app, err := antgo.New(antgo.Options{
    Algorithms: registry,
    ThemeEndpoint: "/actions/theme",
})
if err != nil { return err }
mux.Handle(app.ThemeEndpoint(), app.ThemeHandler())
// Provider / PageProps.Config:
custom := theme.Config{Algorithm: []theme.Algorithm{brand}}
```

算法接收独立的 seed / previous map，数值统一为 `float64`；返回完整 map token 后，共用内置的 alias、继承与组件默认值规则。`theme.Builtin` 返回 alias 转换前的内置派生结果，便于扩展。回调必须是纯函数并能并发调用；算法名称采用 `go:slug@version`，规则改变时必须更新版本。注册表不可变、按 App 隔离；名称指纹用于检查能力一致性，不代表能对 Go 函数体自动求哈希。未注册名称、缺失 token、错误类型与回调错误均明确失败。

SSR、事件上下文恢复和显式主题端点使用同一注册表。`SetTheme`、`SetToken` 和 `SetTokenFrom` 遇到尚未计算的 Go 配置时调用该端点；沿用 `PageProps.Transport` 的 headers / credentials，宿主为端点设置自己的认证与 CSRF 策略。等待期间保持原界面，提交前重新读取当前模型与父主题；新选择或组件销毁使旧计算失效，计算失败不提交同组模型和样式。

预计算可用 `registry.Resolve(config, parent)`，再通过 `config.SetResolved(scope, result)` 切换，无需端点请求。该动作快照结果并使用 `inherit=false` 的独立配置；之后的 Region 恢复仍要求相同版本的算法注册。没有配置 `ThemeEndpoint` 时，SSR 和已有结果仍可使用，新计算明确报错。浏览器缓存最近 32 份结果，单次事务另外保留所需答案，不因缓存淘汰反复计算。`/themes/go` 提供 Go 算法、预计算、异步重算及 Region 场景，支持 `?csp=1`。

## Switch 布尔输入

```go
enabled := state.New("notifications", false)
control := switcher.New(switcher.Props{
    ID: "notifications-switch",
    Bind: state.Bind(enabled),
    CheckedChildren: antgo.Text("开启"),
    UncheckedChildren: antgo.Text("关闭"),
    Attrs: templ.Attributes{"aria-label": "接收通知"},
})
```

组件包为 `example.com/shop/internal/antgo/components/switcher`。`Checked` 优先于 `Value`，`DefaultChecked` 优先于 `DefaultValue`，包括显式 false；受控值同时存在时默认值不决定当前 UI。`Bind` 和命名 `Form.Item` 仍独占值。Loading 强制禁用，显式 `Disabled: option.Some(false)` 覆盖 Provider 禁用。Small、RTL、自定义前缀、文字槽、左右键与原生按钮激活均使用组件自带资源。

`OnChange`、`OnClick` 的 `switcher.Change` 携带提议 Checked 及可序列化事件快照。左右键在值相同时也触发 OnChange；OnClick 只在点击时触发。`switcher.NewRef(id)` 的 Focus/Blur 返回本地动作。Form 自动绑定布尔字段，并共用同步 normalize、校验和 reset；事件保留 normalize 前的提议值。

`semantic.Style` 使用 kebab-case CSS 属性与带单位的字符串值。`Style` 为根声明，`ClassNames`/`Styles` 支持 root、content、indicator；静态 Provider 默认项使用 `config.Props.Switch`。`ResolveSemantic` 是纯 Go 函数，接收 `semantic.Info{Props: switcher.Props}`，SSR 对可达 checked/disabled 组合求值并序列化，浏览器按当前状态选择；不会向函数暴露 Loading=true/Disabled=false 的不可能组合。模型与 Form 提供当前 Checked，非受控模式保持调用者未指定的 Checked。样式以页面 nonce 输出并随 Region、销毁和回滚管理。

Provider 函数先注册，再把引用放进配置；不序列化 Go 闭包，也不要求浏览器执行 Go：

```go
resolvers, err := semantic.NewRegistry(semantic.Definition{
    Name: "go:notifications@1", Component: "Switch",
    Resolve: func(info semantic.Info) semantic.Slots {
        props := info.Props.(switcher.Props)
        color := "#0050b3"
        if props.Disabled.Or(false) { color = "#8c8c8c" }
        return semantic.Slots{Styles: semantic.Styles{"root": {"background": color}}}
    },
})
if err != nil { log.Fatal(err) }
styleRef, err := resolvers.Ref("go:notifications@1")
if err != nil { log.Fatal(err) }
app, err := antgo.New(antgo.Options{Semantics: resolvers})
if err != nil { log.Fatal(err) }
provider := config.Provider(config.Props{Switch: &semantic.Config{Resolve: styleRef}}, control)
```

注册表在 App 内不可变，resolver 必须纯净且支持并发；语义改变时修改版本化名称。摘要标识注册的名称/组件组合，不是函数体哈希。Region 请求恢复引用后，对新控件 Props 重新求值。未知名称、错误组件或能力摘要不符在业务回调前拒绝。Provider 对象整体替换：省略 Switch 继承父对象，显式空对象清除整个父默认项。静态语义、resolver 结果依次合并，普通 Provider.Style 随后覆盖根声明，再合并局部语义与普通 Style。Switch 的 Go 回调读取合并后的 Size 和 Disabled。未指定也未继承时，Size 为空字符串，Disabled 为 false。

原生事件使用 `Props.Events: event.DOMEvents`。例如 `{Type: event.KeyDown, Binding: keyboard.Binding(), PreventDefault: true}` 在浏览器同步阻止默认动作，再向 `event.DOMEvent` 端点发送快照。Capture 与 bubble 可分别声明，Passive 与 PreventDefault 不能同时启用。`Properties` 用 `value.Value` 保留实际存在的原生字段；touch/clipboard/transfer/animation 携带元信息，不包含 File/Blob 字节，也不提供 DOM 方法。事件名采用原生 DOM 名称（例如 focus/blur、mouseenter/leave），不是 React 的合成事件对象。禁用/Loading 过滤鼠标激活事件，同时保留原生指针、触摸、部分悬停及手工派发的键盘事件。箭头 OnChange 先于 bubble keydown，原生 Enter/Space 默认激活不额外重复切换。

AutoFocus 在初次与实际新挂载时聚焦可用按钮；重复 mount 不抢焦点。Region 全部可回滚操作成功后处理新控件的聚焦请求，显式聚焦/移焦命令优先。事务内的事件回调暂存，成功后发送；失败恢复原焦点并丢弃暂态请求。演示与边界见文档站 `/components/switch?csp=strict`。

## 维护者

在库内开发时，导入路径跟随当前 [go.mod](go.mod)。先看[开发入口](CONVENTIONS.md#日常开发)，再按[改动范围选择检查](CONVENTIONS.md#选择检查)。开发和验证命令不会自动提交、推送或发布。


## 全局 Wave 与声明效果

`config.Props.Wave` 同时支持根 PageProps.Config 和局部 Provider；当前 Switch、Button（非 Text/Link）、Checkbox/Group 及 Radio/Group 接入同一实现。省略指针继承父对象，`&wave.Config{}` 整体恢复默认对象，部分配置也整体替换父对象。`Disabled` 只抑制新触发，不清除已经运行的效果；控件 Disabled/Loading 在 capture 时决定是否接收事件。

```go
config.Provider(config.Props{
    ID: "feedback",
    Wave: &wave.Config{
        TriggerType: wave.PointerUp,
        ShowEffect: &wave.Effect{Layers: []wave.Layer{{
            Style: semantic.Style{"border": "2px solid", "pointer-events": "none"},
            Styles: map[string]expr.Expression{
                "border-color": wave.Token("colorPrimary"),
                "width": wave.Pixels(wave.Node("width")),
            },
            Duration: 800 * time.Millisecond,
            Easing: "ease-out",
            Keyframes: []wave.Keyframe{
                {Offset: 0, Style: semantic.Style{"opacity": "0.8", "transform": "scale(1)"}},
                {Offset: 1, Style: semantic.Style{"opacity": "0", "transform": "scale(1.7)"}},
            },
        }}},
    },
}, switcher.New(switcher.Props{}))
```

`TriggerType` 支持 Click（默认）、MouseDown、MouseUp、PointerDown、PointerUp。监听使用 capture，同帧最后一次事件胜出，下一 RAF 使用最新 Wave 对象、实际目标和当前全局 token。已排队的事件不会因控件随后 Disabled 或更换 TriggerType 被取消；帧前 Wave.Disabled=true 或卸载会取消。目标优先固定 `.ant-wave-target` 后代，否则使用根节点。默认效果跟踪实际几何和颜色，允许重叠；Checkbox 默认仅在选中时绘制 quick 效果。

ShowEffect=nil 使用默认效果；`&wave.Effect{}` 完全替换为不绘制。Layer 支持安全 CSS、文本/类、关键帧、When、Duration/Delay/Easing 表达式、Iterations 和 Loop。Styles 与每帧 Styles 在触发帧求值，覆盖同名静态声明；CSS 值须为字符串，尺寸可用 wave.Pixels。Duration/Delay 为 Go time.Duration，动态表达式返回毫秒数或 CSS 时间字符串；Easing 返回 CSS timing-function。时长为零立即结束，Loop 持续到所属组件销毁。未声明关键帧的图层保留到其时长结束。

`wave.Info(name)` 从表达式 Value 取 className、component、themeScope、token、node、event；辅助 Token/Node/Event 读取对应字段。node 提供 id/tagName、width/height/left/top、rect 和 checked；event 是原生事件可序列化字段（包含 targetID、RAF 时为 null 的 currentTargetID）。token 为当前实值 GlobalToken，组件字段仅包含显式覆盖。`themeScope` 表示本库配置范围，未伪造上游 CSS-in-JS hashId；未指定 colorSource 为 undefined。可用 `Events` 监听 `antgo:wave` 取得隔离的 detail 快照，Go 通知不会代替本地绘制时机。

`wave.Set("feedback", wave.Config{Disabled: true})` 返回本地动作，与模型、主题、Region 共用预校验和回滚；动态设置随后续 Go/Region 请求恢复。效果创建失败明确报告并清理本次节点与 nonce 样式，不改变已经完成的 checked/业务事件；卸载取消待执行 RAF，清除运行图层、动画、观察器和样式，失败恢复不重放瞬时效果。受管声明效果不等价于任意 JavaScript showEffect 的 DOM 副作用或自定义返回值；此兼容边界继续保留在覆盖清单中。普通接入无需 JavaScript、Node 或新增依赖，演示见文档站 Switch 页。


## 图标前缀、尺寸别名与 Switch 原生行为

根 `PageProps.Config` 和局部 `config.Props.IconPrefixCls` 默认为 `anticon`；省略或空字符串继承父配置，显式 `"anticon"` 可恢复默认前缀。它独立于组件 PrefixCls 和 theme.Inherit，并随 Region 请求恢复。Switch/Button 内置 Loading 及 Form 四种默认反馈图标使用相同的前缀、角色、ARIA 和静态 SVG；自定义图标保持调用者内容。消费者无需安装图标 npm 包或 React。

```go
config.Provider(config.Props{
    IconPrefixCls: "glyph",
    ComponentSize: config.Medium,
}, switcher.New(switcher.Props{Loading: true}))
```

`config.Medium` 和 `button.Medium` 表示标准尺寸。未指定也未继承时，`config.CurrentConfig` 返回的 `ComponentSize` 为空字符串，具体组件使用各自的默认尺寸。`config.Middle`、`button.Middle` 和 Input 的 `"middle"` 沿用上游兼容行为。Switch 支持 Medium、Small 和兼容 Middle/Default；这些中等尺寸显示相同，但 resolver 会保留显式拼写。普通 title、tabindex、ARIA 等使用已有 Attrs。

内置 Loading 在 motion=false 与 prefers-reduced-motion 下仍保持固定上游的 1 秒无限旋转；关闭的是组件过渡。Button 自定义 Loading.Icon 不被通用 SVG 规则强制旋转，调用者可提供自己的动画。

Switch 方向键按浏览器 keyCode 37/39 激活，对应上游 React keydown 的数字 which 归一化；仅人工设置 key 字符串不会生成方向键，左右键切换到当前值时不再触发 OnChange。普通 HTML form.reset() 重置原生表单字段并保留自持状态的 Switch；AntGo Form 使用既有模型和字段重挂载重置命名 Switch，未命名开关保留状态。演示见文档站 Switch 页“原生按钮与 Form Reset”和“图标前缀与显式尺寸”。

Empty 空状态支持本地 Go/templ 内容、语言、语义样式和主题插图：

```go
package main

import (
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/empty"
    "example.com/shop/internal/antgo/content"
    "github.com/a-h/templ"
)

func emptyState() templ.Component {
    return empty.New(empty.Props{
        Image: empty.PresentedImageSimple(),
        Description: content.Text("还没有项目"),
    }, antgo.Text("创建第一个项目"))
}
```

`Image` 与 `Description` 的零值表示省略；`content.Bool(false)` 隐藏内容，`content.Number(0)` 保留零，`content.View(component)` 组合本地 Go/templ 节点。省略图片或 `content.Null()` 继承 Provider，省略说明使用语言包。`HasFooter` 显式描述 opaque children 的存在性；false 不执行隐藏内容，true 保留空页脚。`PresentedImageSimple()` 保留内置图身份，`content.View(empty.SimpleImage())` 仅渲染同形 SVG。Provider 自定义图片先在 `content.NewRegistry` 注册，将注册表交给 `antgo.Options.Contents`，通过 `content.Use(ref)` 引用，Region 恢复会验证引用。详见演示站 `/components/empty`。

Space 的逻辑项在 Go 与 templ 中使用相同组件入口：

```go
package main

import (
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/button"
    "example.com/shop/internal/antgo/components/input"
    "example.com/shop/internal/antgo/components/space"
    "example.com/shop/internal/antgo/config"
    "example.com/shop/internal/antgo/content"
    "github.com/a-h/templ"
)

func spacedActions() templ.Component {
    return space.New(space.Props{Size: [2]any{12, 20}, Separator: content.Text("|")},
        antgo.Text("项目"),
        button.New(button.Props{}, antgo.Text("操作")),
        space.Compact(space.CompactProps{Size: config.Small},
            space.Addon(space.AddonProps{}, antgo.Text("https://")),
            input.New(input.Props{Placeholder: "example.com"}),
        ),
    )
}
```

每个 Go 参数是一个不透明逻辑元素；templ 通过 `@space.Child() { ... }` 声明各项，body 只执行一次。`space.Value(content.Node)` 明确标量/空值，空 Child 与空标量有不同存在性；Go slice 以 variadic 展开，templ 以循环展开。未标记 templ slot 作为一个不透明元素，不能与 Child/Value 声明混合。`Compact` 不增加 cell 包装，`NoCompactStyle` 显式清空紧凑上下文；Region 分别保存目标 cell 的尺寸/方向/首尾边界。`Addon` 使用独立 `Addon` token，variant/status/disabled 由自身控制。普通 `button.Props.Style` 使用受管 nonce 样式表，可覆盖紧凑样式。完整用法见 `/components/space`。


Skeleton 使用同一套 Go/templ 入口管理加载内容：

```go
package main

import (
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/skeleton"
    "example.com/shop/internal/antgo/option"
    "github.com/a-h/templ"
)

func loadingContent(loading bool) templ.Component {
    return skeleton.New(skeleton.Props{
        Loading: option.Some(loading), Avatar: true, Active: true,
        Paragraph: skeleton.ParagraphConfig{Rows: option.Some(3), Width: []any{"100%", "80%", 120}},
    }, antgo.Text("加载完成的真实内容"))
}
```

`Loading` 省略时显示骨架；显式 false/null 无包装输出内容，隐藏内容不执行。`Avatar`/`Title`/`Paragraph` 接受 bool 或对应配置，数字宽度为 px，零行与零宽保持原意。`Skeleton.Avatar/Button/Input/Image/Node` 使用 `ElementProps`；普通 `Style` 作用内部 `content`，`Styles["root"]` 作用外层。独立元素不继承 Provider 的 Skeleton 语义配置；Avatar/Button/Input 继承组件尺寸。Node 默认空内容，Image 使用内置 SVG。详细存在性、语义与主题规则见文档站 `/components/skeleton`。

Grid 通过 Row / Col 组织 24 等分与弹性列：

上游独立的 Row、Col 入口重导出 Grid 中的同一实现；Go 接入统一使用 `example.com/shop/internal/antgo/components/grid` 的 `grid.Row`、`grid.Col`，两项共享下面的参数、演示与测试。

```go
package main

import (
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/grid"
    "example.com/shop/internal/antgo/option"
    "github.com/a-h/templ"
)

func responsiveLayout() templ.Component {
    return grid.Row(grid.RowProps{
        Gutter: [2]any{grid.Responsive[any]{grid.XS: 8, grid.MD: 24}, 12},
        Wrap: option.Some(true),
    },
        grid.Col(grid.ColProps{XS: 24, MD: 12}, antgo.Text("左侧")),
        grid.Col(grid.ColProps{XS: 24, MD: 12}, antgo.Text("右侧")),
    )
}
```

`RowProps` 提供 Gutter、Align、Justify、Wrap；`ColProps` 提供 Span、Order、Offset、Push、Pull、Flex 与 XS 至 XXXL 七档尺寸。响应式列接受数字或 `ColSize`；基础与响应式属性按 CSS 逐属性级联，零值保留。`grid.Observe` 可将七档结果绑定到 `state.Binding[grid.Screens]` 并调用类型化端点，不输出可见包装。SSR gutter 选择最高已声明断点，响应式对齐等待浏览器匹配。切换主题时观察器按新断点重新订阅；列数值媒体按同一页面根前缀与 Col 前缀缓存首次配置。详见文档站 `/components/grid`。

Layout 提供页面区域与响应式 Sider：

```go
package main

import (
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/layout"
    "example.com/shop/internal/antgo/option"
    "github.com/a-h/templ"
)

func workspaceLayout() templ.Component {
    return layout.New(layout.Props{HasSider: option.Some(true)},
        layout.Sider(layout.SiderProps{Collapsible: true, Breakpoint: layout.MD, CollapsedWidth: 0}, antgo.Text("导航")),
        layout.New(layout.Props{},
            layout.Header(layout.PartProps{}, antgo.Text("标题")),
            layout.Content(layout.PartProps{}, antgo.Text("内容")),
            layout.Footer(layout.PartProps{}, antgo.Text("页脚"))),
    )
}
```

Sider 的 `Collapsed` / `DefaultCollapsed` 保留显式 false，`Bind` 可绑定 bool 模型。`OnCollapse` 传递 collapsed 与原因，`OnBreakpoint` 接收 bool；固定断点独立于 Grid token。内容始终保留，Trigger=null 隐藏触发器；不透明 Go/templ children 可用 `HasSider` 声明 SSR 布局。未来才显示的自定义 Go trigger 用 `PrepareTrigger` 显式预备一次有限内容，首次显示才挂载；需要新 Go 内容时使用 HTTP Region。详细 API、主题与区域恢复见文档站 `/components/layout`。

主题 token 迁移可在开发模式诊断，生产 wire 不携带诊断描述：

```go
package main

import (
    "log"
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/layout"
    "example.com/shop/internal/antgo/components/skeleton"
    "example.com/shop/internal/antgo/config"
    "example.com/shop/internal/antgo/option"
    "example.com/shop/internal/antgo/theme"
    "github.com/a-h/templ"
)

func diagnosticApp() (*antgo.App, error) {
    return antgo.New(antgo.Options{Development: true,
        WarningHandler: func(message antgo.Warning) { log.Print(message.Message) },
    })
}
func diagnosticBody() templ.Component {
    return config.Provider(config.Props{
        Warning: &config.WarningConfig{Strict: option.Some(false)},
        Theme: &theme.Config{Components: map[string]theme.Component{
            "Layout": {Token: theme.Token{"colorBgBody": "#edf2fa"}},
            "Skeleton": {Token: theme.Token{"color": "#ccd9ea"}},
        }},
    }, layout.New(layout.Props{}, skeleton.New(skeleton.Props{})))
}
```

上例提示改用 `Layout.bodyBg` 与 `Skeleton.gradientFromColor`，现代字段优先。token 警告不受 `Warning.Strict=false` 的 prop 弃用聚合控制；纯计算或只有 Provider 时不发布，组件实际消费后才发布。Go 每个成功请求独立去重，浏览器每页按完整消息去重；失败渲染/事务不占用缓存。透明 Skeleton 与预备内容真实激活同样适用。该成功发布边界与原生 render 时副作用不同，详细说明和交互演示见 `/configuration/token-warnings`。


### Tag、受控标签与选择组

Tag 支持 filled / outlined / solid、13 种预设颜色、状态与自定义色、链接和关闭。Checkable 是绝对受控控件；Group 单选使用可空指针，多选保留交互顺序。以下是独立 Go 接入，也展示跨 Region 可恢复的原生关闭根注册：

```go
package main

import (
    "log"
    "net/http"
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/tag"
    "example.com/shop/internal/antgo/config"
    "example.com/shop/internal/antgo/content"
    "example.com/shop/internal/antgo/element"
    "example.com/shop/internal/antgo/option"
    "example.com/shop/internal/antgo/state"
    "github.com/a-h/templ"
)

func main() {
    roots, err := content.NewRegistry(content.Definition{
        Name: "go:tag-close@1",
        Root: func(attrs templ.Attributes, _ templ.Component) templ.Component {
            return element.HTML("span")(attrs, antgo.Text("×"))
        },
    })
    if err != nil { log.Fatal(err) }
    closeRoot, err := roots.Ref("go:tag-close@1")
    if err != nil { log.Fatal(err) }
    app, err := antgo.New(antgo.Options{Contents: roots})
    if err != nil { log.Fatal(err) }
    checked := state.New("tag-checked", false)
    selected := state.New[*string]("tag-selected", nil)
    choices := []tag.GroupOption[string]{{Value: "go", Label: antgo.Text("Go")}, {Value: "templ", Label: antgo.Text("templ")}}
    body := config.Provider(config.Props{ID: "tag-scope", Tag: &config.TagConfig{Closable: option.Some(true), CloseRenderer: closeRoot}},
        tag.New(tag.Props{ID: "tag", Color: option.Some("blue")}, antgo.Text("标签")),
        tag.Checkable(tag.CheckableProps{ID: "checked-tag", Bind: state.Bind(checked)}, antgo.Text("可选")),
        tag.Group(tag.GroupProps[string]{ID: "single-tags", Options: choices, Bind: state.Bind(selected)}),
        tag.MultipleGroup(tag.MultipleGroupProps[string]{ID: "multiple-tags", Options: choices, DefaultValue: option.Some([]string{"go"})}),
    )
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
        if err := app.Document(antgo.PageProps{Title: "Tag"}, body).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`Icon` / `CloseRenderer` 将属性直接交给一个真实 span 或 SVG 根；需要跨 Region 恢复的 Provider 根使用 `content.Definition.Root` 与版本化 Ref。`Content` 支持明确的标量存在性；opaque Go 内容可用 `HasContent` 声明，单个链接子项用 `HasAnchorChild` 声明 Wave。`CancelClose` / `CancelCloseWhen` 或 `CloseEvents.PreventDefault` 同步取消关闭，Go `OnClose` 接收快照。普通内容引用 `content.Use(rootRef)` 使用空属性渲染该根。组件与 App 的版本、资源、CSP 和生命周期仍沿统一入口管理。

### Alert 警告提示

Alert 提供四种状态、标题/描述/操作区、banner、outlined/filled、Provider 与七个语义部位。以下完整程序无需 Node 或业务 JavaScript：

```go
package main

import (
    "log"
    "net/http"
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/alert"
    "example.com/shop/internal/antgo/content"
    "example.com/shop/internal/antgo/option"
    "github.com/a-h/templ"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    body := alert.New(alert.Props{
        ID: "saved", Type: alert.Success,
        Title: content.Text("保存成功"),
        Description: content.Text("变更已保存。"),
        ShowIcon: option.Some(true),
        Close: &alert.CloseConfig{Attrs: templ.Attributes{"aria-label": "关闭提示"}},
    })
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
        if err := app.Document(antgo.PageProps{Title: "Alert"}, body).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`Close` 与 `Closable` 互斥。关闭点击忽略 `preventDefault`，继续冒泡；普通动画结束移除真实 Alert div 和所属子组件，再发布 `AfterClose`；`motion=false` 即刻移除且不调用该回调。`Ref.ID()` 指向真实 div，内部 `display:contents` 控制节点保存 Region 关闭状态；同身份更新保留关闭，reset 重新创建。`ErrorBoundary` 接收显式 Go `Error` / `Stack`，nil 时透明输出 children；不捕获 Go 渲染错误，也不执行 React CSR 的 `componentDidCatch`。详细优先级与交互见 `/components/alert`。

### Result 结果页

七种状态、三张异常插图、六个语义部位及 Provider/theme 配置均可由普通 Go 或 templ 使用。下面是独立的完整程序：

```go
package main

import (
    "log"
    "net/http"

    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/result"
    "example.com/shop/internal/antgo/content"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    body := result.New(result.Props{
        Status: result.Success,
        Title: content.Text("提交成功"),
        SubTitle: content.Text("可以继续查看详情。"),
        Extra: content.Text("感谢使用"),
    }, antgo.Text("这里也支持普通 Go / templ 内容。"))
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
        if err := app.Document(antgo.PageProps{Title: "Result"}, body).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`Status` 默认为 `Info`，异常状态为 `Forbidden` / `NotFound` / `ServerError`。`Icon`、`Title`、`SubTitle`、`Extra`、`Body` 使用 `content.Node`：`0` 保留包装，`true` 和空片段保留空包装，`null` / `false` / 空字符串省略内容槽。普通状态的空字符串 Icon 使用默认图标，null / false 隐藏；异常状态始终使用固定插图。`PresentedImage403()` / `404()` / `500()` 可单独使用。

非 nil Go children 切片保留 body 的逻辑存在性；templ slot 单次渲染后按非空输出判断，`HasBody` 可显式覆盖 opaque 内容。`Provider.Result` 非 nil 时整体替换；六部位为 `root` / `icon` / `title` / `subTitle` / `extra` / `body`。`Ref.ID()` 指向真实 div；根默认没有 role，明确 role / aria / data 可用 Attrs。动态主题示例见 `/components/result`。结构样式按前缀、hash 和 CSS 变量命名空间隔离。ZeroRuntime 模式可通过 `result.Styles()` 显式引入默认样式。

### Radio 单选框

单项、按钮及泛型 Group 共用同一个输入生命周期。以下示例演示如何在 Go 中使用 Radio。

```go
package main

import (
    "log"
    "net/http"

    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/radio"
    "example.com/shop/internal/antgo/option"
    "example.com/shop/internal/antgo/state"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    initial := "email"
    selected := state.New("contact", &initial)
    body := radio.Group(radio.GroupProps[string]{
        ID: "contact-method", Bind: state.Bind(selected),
        OptionType: radio.ButtonOption,
        Options: []radio.GroupOption[string]{
            {Value: "email", Label: antgo.Text("邮件")},
            {Value: "phone", Label: antgo.Text("电话")},
            {Value: "other", Label: antgo.Text("其他"), Disabled: option.Some(true)},
        },
    })
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
        if err := app.Document(antgo.PageProps{Title: "Radio"}, body).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`radio.New` / `Button` 使用 bool Checked / DefaultChecked / Bind；`Group[T]` 使用可空 `*T`，普通标量组以 nil 表示未选择，`Choice` 或非空 Options 提供成员。T 支持 string、有限且安全的数值、bool 或保留 undefined/null 的 `value.Value`；数值 1 与字符串 "1" 保持不同，尚未映射对象引用身份。`OnChange` 分别接收 `radio.Change`、`GroupChange[T]`、`ChoiceChange[T]`，Go 端点仍需显式注册。

单项未受控时，输入与内层图标变化，外层 wrapper 的 checked class 沿固定上游保留原始 Checked；原生 HTML form.reset 仅改变 input，不重置组件或模型。AntGo Form 通过统一 store 和字段重挂载恢复初值。Group 自动生成非空 name，显式空字符串保留；同 name、同 form 的成员还遵循原生互斥和固定 React DOM 的 props 恢复行为，不把其他 owner 的模型一起改写。

成员的 `root` / `icon` / `label` 语义支持 Provider.Radio 和纯 Go resolver；Group 的 ClassNames、Styles 和 ResolveSemantic 支持 root、item、itemIcon 和 itemLabel。`NewRef(id)` 的 ID / InputID 指向实际 input，NativeElementID 指向内部 span，WrapperID 指向 label；Focus/Blur 聚焦输入。完整演示见 `/components/radio`。整组及仅成员 Region 替换共用目标上下文恢复：成员继承当前 Group 的选择、name、禁用和形态，更新/删除/重加成员不重建父 Group 或另存选择；成员 reset 不重置父 Group。


静态 `Group[value.Value]` 的 `Value: option.Some(&undefined)`（undefined 为 `value.Value{}`）按原生语义视为未指定，仍使用 DefaultValue；null 是受控值，不回退。缺省 undefined 与显式 null 会分别匹配同值选项。受控 Group 变为非受控时，原生 hook 将内部选择同步为 undefined，不重新应用默认值；后续用户选择继续自持。

Bind / 命名 Form.Item 继续显式独占值，不与 Value / DefaultValue 同时声明；Form 字段缺失、显式 undefined 与 null 在 SSR 和浏览器均保持区别。固定上游允许 Form store 为 undefined 时 Group 单独显示 defaultValue，当前 Go API 不提供这种双重值来源，需使用字段初值；这一界限仍列为待完整映射的 Form 组合。跨 Region 替换返回普通 Choice/New/Button 即可，不手工传父 Group 状态。成员的 name/形态由真实目标 owner 校验，错误上下文在提交前拒绝。演示页新增“undefined 与 null 的控权”和“只替换成员，保留 Group”。

### Spin 加载中

延迟、嵌套内容、全屏和自动进度可直接由本地模型驱动，普通消费者无需 Node 或组件脚本：

```go
package main

import (
    "log"
    "net/http"

    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/button"
    "example.com/shop/internal/antgo/components/spin"
    "example.com/shop/internal/antgo/content"
    "example.com/shop/internal/antgo/event"
    "example.com/shop/internal/antgo/state"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
        loading := state.New("loading", false)
        body := antgo.Group(
            button.New(button.Props{OnClick: event.Do[button.Click](state.Toggle(loading))}, antgo.Text("切换加载")),
            spin.New(spin.Props{
                ID: "report-loading", Bind: state.Bind(loading), Delay: 300,
                Description: content.Text("正在加载报告…"),
            }, antgo.Text("正文始终保留。")),
        )
        if err := app.Document(antgo.PageProps{Title: "Spin"}, body).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`Spinning` 省略为 true；`Bind` 与显式 Spinning 互斥。`Percent: option.Some(float64(50))`、`AutoPercent: true`、`BindPercent` 是三个互斥进度入口。内置圆环把数值绘制到 0–100；自定义指示器接收未限制的 percent。自动进度每 200ms 按固定上游阶梯推进，停止不补成 100，重启从 0 开始。`Delay` 允许负整数，按原生先隐藏再在计时任务显示；等待期间停止会取消。三种尺寸为 Small / Medium / Large，保留弃用 Default 别名。

`Body` 使用 `content.Node`，null / false / 0 均保留 container；Go children 与 templ children 仅执行一次，空的 opaque templ slot 可用 `HasChildren` 声明。`Description` 为省略或 null 时使用弃用 `Tip`；0 输出裸文本 0，true 输出空说明部位。`Fullscreen` 使用当前根 div，不创建 portal；隐藏时保留根并关闭指针拦截。

`RenderIndicator` 转发完整属性到单个原生根，可配 `IndicatorAttrs` 和 `IndicatorStyle` 保留初始声明；`Indicator` 可引用注册的 native-root 内容，false / 0 / 空串沿原生返回默认加载点，`EmptyIndicator` 表达有效空元素。指示器准备一次、只在实际显示时挂载嵌套控件，隐藏时释放；正文持续保留。`config.SpinConfig` 的非 nil 对象整体替换继承，根 `PageProps.Config.Spin` 与局部 Provider 均使用 `config.SpinConfig{Indicator: content.Use(ref)}`，其中 `ref` 来自 `antgo.Options.Contents` 对应的注册表。`antgo.Options.SpinIndicator`（content.Node）与 `EmptySpinIndicator` 提供独立 App 默认值，二者互斥。选择沿局部 → Provider → App 的 nullish 顺序；局部 / Provider 非 nullish 标量直接使用内置加载点，不继续回落；合法空元素保持空输出。Provider 的 `Indicator` 接受 `content.Node`，与 `EmptyIndicator` 互斥。空 Provider 仅清除父 Provider 对象，不能清除独立 App 默认。Ref 必须登记 native Root；opaque Go View / builtin 不作为原生根。参见 `/components/spin/defaults?app=a`，另有 b / none / empty / false / owned。App 创建后默认不可变，不模拟进程级 setter 的可变与 React 重渲染通知；Go 有限内容继续 SSR 准备一次，真正 HTTP 懒生成与连续内容回调仍待实现。

语义部位为 root / section / indicator / description / container，mask / tip 为弃用别名；Provider 普通 Style 参与 root，局部普通 Style 最后覆盖。纯 Go resolver 为 spinning 两态预求值；AutoPercent / BindPercent 配合 Go resolver 明确报错，固定声明样式正常。任意 Go 内容随每个 percent tick 重新执行仍属于动态内容边界，不用初值快照冒充同步函数。`Ref.ID()` 定位真实 div；显式 Attrs aria-busy 只覆盖 ARIA 声明，不改内部加载状态。完整演示见 `/components/spin`。

### Progress 进度条

```go
package main

import (
    "log"
    "net/http"

    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/button"
    "example.com/shop/internal/antgo/components/progress"
    "example.com/shop/internal/antgo/event"
    "example.com/shop/internal/antgo/option"
    "example.com/shop/internal/antgo/state"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
        percent := state.New("job-progress", float64(25))
        body := antgo.Group(
            button.New(button.Props{OnClick: event.Do[button.Click](state.Set(percent, float64(75)))}, antgo.Text("更新进度")),
            progress.New(progress.Props{
                Type: progress.Circle, Bind: state.Bind(percent),
                Success: &progress.SuccessOptions{Percent: option.Some(float64(10))},
            }),
        )
        if err := app.Document(antgo.PageProps{Title: "Progress"}, body).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`Type` 支持 Line / Circle / Dashboard，`Percent` 默认 0，`ShowInfo` 默认 true。绘制分别限制总进度和成功部分为 0–100；ARIA 从原始成功进度（存在时）或总进度读取整数部分，显式 `Attrs` 可覆盖声明。未指定 `Status` 时，原始整数值到达 100 后显示成功。`Size` 支持 small / medium、数字、SizePair、SizeBox；Width、TrailColor、GapPosition 保留弃用兼容诊断。`StrokeColor` 接受 CSS 颜色、分段颜色数组或有序 `Gradient`；线条排序 stop，圆形保持插入顺序。分段用 `Steps` 或 `StepOptions`，线条支持 Rounding / RoundingMode，圆形固定 Math.round。

`Format` 返回 `content.Node`，接收限制后的 percent / successPercent；ShowInfo=false 时不执行，children 忽略。普通 Go Format、Rounding、ResolveSemantic 和 Provider resolver 在真实 SSR / Region 渲染执行；连续本地 Bind 无法同步执行 Go，组合会报错。纯本地格式可用 `FormatTemplate: option.Some("{percent}%")`，本地 rounding 为 Round / Floor / Ceil。动态任意 Go 格式通过 Region 正常重渲染，示例见 `/components/progress`。

`config.Props.Progress`（包括根 `PageProps.Config.Progress`）为整体覆盖的语义配置，五部位是 root / body / rail / track / indicator，局部 Style 最后覆盖 root；ComponentSize 不改变 Progress 尺寸。六个 token 与组件算法沿同一主题规则。20px 及以下圆环使用真实 Tooltip；格式控件首次显示时挂载，默认隐藏后保留，随 Tooltip 实例销毁释放。`Ref.ID()` 指真实 div，`Events` 支持既有类型化 DOM 动作。严格 CSP、模型和动态主题无需消费者 Node 或脚本。启用 `ZeroRuntime` 时，在页面头部加入 `progress.Styles()`。

### Badge 徽标与 Ribbon

```go
package main

import (
    "log"
    "net/http"

    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/badge"
    "example.com/shop/internal/antgo/components/button"
    "example.com/shop/internal/antgo/content"
    "example.com/shop/internal/antgo/event"
    "example.com/shop/internal/antgo/state"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
        count := state.New("notifications", 9)
        body := antgo.Group(
            button.New(button.Props{OnClick: event.Do[button.Click](state.Set(count, 10))}, antgo.Text("10 条消息")),
            badge.New(badge.Props{BindCount: badge.Bind(state.Bind(count))}, antgo.Text("通知")),
            badge.Ribbon(badge.RibbonProps{Text: content.Text("推荐")}, antgo.Text("卡片内容")),
        )
        if err := app.Document(antgo.PageProps{Title: "Badge"}, body).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`Count`、`Text`、`Body` 使用 `content.Node` 保留 undefined / null / false / 0 / 空串。`OverflowCount` 默认 99，`ShowZero` 控制严格零值，`Dot` 在零值时关闭。`Title: content.Null()` 或 `content.Bool(false)` 取消自动标题。`Size` 为 Medium / Small，Default 为弃用别名；Badge 不继承 Provider 的通用尺寸。`Status` 和 `Color` 使用 `option.Value` 区分未传与空串。`Offset` 的 X 按 parseFloat 换算像素，Y 保留 CSS 单位。

`BindCount` / `BindText` 用 `badge.Bind(state.Bind(model))` 接受标量及可空、可省略标量模型，静态值与同属性绑定互斥。`BindDot` / `BindShowZero` 接受 bool 绑定。数字滚动、离场缓存与剩余计时属于展示状态；正文保留身份。连续标量绑定配合 Go 语义 callback 会明确报错，可使用声明样式。

`RenderCount` 或登记 native Root 的 Count Ref 接收单个原生根属性。`CountAttrs`、`CountClass`、`CountStyle` 表达原计数元素的声明，原元素样式优先于普通 Badge Style。自定义根沿原生不接收 indicator 语义样式、自动 title/data-show 或 Color。空 `content.View(templ.NopComponent)` 表达空 Fragment；非空不透明 Count View / 普通 Ref 明确报错，请使用单根入口。任意 React 多根内容和连续 Go 重执行仍保留为边界。

`config.Props.Badge` / `Ribbon` 在根与局部 Provider 使用同一 `semantic.Config`，非 nil 空对象整体清除继承。Badge 的 root / indicator 与 Ribbon 的 root / content / indicator 分别沿原生部位合并；独立状态 Badge 的普通 Style 作用于 root，普通计数作用于 indicator。Ribbon 的 Class / Style 作用于 indicator，RootClass 作用于包装层。Badge Ref 指向 span，Ribbon Ref 指向 wrapper div；Ribbon 的 ID / Attrs / Events 是 Go 扩展。Ribbon 共用 Badge 的 9 个组件 token，演示与 API 见 `/components/badge`。完整跨浏览器、物理触摸、任意内容和最终视觉验收仍按覆盖清单推进。


### Tooltip 文字提示

```go
package main

import (
    "log"
    "net/http"
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/tooltip"
    "example.com/shop/internal/antgo/content"
    "example.com/shop/internal/antgo/element"
    "github.com/a-h/templ"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    mux := http.NewServeMux()
    mux.Handle(app.AssetPrefix(), app.Assets())
    mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
        body := tooltip.New(tooltip.Props{
            ID: "save-tip", Title: content.Text("保存当前修改"),
            RenderTrigger: element.HTML("button"),
            TriggerAttrs: templ.Attributes{"type": "button"},
            Trigger: []string{"hover", "focus"},
        }, antgo.Text("保存"))
        if err := app.Document(antgo.PageProps{Title: "Tooltip"}, body).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), 500)
        }
    })
    log.Fatal(http.ListenAndServe("127.0.0.1:8080", mux))
}
```

`New` 默认用 span 包装不透明 Go/templ 子内容；`RenderTrigger` 把完整属性转发到一个原生根，保留原有 ARIA。`Title` / `Overlay` 用 `content.Node` 表达缺省、null、false、0、空串与有限内容，数字 Title 0 优先于 Overlay。`PrepareTitle` 明确在 SSR 调用一次；它不表示浏览器可以重执行 Go 闭包或在打开时发起隐式 HTTP。

`Open` / `DefaultOpen` 用 `option.Value[bool]`，`Bind` 接入布尔模型；`BindTitle` 接入连续字符串模型。静态 Open 为受控值，交互只发布 OnOpenChange 提议；模型绑定同时写回。默认 hover 延迟 0.1 秒；Trigger 支持 hover/focus/click/contextMenu/touch 和显式空列表。十二种 Placement、Arrow、PointAtCenter、Align、AutoAdjustOverflow、ZIndex、PopupContainer（容器 ID 或 inline）对应浮层配置；Ref 提供 TriggerID/PopupID/ContentID 和 ForceAlign 命令。

`Fresh` 控制关闭时的内容缓存，`DestroyOnHidden` 控制离场后的 DOM 销毁。嵌套控件只在浮层真正创建时挂载，由同一 Runtime 持有，支持 Region 与公开 destroy/mount。默认 portal 挂 body，保留原主题/Provider、实际 Form 与 Radio 上下文，隔离 Compact 与 Form.Item 字段状态。`UniqueProvider` 用稳定 ID 定义共享显示组。

空标题会隐藏非受控提示，但保留 `DefaultOpen` 的打开意图；绑定标题变为非空时可以自动显示。Unique 组在入场期间只保留最后一次请求，入场结束后切换到该请求时的内容；内部 fade 动画不推进队列。成员的打开模型可以同时为 true，共享浮层仍只显示一个成员。嵌套 Provider 的主题变化、空 Tooltip 配置和 `Unique=false` 都保留外层组，本层 `Unique=true` 新建独立组；Region 替换保留逻辑组。

Provider 具有独立寿命：移除全部触发器后仍保留当前浮层、隐藏缓存、待显示项和延迟，销毁 Provider 才清理。共享浮层保留打开请求的语义样式；标题内容在 UniqueProvider 位置的配置上下文中准备，浮层根保留触发器请求的 CSS 命名空间。触发器主题退出会卸载其变量表，标题内的控件继续随存活的 Provider 主题更新。

根 `PageProps.Config.Tooltip` 与局部 `config.Provider` 使用同一 `TooltipConfig`：非 nil 空对象清除继承的整个组件配置。Provider 的普通 Class/Style 进入 popup，局部普通 Class/Style 按固定基准忽略；ClassNames/Styles 有 root/container/arrow 三个部位。全局 `config.Props.PopupContainer` 提供容器 ID，组件显式值优先。演示见 `/components/tooltip`；任意 React 内容工厂、HTTP 懒生成、连续 Go 闭包和完整跨浏览器验收仍按覆盖清单推进。

### Popover 气泡卡片

```go
package main

import (
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/popover"
    "example.com/shop/internal/antgo/content"
    "example.com/shop/internal/antgo/element"
    "github.com/a-h/templ"
    "net/http"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { panic(err) }
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
        card := popover.New(popover.Props{
            ID: "task-card", Title: content.Text("当前任务"),
            Content: content.Text("查看详情或继续编辑。"), Trigger: []string{"click"},
            RenderTrigger: element.HTML("button"), TriggerAttrs: templ.Attributes{"type": "button"},
        }, antgo.Text("任务详情"))
        if err := app.Document(antgo.PageProps{Title: "Popover"}, card).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    if err := http.ListenAndServe(":8080", mux); err != nil { panic(err) }
}
```

Title / Content 独立保留空值与元素身份；RenderTitle / RenderContent 在真实 Go SSR 或 Region 渲染执行。BindTitle / BindContent 为两个独立字符串模型，只接受存在、非 nullable 的 string 来源；它们与任意语义 Go callback 不组合。交互内容首次打开挂载，默认关闭保留草稿，DestroyOnHidden 在关闭后释放。显式打开的空卡片保留空容器，空内容触发器不改变打开状态。

`config.Props.Popover`（含根 PageProps.Config）整体替换，只影响自己的五部位 root / container / arrow / title / content。Tooltip 默认值不会流入 Popover。普通 Class / Style 沿固定上游在交互 Popover 中不生效；使用 RootClass、ClassNames、Styles 或兼容 OverlayStyle。十二位置、颜色、箭头、受控开关、动态主题、wireframe、Ref.ForceAlign 复用同一弹层运行时。默认不加入 Tooltip.UniqueProvider；Unique 显式开启互操作。Panel 仅对应上游内部静态检查面板，其普通 Style 同时作用于根和容器。开发模式下 width / minWidth 弃用 token 沿实际样式消费发布、按页面去重；生产不输出诊断描述。演示见 `/components/popover`；完整共享主题运行方式、任意跨端函数和最终兼容验收仍见 coverage。

### Avatar 头像与头像组

```go
package main

import (
    "log"
    "net/http"
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/avatar"
    "example.com/shop/internal/antgo/content"
    "example.com/shop/internal/antgo/option"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    mux := http.NewServeMux()
    mux.Handle(app.AssetPrefix(), app.Assets())
    mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
        members := avatar.Group(avatar.GroupProps{
            Size: "large",
            Max: &avatar.Max{Count: option.Some(2.0)},
        }, avatar.New(avatar.Props{Body: content.Text("周")}),
           avatar.New(avatar.Props{Body: content.Text("王")}),
           avatar.New(avatar.Props{Body: content.Text("陈")}))
        if err := app.Document(antgo.PageProps{Title: "Avatar"}, members).Render(r.Context(), w); err != nil {
            log.Print(err)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`Src / Icon / Body` 接受 `content.Node`，字符串 Src 渲染真实 img，元素 Src 优先于 Icon；图片失败后回退 Icon 或文字。`Alt / SrcSet / CrossOrigin` 使用 `option.Value[string]` 保留空字符串，`Draggable` 使用 `option.Value[bool]`。`PreserveImageOnError / PreserveImageWhen` 声明原生 onError 严格返回 false 的行为；`OnError` 是独立类型化通知，任意 Go 函数不会变成浏览器同步函数。`BindSrc / BindSrcSet / BindText` 是显式字符串模型扩展；复杂变化使用真实 Go Region。

`Size` 支持 small / medium / large、数字（含 0）和七断点 `avatar.Responsive`；未知 key 不参与匹配。只观察文字容器，保留原生 size 单独变化不重算 scale 的规则。Group 继承 size / shape，局部 Avatar 优先；Group 的 0 尺寸回落父上下文。Max.Count=0 回退旧 MaxCount，负数与小数沿原生 slice 规则处理。溢出复用真实 Popover，默认关闭销毁，可显式 `DestroyOnHidden: option.Some(false)` 保留内容。

Go variadic 子项每个计一项；templ 中可直接放 Avatar，其余 opaque 内容用 `avatar.Child`，标量用 `avatar.Value`，片段用 `avatar.Fragment` 展开。null / bool 不计数，0 / 空文本保留，空 Go 组件计一项；不通过重复渲染推测结构。`config.Props.Avatar` 仅提供 Class / Style，空对象整体清除父对象。`Ref.ID()` 分别指 Avatar span / Group div，Group 不转发任意原生属性。四个旧 max 参数在开发模式输出弃用诊断。

演示见 `/components/avatar`。自定义组件前缀会按 CSS 字面值转义。启用 `ZeroRuntime` 时，在页面头部加入 `avatar.Styles()`。组件单独使用 `PrefixCls` 时，把相同的前缀传给 `avatar.Styles`。

### Card 卡片、网格与描述

```go
package main

import (
    "log"
    "net/http"
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/card"
    "example.com/shop/internal/antgo/content"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    mux := http.NewServeMux()
    mux.Handle(app.AssetPrefix(), app.Assets())
    mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
        view := card.New(card.Props{
            Title: content.Text("项目概览"),
            Extra: content.Text("更多"),
            Actions: []content.Node{content.Text("编辑"), content.Text("分享")},
            TabList: []card.TabItem{
                {Key: "overview", Label: content.Text("概览"), Body: content.Text("概览标签内容")},
                {Key: "details", Label: content.Text("详情"), Body: content.Text("详情标签内容")},
            },
            TabBarExtraContent: content.Text("导航操作"),
        }, card.Meta(card.MetaProps{
            Title: content.Text("AntGo UI"),
            Description: content.Text("Go 与 templ 内容"),
        }))
        if err := app.Document(antgo.PageProps{Title: "Card"}, view).Render(r.Context(), w); err != nil {
            log.Print(err)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`card.Grid(GridProps, ...children)` 默认有 hover 效果，`card.Meta(MetaProps)` 提供 Avatar / Title / Description 三槽。Card 支持 Title / Extra / Cover、Actions、Loading、Small / Medium、Inner、Outlined / Borderless。Loading 使用真实 Skeleton，只替正文，不执行隐藏内容。Card 与 Meta 分别使用 `config.Props.Card` / `CardMeta` 的独立语义对象；Card 普通 Style 最后作用 root，旧 HeadStyle / BodyStyle 低于语义样式。Ref.ID 指实际 div，对应 Grid / Meta 的 nativeElement。

templ 中可直接声明 New / Grid / Meta；其他 opaque 内容用 `card.Child`，标量用 `card.Value`，逻辑片段用 `card.Fragment`。Fragment 展平后直接 Grid 触发 contain-grid，普通包装和 opaque 组件的后代不穿透。正文的 null / bool 项省略，0 / 空文本 / opaque 空组件保留正文。Actions 不过滤空内容，按切片长度分配宽度。所有内容只渲染一次，普通 Go 消费无需 Node。

`TabList`、`ActiveTabKey`、`DefaultActiveTabKey`、`TabBarExtraContent`、`TabProps` 与 `OnTabChange` 复用公开 Tabs。TabList 的 nil 不渲染导航，非 nil 空切片仍保留导航头；旧 Tab 标签只在 Label 未声明时生效，显式 null / 空文本 / 0 保留原意。HasLabel 可额外声明零 Node 的 undefined 标签，保留字段存在性而不回落旧 Tab。TabBarExtraContent 接受 content.Node 或 tabs.Extra 的左右内容。TabChange 携带实际 key；使用 TabProps.BindActiveKey 连接字符串模型，无需为 Card 声明另一份标签状态。

Card 显式 ActiveTabKey 覆盖 TabProps 的 activeKey（含 Go 模型绑定）；未指定时保留 TabProps.ActiveKey，DefaultActiveTabKey 回落 TabProps.DefaultActiveKey。Card 的 TabList、导航 Class 和 TabBarExtraContent 最后覆盖 TabProps 同项。切换时先调用 TabProps.OnChange，再调用 Card.OnTabChange，两者都收到实际 key；Card 未传额外内容也会清除 TabProps 的额外内容，OnTabClick 等其他参数继续透传。Tabs 默认随 Card 取 large / small，TabProps.Size 优先。内层未指定 ID / Ref 时采用 Card 实际 ID 加 `-tabs`，便于 Region 保留身份；嵌套 TabProps 的快照沿 tabs.Props.Clone 唯一入口。

演示见 `/components/card`。Card 复用 Tabs 的切换动画和溢出菜单。通过 `TabItem.BodySource` 按需查询内容，隐藏时保留已加载的面板，销毁后重新打开会再次查询。`Grid` 和 `Meta` 作为 Card 子节点时应用卡片样式。

### Tabs 标签页

```go
package main

import (
    "log"
    "net/http"
    antgo "example.com/shop/internal/antgo"
    "example.com/shop/internal/antgo/components/tabs"
    "example.com/shop/internal/antgo/content"
)

func main() {
    app, err := antgo.New(antgo.Options{})
    if err != nil { log.Fatal(err) }
    mux := http.NewServeMux()
    mux.Handle("GET "+app.AssetPrefix(), app.Assets())
    mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
        view := tabs.New(tabs.Props{ID: "project-tabs", Items: []tabs.Item{
            {Key: "overview", Label: content.Text("概览"), Body: content.Text("项目概览")},
            {Key: "details", Label: content.Text("详情"), Body: content.Text("详细内容")},
        }})
        if err := app.Document(antgo.PageProps{Title: "Tabs"}, view).Render(r.Context(), w); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
        }
    })
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

`tabs.New(Props)` 返回 `templ.Component`，Ref.ID 指实际根 div；Items 的 key 唯一且允许空字符串。ActiveKey 为受控值，DefaultActiveKey 初始化非受控状态，BindActiveKey 连接字符串模型。模型绑定与显式 ActiveKey 互斥。OnChange / OnTabClick / OnEdit / OnTabScroll 可连接本地动作或显式 Go HTTP 端点；可编辑标签的添加删除只通知，Items 由业务更新。

支持 line / card / editable-card、small / medium / large、top / bottom / start / end、RTL、Extra、TabBarGutter、More 溢出导航及 26 个主题 token。Provider.Tabs 提供语义默认对象、注册内容图标与数值指示线配置；内层非 nil 对象整体替换。语义节点为 root / item / remove / indicator / body / content / header / popup.root。

方向键和 Home / End 移动焦点，Enter 或空格选择。触摸拖动标签栏后松手可惯性滚动，再次触摸会停下。面板首次访问后默认保留状态。`DestroyOnHidden` 在离场结束后卸载隐藏内容，`ForceRender` 保留面板。通过 `Item.BodySource` 注册的查询在首次激活时加载，与 `Body` 互斥。

`More.Open` 控制溢出菜单，`More.BindOpen` 绑定布尔模型，两者互斥。未设置这两项时才读取上游的 `More.Visible`。`OnOpenChange` 优先于 `OnVisibleChange`。

使用 `Items` 表达 React 的标签页。受管理的 `Label` 需要独立的 `MenuLabel`，避免导航与溢出菜单共用控件。用 `More.PopupRenderWithInfo` 定制实际溢出项的搜索和空态。`Indicator.Size` 接受数值或声明式 `IndicatorScale`。`RenderTabBar` 在 Go 渲染页面或更新 Region 时执行。演示见 `/components/tabs`。

### Button Provider 默认值

`config.ButtonConfig` 的 `Resolve` 使用 `semantic.Registry` 的版本化 `Button` 引用；其余直接字段保留 `Class`、`Style`、`ClassNames`、`Styles`，并支持 `Color`、`Variant`、`Shape`、`AutoInsertSpace`、`LoadingIcon`。根 `PageProps.Config` 与透明 Provider 使用同一编码，省略对象继承，非 nil 空对象整体重置。

局部完整 Color/Variant pair 优先，其次 Type/Danger、局部 Variant=solid、Provider 完整 pair、Provider Variant=solid，最后 default/outlined；Ghost 最后将 solid 转为 outlined。Shape 按局部→Provider→default，支持 square、circle、round；square 与 default 均不添加形状类。自动中文间距按局部→Provider→true。LoadingIcon 使用可序列化的 `content.Node`（动态 Go 内容用注册 Ref），局部 Loading.Icon 优先，Provider false/null/0/空串退回内置图标。

语义样式依次合并 Provider 静态/回调、Provider 普通 Style、局部静态/回调、局部普通 Style，保留首次声明槽位。Provider 与局部函数均接收独立 `button.Props`；type/color/variant/danger/shape/size/disabled/实际 loading/iconPlacement 已归一，其余原始声明保持，自动 ID 不进入回调。函数须纯净，浏览器选择预备结果，Region 恢复时重新求值；不承诺任意连续 Go 函数在浏览器执行。默认/暗色/紧凑、Search 标准与克隆演示见 `/components/button`。

### Style 声明精度

`semantic.Style` 的 CSS 值使用带单位的原始字符串，例如 `"top": "200.03125px"`；空字符串用于清除声明。Affix、Divider、Button（含 Search 按钮）和 TextArea 的客户端样式保留原始数值、声明顺序与空值清除，HTTP Region 恢复和本地更新沿同一来源处理。SSR 保留有效原始声明，跨 shorthand/longhand 的空值清除由客户端完成。原始精度与空值示例见 `/configuration/style-precision`；组件完整状态仍以 coverage 为准。

### Affix 固钉

```go
ref := affix.NewRef("pinned")
config.Provider(config.Props{
    TargetContainer: container.Element("scroll"),
    Affix: &config.AffixConfig{Class: "pin-placeholder"},
}, affix.New(affix.Props{
    Ref: ref, OffsetTop: option.Some(12.0),
    OnChange: changed.Binding(),
}, button.New(button.Props{Type: button.Primary}, antgo.Text("保存"))))
// 可用于 event.Do 或 HTTP 响应：
ref.UpdatePosition()
```

`container.Window()`、`Element(id)`、`None()` 声明浏览器目标；零值继承 `config.Props.TargetContainer`，根默认 Window。元素 ID 在实际测量时重新解析，缺失即原生 null，同 ID 目标替换后重新绑定监听。OffsetTop/Bottom 为有限数值选项，保留零、负数与小数；两者省略默认 top=0，同时指定时 top 优先。回调比较创建该测量任务时的渲染状态并发送 `affix.Change`；首次滚动若两个独立 RAF 都早于提交，两次测量会沿原生行为分别通知相同的 true，不去重。目标 null 或全零隐藏矩形保留此前状态，初始 null 不固定。

普通 `Class` / `Style` 与 Provider.Affix 默认作用外层，`RootClass`、前缀、hash 与 CSSVar 类仅在固定后的内部根。尺寸由原生 ResizeObserver 与独立 RAF 测量，动态几何使用受生命周期管理的 nonce CSS；Region 同身份恢复及显式 UpdatePosition 复用同一实例。目标只监听自己的滚动等事件，保留上游横向滚动和祖先移动限制。外层 padding 会与占位尺寸形成上游同样的 ResizeObserver 反馈，应将内容间距放在 children 内层。`theme.Components["Affix"].Token["zIndexPopup"]` 默认 `zIndexBase+10`；zeroRuntime 模式可显式包含 `affix.Styles()` 的默认前缀结构 CSS。示例见 `/components/affix`，完整验收状态见 coverage。

### Slider 滑动输入条

```go
volume := state.New("volume", 30.0)
slider.New(slider.Props[float64]{
    ID: "volume-slider", Bind: state.Bind(volume),
    Min: option.Some(0.0), Max: option.Some(100.0),
    Step: option.Some(5.0), AriaLabelForHandle: "音量",
})
slider.New(slider.Props[[]float64]{
    Range: slider.RangeConfig{DraggableTrack: true},
    DefaultValue: option.Some([]float64{20, 60}),
})
```

`Props[T]` 的单值使用 `float64`，范围使用 `[]float64`；`Value`、`DefaultValue`、`Bind` 沿用互斥的值来源。`RangeConfig` 支持整段拖动与可编辑范围；`Step: option.Null[float64]()` 只选择已有刻度。`Marks` 的 `content.Node` 标签可放真实 Go/templ 内容，数值零仍显示。`Orientation`、`Reverse`、键盘和 `NewRef(id).Focus()/Blur()` 使用实际 handle。

`TooltipConfig` 嵌入 `tooltip.Props`，`Formatter` 接受同步 `expr.Expression`，显式 null 关闭提示。`OnBeforeChange`、`OnChange`、`OnAfterChange`、`OnChangeComplete` 发送 `slider.Change[T]`；`OnFocus`、`OnBlur` 发送实际原生事件快照。`config.Props.Slider` 提供 `root`、`tracks`、`track`、`rail`、`handle` 五部位语义默认值，主题域为 `Slider`。正常演示、API 和 Go 用法见 `/components/slider`，验证依据见兼容性清单。

### Tree 树形控件

```go
selected := state.New("selected", []string{})
tree.New(tree.Props[string]{
    ID: "project-tree", BindSelected: state.Bind(selected),
    DefaultExpandedKeys: option.Some([]string{"project"}),
    TreeData: []tree.Node{{
        Key: "project", Title: content.Text("项目"),
        Children: []tree.Node{
            {Key: "docs", Title: content.Text("文档")},
            {Key: "src", Title: content.Text("源码")},
        },
    }},
})
```

`Props[K]` 声明键的类型；`ExpandedKeys`、`SelectedKeys`、`CheckedKeys` 分别控制展开、选择与勾选，`BindExpanded`、`BindSelected`、`BindChecked` 连接对应模型。`Checkable` 开启级联勾选，`CheckStrictly` 独立保存 `checked` 与 `halfChecked`；`Multiple` 开启多选。节点可单独禁用或禁止勾选，标题接受真实 `content.Node`，动态 Go 内容通过 Region 更新。

`Height` / `ItemHeight` 设置虚拟列表，`NewRef(id)` 提供 `Focus`、`Blur`、`ScrollTo`。普通 `Style` 作用于树列表，`RootStyle` 和 `root` 语义作用于外层；`config.Props.Tree` 提供 `root`、`item`、`itemIcon`、`itemTitle`、`itemSwitcher` 五部位默认值，主题域为 `Tree`。正常演示、参数与 Go 用法见 `/components/tree`，验证依据见兼容性清单。

### List 列表

```go
list.New(list.Props[string]{
    DataSource: []string{"使用指南", "组件 API"}, Bordered: true,
    RenderItem: func(title string, index int) templ.Component {
        return list.Item(list.ItemProps{}, list.Meta(list.MetaProps{
            Title: content.Text(title), Description: content.Text("Go / templ 内容"),
        }))
    },
})
```

`Item`、`Meta`、`Value` 和 `Fragment` 组合真实内容。`ItemLayout` 支持横向和竖向布局；`GridConfig` 复用 Grid 的断点和间距，`PaginationConfig` 复用 Pagination 并支持上、下或两端分页。`RenderItem` 的 index 从当前页的 0 开始。

分页中动态执行 Go 回调使用 `NewRenderer(path, props, RendererConfig[T])`，声明稳定 `Ref` 和版本，通过 `app.EventHandler(renderer)` 注册端点，页面渲染 `renderer.List()`。固定 `Current` / `PageSize` 的内容可由调用方 Region 更新。`config.Props.List` 设置根 Class / Style 及 Item 的 actions / extra 语义默认值，主题域为 `List`。正常演示和参数见 `/components/list`；固定 6.7.4 的 Listy 是独立组件，验证依据见兼容性清单。

### Masonry 瀑布流

```go
masonry.New(masonry.Props[string]{
    Columns: 3, Gutter: 16, Fresh: true,
    Items: []masonry.Item[string]{
        {Key: key.String("guide"), Data: "使用指南", Children: content.Text("Go 内容")},
        {Key: key.String("api"), Data: "组件 API", Children: content.Text("另一项内容")},
    },
})
```

`Columns` / `Gutter` 支持断点配置；`Column` 指定条目优先进入的列，排布始终使用实际 DOM 高度。`Fresh` 观察条目尺寸变化，`OnLayoutChange` 提供原条目与实际列；`Provider.Masonry` 和局部语义支持 `root`、`item`。

动态 Go `ItemRender` 使用显式 `NewRenderer`、稳定 Ref / Version 与 HTTP 端点，页面渲染 `renderer.Masonry()`。每个角色初始按 column 0 准备一份内容，实际列变化后重新请求；普通静态内容使用 `Item.Children`。SSR live 根保持空容器和高度 0，挂载后真实测量。正常演示和 API 见 `/components/masonry`，完整未验范围见 coverage。

### Typography 排版

```go
typography.Title(typography.TitleProps{
    BlockProps: typography.BlockProps{
        Props: typography.Props{Content: content.Text("开始使用 AntGo UI")},
    },
    Level: option.Some(2.0),
})
typography.Paragraph(typography.ParagraphProps{
    Props: typography.Props{Content: content.Text("使用 Go / templ 组织正文。")},
    Copyable: true,
})
```

`New`、`Title`、`Text`、`Paragraph`、`Link` 保留各自原生入口；`Content` 表示单个 child，`Nodes` 明确多个 child。普通 Go / templ children 保留为完整内容来源。文字类型、七种装饰、链接属性、复制、真实 TextArea 编辑与省略使用同一组件配置。

编辑提交通过 `EditConfig.OnChange` 通知业务，正文由业务更新；`EditingBind`、`ExpandedBind` 仅管理对应 UI 状态。CSS 单/多行省略与标量的 DOM 实测分开处理；任意 Go 内容的 JS 测量仍需补齐明确角色来源，当前不静默降为 CSS。`Provider.Typography` 与局部语义支持 `root`、`actions`、`action`、`textarea`；标题上下间距 token 支持数字与字符串。正常演示与 API 见 `/components/typography`，完整未验范围见 coverage。

`CopyConfig.Text` 可使用 `typography.CopyTextSource{URL: "/sources/report-copy", Headers: map[string]string{"X-Copy-Source": "report"}, WithCredentials: false}`（值或指针）。每次点击才发出无正文的 POST，SSR 不请求，也不向来源发送页面正文或 DOM 参数；来源必须返回 HTTP 2xx 的 JSON string。空字符串沿原规则回退到 children。`Format` 的 `text/plain`、`text/html` 及成功后的 `OnCopy` 保持原复制行为。取得正文期间显示 loading；HTTP、JSON 或响应类型错误会清除 loading，允许再次点击，不写剪贴板也不触发成功回调。移除组件会取消未完成的来源请求，旧请求不会晚写剪贴板或回调。普通演示包括按需正文、HTML 格式与空结果回退。

### Image 图片

```go
image.PreviewGroup(image.GroupProps{},
    image.New(image.Props{
        Src: "/images/cover.svg", Width: 240,
        Alt: option.Some("封面插画"),
    }),
    image.New(image.Props{
        Src: "/images/detail.svg", Width: 120,
        Alt: option.Some("细节插画"),
    }),
)
```

`New` 支持真实加载、失败回退、Go 封面和专属进度占位；默认预览提供缩放、旋转、翻转、拖动与键盘操作。`PreviewGroup` 不增加可见容器，未声明 `Items` 时使用子图片注册，显式空数组保留空集合。`Preview.Bind` 与 `GroupPreview.BindCurrent` 接入现有模型。要让 Go 语义函数随分组索引更新，请同时声明非空的 `Items`。

普通 `Class` / `Style` 作用于图片，容器使用 `Styles.root`。Provider 支持 `ImageConfig`、六个组件 token 和十三个语义部位；固定上游公开入口不消费四个进度语义类名，对应样式仍有效。`BindCurrent` 与 Go 语义 resolver 的组合当前会明确报错。

`image.NewRenderer` 和 `image.NewGroupRenderer` 根据当前图片和变换调用 `ImageRender` 与 `ActionsRender`，分组还可用 `CountRender` 显示计数。构造时提供稳定 ID 和 `RendererConfig.Version`，将 Renderer 经 `app.EventHandler` 注册到其 `Path()`，以 `r.Image()` 或 `r.PreviewGroup(...)` 渲染。回调可使用 `Origin` 保留原生图片或操作组。运行示例见 `/components/image?capabilities=1`。

### Notification 通知提醒框

```go
notices := notification.NewRef("page-notices")
antgo.Group(
    notification.NewHolder(notification.HolderProps{Ref: notices}),
    button.New(button.Props{
        OnClick: event.Do[button.Click](notices.Success(notification.Args{
            Title: content.Text("保存成功"),
            Description: content.Text("修改已保存。"),
        })),
    }, antgo.Text("显示通知")),
)
```

支持六种 Placement、同 Key 更新、MaxCount、Stack、自动关闭进度及悬停暂停。`Duration` 默认 4.5 秒，显式 null、false 或非正数保留通知。`Sources` 与 `OpenSource` 提供有界的真实 Go 内容；`NewRenderer` 通过显式 HTTP 来源提供动态内容，校验资源、模型与主题后发布。关闭按钮或自动关闭触发 OnClose，程序 Destroy 与数量淘汰不触发。

局部 Holder 继承声明位置的 Provider；包级静态动作使用 App 根配置，初页只有 HTTP 静态动作时声明 `NewGlobalHolder()`。Provider 支持 `NotificationConfig` 与 11 个语义部位。GetContainer 支持元素选择器和元素 Ref，可定位已登记的 ShadowRoot 内的元素。正常演示与 API 见 `/components/notification`，完整未验范围见 coverage。

动态通知中首次插入的 Input 直接采用指定宽度。已有内容的后续宽度变化沿用正常过渡。

### Transfer 穿梭框

```go
target := state.New("features", []string{"theme"})
transfer.New(transfer.Props[string]{
    Ref: transfer.NewRef("feature-transfer"),
    DataSource: []transfer.Item{
        {Key: "guide", Title: "使用指南"},
        {Key: "theme", Title: "主题配置"},
    },
    BindTargetKeys: state.Bind(target),
    Render: func(item transfer.Item) transfer.RenderResult {
        return transfer.RenderResult{Label: content.Text(item.Title)}
    },
})
```

目标列表由 `TargetKeys` 或 `BindTargetKeys` 控制；省略 `SelectedKeys` / `BindSelectedKeys` 时，组件保存勾选状态。支持搜索、Shift 连选、分页菜单、OneWay、RTL、Provider 与 29 个语义路径。标签展示由 `Render` 显式提供，检索文本可用 `RenderResult.Value` 单独声明。

Go 标签在 source / target 两个角色分别准备；跨栏卸载后重建，需要持久化的业务值使用 Bind。`RenderAction` 通过 `ActionInfo.Render` 复用真实 Button，回调先于移动执行。

`transfer.NewRenderer` 的 `RendererConfig` 可声明实时 `Footer`、`SelectAllLabels` 和 `ListRender`。回调读取当前栏的选择、搜索和分页状态。构造时提供稳定 ID 和 Version，将 Renderer 经 `app.EventHandler` 注册到其 `Path()`，以 `r.Transfer()` 渲染。运行示例见 `/components/transfer?capabilities=1`。

### AutoComplete 自动完成

```go
query := state.New("query", "")
autocomplete.New(autocomplete.Props[string]{
    Ref: autocomplete.NewRef("query-input"),
    Bind: state.Bind(query),
    Options: []autocomplete.Option{
        {Value: "Button", Label: content.Text("Button 按钮")},
        {Value: "Select", Label: content.Text("Select 选择器")},
    },
})
```

自由输入会更新值，默认不按文本过滤建议；键盘 Backfill、IME、模型、Form 与 Ref 复用实际 Select 控制器。AllowClear 默认 false，清除提出的 undefined 由可空类型或 value.Value 表达。单个自定义输入接受真实 input.New / input.TextArea，保留子声明及原回调，不创建镜像输入。

主题和 Provider 沿 Select 域，支持九个公开语义部位。正常演示与 API 见 `/components/autocomplete`；第三方输入、动态语义/Go 内容及完整验收范围以 coverage 为准。

### Mentions 提及

```go
message := state.New("message", "")
mentions.New(mentions.Props{
    Ref: mentions.NewRef("message-input"),
    Bind: state.Bind(message),
    Options: []mentions.Option{
        {Value: option.Some("alice"), Label: content.Text("Alice")},
        {Value: option.Some("bob"), Label: content.Text("Bob")},
    },
})
```

建议由 keyup 搜索，并在真实 textarea 光标处插入内容；支持多前缀、Split、同步表达式过滤、禁用/加载、光标锚定浮层及 GetMentions 解析。字符串模型、Form、Ref 和有限 Go 标签沿原生命周期接入，远程建议使用显式 HTTP 与 Region。

Provider.Mentions 有独立主题域，提供 Variant、AllowClear 和四个语义部位。正常演示与 API 见 `/components/mentions`，完整能力与未验范围见 coverage。

### Table 表格

`table.Props.SortDirections` 指定整张表的排序顺序。单列的 `SortDirections` 优先，其次是公共列配置。显式空切片不会回退到默认顺序。`NoDefaults` 只跳过公共列。查看 `/components/table` 中的排序、筛选、选择、固定列和虚拟滚动示例。

### Carousel 走马灯

```go
hero := carousel.NewRef("hero")
carousel.New(carousel.Props{
    Ref: hero,
    Arrows: true,
    Slides: []carousel.Slide{
        {Key: key.String("news"), Content: templ.Raw("<h3>最新消息</h3>")},
        {Key: key.String("activity"), Content: templ.Raw("<h3>活动预告</h3>")},
    },
})
```

InitialSlide 设置初页，Ref.Next、Prev、GoTo 和 AutoPlay 操作实际实例；BeforeChange / AfterChange 可更新业务状态。支持横向/纵向、RTL、fade、四侧指示点、自动播放和真实拖动/触摸。Provider.Carousel 的 Class/Style 作用于内部 slick-slider，RootClass 和 ID 属外层。

无限轮播的原片与前后副本各自渲染为真实 Go 实例。自动 ID 独立生成；含显式 ID 的内容使用 ContentFor 按物理角色与序号派生，普通模型绑定仍可共享。正常用法与 API 见 `/components/carousel`，高级布局、自定义箭头/指示点及完整验收范围见 coverage。

`CustomPaging` 按从零开始的页码返回指示器。把收到的属性传给实际可点击元素。`AppendDots` 可自定义指示器列表外层，需向单个根元素转交属性，并把全部列表项放在同一父元素下。

### Tour 漫游式引导

```go
open := state.New("tour-open", false)
current := state.New("tour-current", 0)
tour.New(tour.Props{
    BindOpen: state.Bind(open),
    BindCurrent: state.Bind(current),
    Steps: []tour.Step{
        {Target: tour.Target{ID: "profile"}, Title: content.Text("个人资料"), Description: content.Text("在这里更新资料")},
        {Target: tour.Target{ID: "save"}, Title: content.Text("保存"), Description: content.Text("确认后保存修改")},
    },
})
// 业务按钮通过 state.Set(open, true) 打开.
```

当相邻步骤需要保留输入和焦点时，先用 `shared := tour.Shared(child)` 构造内容，再将同一份 `shared` 传给相邻步骤的同一位置，例如 Description。离开该位置后子树会卸载。

Open 和 Current 使用独立模型；真实目标、居中提示、SVG 高亮遮罩与按钮沿同一控制器更新。Tour 不自动聚焦或锁定焦点；步骤自己的导航/关闭回调会覆盖相应默认动作。普通 Style 作用于遮罩，Step.Style 作用于弹层。

Provider.Tour 支持 CloseIcon 和十二个语义部位。有限 Go 内容按步骤准备，稳定 ID/Key 支持 Region；正常演示与 API 见 `/components/tour`。多层 Escape、不透明内容跨步骤复用和完整动态渲染范围见兼容性清单。

### 日期值与模型

```go
selected, err := date.Date(2026, 11, 12)
if err != nil { return err }
model := state.New("selected-date", selected)

instant, err := date.FromTime(time.Now().Truncate(time.Millisecond), date.FromTimeOptions{
    Kind: date.KindZonedInstant,
    Zone: "Asia/Shanghai",
    Resolver: time.LoadLocation,
})
if err != nil { return err }
```

`date.Value` 是不可变的日期模型叶节点。零值为未指定，`date.Null()` 和 `date.Invalid()` 分别表达空值和无效日期；仅日期、当地日期时间、固定偏移日期时间与带时区时间点分别编码。指针的 nil 与带标签的 null 保持不同，模型路径不能进入 civil 或 epoch 字段逐项修改。

日期运算、格式与语言由同一固定 Dayjs 引擎承担，消费者仍只用 Go/templ。`FromTime` 明确选择值类型，非整毫秒精度会报错；Date/Local 的 `ToTime` 需要显式 Location，夏令时重复或不存在的当地时间默认拒绝。named-zone 运算需要明确 resolver，不会退成服务器本地时区。Calendar、DatePicker、TimePicker 的完整交付状态分别见兼容性清单。

DatePicker 单值和范围可用 `Format: datepicker.MaskFormat("YYYY-MM-DD")` 启用分段编辑和整日期粘贴。具体用法见 [DatePicker 文档](components/datepicker/README.md)。
