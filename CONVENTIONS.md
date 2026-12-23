# AntGo UI 开发规范

业务项目请先看[使用方式](README.md#使用方式)。使用 v1.0.x 或更早版本的项目，请尽快[迁移到最新正式版](README.md#从旧版迁移)，将组件导入路径改为业务模块下的 `internal/antgo`。

以下说明面向组件库维护者。命令均在 AntGo UI 仓库根目录执行。

[日常开发](#日常开发) · [源码入口](#源码入口) · [组件实现](#组件实现) · [共享机制](#共享机制) · [样式开发规范](#样式开发规范) · [生成文件](#生成文件) · [选择检查](#选择检查) · [交付检查](#交付检查)

## 日常开发

首次检出或更新源码后，在仓库根目录执行 `go tool antgo generate`，再测试或编译。文档站、示例和测试共用本地生成的代码和资源。首次生成会下载锁定的前端依赖，无需安装 Node。缓存与离线用法见[前端依赖](internal/webdeps/README.md)。

| 要做的事 | 从这里开始 |
| --- | --- |
| 看已有组件和示例 | 执行 `go run ./cmd/docs`，打开 <http://127.0.0.1:8080>。 |
| 修一个 Go 组件 | 先复用或补充能复现问题的测试。改 Button 可从 `go test ./components/button` 开始。改完按[生成文件](#生成文件)判断是否需要重新生成。 |
| 边改边看页面 | `go run ./tools/dev` 使用未压缩的 JS 和 CSS，浏览器可以通过 source map 调试 TS。保存后自动刷新。与 `cmd/docs` 二选一，默认使用 8080，内部服务使用 8091。 |
| 排查浏览器交互 | 先用 `npm --prefix tools/web run qa:quick -- Button --plan` 查看将运行的文件。已知问题所在时，直接做[单文件检查](#浏览器检查)。 |
| 只改 Markdown | 检查链接、命令、示例和 `git diff --check`。修改分发许可时还要更新资源。 |

维护环境参考 [`.tool-versions`](.tool-versions)。执行 Go 命令前用 `asdf current golang` 和 `go version` 核对工具链。模块最低 Go 版本及 templ 依赖以 [go.mod](go.mod) 为准。公开模块路径为 `github.com/haokejie/antgo-ui`，根包名为 `antgo`。源码、模板、生成器与示例统一使用该路径。

前端工具按需准备。生成和开发服务只依赖 Go。类型检查、Biome、浏览器测试和独立上游对照使用 Node。首次安装维护依赖或按锁文件重装时用 `npm ci --prefix tools/web`。浏览器测试缺少引擎时用 `npm --prefix tools/web exec -- playwright install chromium firefox`。已有依赖可直接复用，`npm ci` 会重建依赖目录。

## 源码入口

| 改动 | 先看 | 同时检查 |
| --- | --- | --- |
| 组件 API 和首屏 HTML | [Button 入口](components/button/element.go)、[渲染](components/button/button.go)、[模板](components/button/button.templ) | 同包的 `*_test.go` 和已有调用方 |
| 浏览器行为 | 组件的 [client.ts](components/button/client.ts) | [生命周期](internal/browser/runtime/lifecycle.ts)、[共享能力](internal/browser/shared/) |
| 组件和弹层样式 | [样式开发规范](#样式开发规范)、组件目录的 `style.css` 和 [结构样式模板](internal/schema/) | [Go 展开](internal/structuralstyles/styles.go)、[浏览器展开](internal/browser/shared/structural-rules.ts)、[静态打包](internal/assetbuild/build.go) |
| 页面、事件和局部更新 | [App](antgo.go)、[event](event/)、[Region](region.go) | [请求作用域](internal/render/)、[浏览器运行时](internal/browser/runtime/) |
| 通用配置、主题和语言 | [config](config/)、[theme](theme/)、[locale](locale/) | [配置编解码](internal/configuration/)、[主题规则](internal/schema/theme/)、[语言源](internal/schema/locales.json) |
| 数据结构和跨端字段 | [协议定义](internal/schema/protocol.json)、[应用数据编码](internal/codec/) | [Go 校验](internal/protocol/validate.go)、[浏览器校验](internal/browser/shared/schema.ts) |
| 图标 | 公开的 [icons](icons/icons.go) 和 [图标生成器](internal/codegen/catalog.go) 从[本地图标源](icons/svg/)读取 SVG。组件内部需要为 SVG 传递受管属性时使用 [internal/icons](internal/icons/)。 |
| 文档站与导航 | [首页](internal/docsite/home.templ)、[全站导航](internal/docsite/navigation.templ)、[文档布局与组件总览](internal/docsite/docs.templ) | [指南](internal/docsite/guides/)、[组件页](internal/docsite/components/)、[公共模板](internal/docsite/shared/)、[站点样式与交互](internal/docsite/static/) |
| 组件演示和测试场景 | [组件目录](internal/docsite/components/)、[文档生成器](internal/gendocs/showcase.go)、[场景路由](internal/docsite/routes.go) | [回归场景](internal/docsite/demos/)、[覆盖清单](tests/conformance/coverage.json)、[浏览器测试](tests/browser/) |

组件包在 `components/` 下。Select 对应 `selectbox`，Switch 对应 `switcher`。其余映射可在覆盖清单中按 `upstream` 查 `package`、`demos`、`goTests` 和 `browserTests`。

## 组件实现

从同类组件开始，只给实际需要的行为加代码。以修复 Button 的点击顺序为例，先看[父子按钮测试](tools/web/button-parent.test.mjs)，再检查 [Button 点击处理](components/button/client.ts)和[父组件登记](internal/browser/shared/button-parent.ts)。只有传输的数据变化才需要改协议。

### 公共接口和渲染

- 根包 `antgo` 负责应用、页面和资源。具体组件从自己的包导入。普通 Go 和 templ 使用同一套返回 `templ.Component` 的入口，常见签名是 `New(Props, ...templ.Component)`。无子内容的组件沿用自身签名。
- 声明可以复用。构造时按需要复制调用方可变的 map、slice 和嵌套配置，渲染时校验参数。App 共享不可变配置，ID、模型、主题和资源由当前请求持有。
- `Document` 使用 `Prepare` 缓冲首屏。显式子项在前，templ 插槽在后，消费后清除继承的 children。同一份内容只执行一次，收集资源时不预渲染第二遍。无效配置、重复 ID 和保留属性冲突应明确报错。
- 用 [`option.Value`](option/) 区分省略、null 和显式零值。对 [`content.Node`](content/content.go) 分清声明存在、可渲染和条件判断。数字 `0` 可以渲染，但逻辑值为假。例如 Input 的前后缀用 `Renderable()`，不能因为值为 0 丢掉插槽。
- 以 AntGo UI v1 为基线，不为 v0.x 单独保留过渡接口。固定上游仍支持的旧字段在一个入口明确优先级和冲突处理。使用方可观察的变化要更新对应 README 或演示。Go 用 `gofmt`，TypeScript 遵循[严格类型配置](tools/web/tsconfig.browser.json)和 [Biome](biome.json)。

### 首屏渲染模式

- 对外统一使用 [antgo.RenderMode](antgo.go) 和 `antgo.Auto`、`antgo.Browser`、`antgo.Server`。组件包通过 [rendering.Mode](rendering/mode.go) 引用同一类型。只有存在两种真实实现时才提供 RenderMode。静态结构由 Go 直接输出。
- 用 [render.ResolveMode](internal/render/mode.go) 合并组件配置、`config.CurrentConfig(ctx).RenderMode` 和组件策略。只有一种可行实现时，使用 `ServerOnly` 或 `BrowserOnly`。一般数据集合统一用 `render.CollectionMode` 判断数量和虚拟滚动条件。空值继承，显式 Auto 重置偏好。组件明确请求不支持的模式要报错，上层偏好不能导致丢失 Go 回调或子组件。将实际模式写到声明节点的 `data-antgo-render-mode`。
- Browser 只准备容器、必要结构和配置。复用浏览器既有的更新逻辑生成首屏，避免 Go 完整算一遍再丢掉结果。Server 复用既有 SSR 投影，保持初始值、语义和键的一致性。用真实内容验证挂载、局部刷新、焦点、卸载和回滚。临时首屏样式与运行时样式分开管理，遵循同一套 nonce 和归属检查。
- 模式只控制首屏。模型、事件、权限和按需取数仍按原协议处理。新增策略时，在 [渲染模式说明](internal/docsite/guides/rendering.templ) 和组件 API 中记录选择条件。测试需对照原始 HTML 和挂载后的实际交互，并覆盖不支持的组合。
- 多次复用同一声明时，只可复用与当前请求无关的不可变数据。以 [Table](components/table/records.go) 为例，固定行键的浏览器表格可通过 `protocol.PrepareField` 预先校验行数据。同一声明在不同 Provider 下渲染时，要重新判断行键和适用的渲染模式。模型、事件、主题及 Go 回调按请求处理。
- [ssreval](internal/ssreval/program.go) 的 `evaluation.Begin(ctx)` 为单个组件提供独立运行时。确认程序只做纯 JSON 投影且不保留实例状态后，可用 `evaluation.ForRender(ctx)` 在同一次页面或片段渲染内复用该程序的运行时。并发和重入调用独占各自的运行时，失败或取消后丢弃。跨请求只共享编译结果。循环中的纯数据转换尽量合并，保留 Go 回调顺序和原有类型语义。
- 浏览器端校验和挂载重复读取同一份稳定声明时，可用 [readDeclaration](internal/browser/runtime/lifecycle.ts) 复用结果。缓存只在这次挂载内有效。模型、当前时间、主题等动态值按实际使用时的上下文读取。局部事务能确定受影响的模型时，向 `checkpointNative` 传入模型名，依赖范围不明时保留完整回滚。

### 添加组件或能力

1. 先核对[固定上游](tests/conformance/upstream.json)中实际的参数、默认值、DOM 和交互。沿用同类组件的 Props、事件和内容类型。只供一个组件使用的逻辑就近维护，有共同语义时复用共享实现。
2. 依照[首屏渲染模式](#首屏渲染模式)输出 HTML 和配置。需要脚本或样式时，通过 `scope.Require` 声明资源。[构建器](internal/assetbuild/build.go)按组件目录发现 `client.ts` 和 `style.css`。另有静态样式、特殊前缀或独立入口时，再核对相应登记。
3. 有交互的组件在真实根节点登记，通过现有 `mount` 和 `lifecycle` 管理订阅和清理。包装已有组件时保留真实控件和事件来源，不重复实现值、焦点、键盘或浮层控制。
4. 在 [components](internal/docsite/components/) 中按 URL 末段创建目录，提供 `index.templ`、`reference.json` 和 Go 示例。清单中的 `Group` 和组内唯一的 `Order` 决定导航顺序。生成器自动登记路由、示例和导航，首页、侧栏与总览读取同一份清单。总览配图放在 [covers](internal/docsite/static/covers/)，按目录名命名并记录来源。

### 文档放在哪里

共用的开发规则写在这里，组件用法和迁移示例放在根 README 或已有的组件 README。单个组件的特殊行为用就近测试说明。注释解释难以从代码看出的原因。不要把每次修复经过、测试数量或某次发布的构建号追加到规范里。

## 共享机制

### 状态、表单和数据

**先确定谁保存值。** 一个字段只用一份业务状态。静态受控值由调用方更新，默认值用于初始化，`state.Bind` 连接模型，命名的 Form.Item 经 [internal/control](internal/control/) 接管字段。受控值和默认值能否并存按组件契约判断，避免用统一的互斥规则改变既有行为。输入草稿、展开状态和滚动位置按各自生命周期管理。

- [state.New](state/state.go) 保存初值快照。同一模型复用同一个 Ref，不同 Ref 不得同名。组件共享值或响应命令时，更新受影响的节点，保留未变化控件的焦点、选区和编辑状态。没有独立 DOM ID 的可聚焦子项可参考 Pagination，通过 `identifyFocusPart` 登记稳定键，由组件的 `registerFocusControl` 解析当前子项。仅当组件身份与子项键都匹配、目标仍可用时才恢复焦点。
- 浏览器组件用 `context.models.subscribe(update, [binding, condition])` 声明读取的绑定和条件，包括嵌套配置。只用一个字段时按路径绑定。空列表只接收显式刷新。用 `owner.cleanup` 注销订阅，局部主题变化用 `context.themes.observe(root, update, { signal: owner.signal, tokens: ["colorText"] })` 监听。只声明 JavaScript 实际读取的项，例如 `Tree.titleHeight`、`screen*`。只依赖命名空间或样式模式的订阅传空数组。由 CSS 变量驱动的颜色无需重新渲染组件。
- 连续的绝对位置输入用 [latestFrame](internal/browser/shared/frame.ts) 合并，同一帧先处理输入，再更新依赖它的视觉效果。相对滚动量先累加。阻止默认行为要同步执行，结束回调前调用 `flush()`，销毁时通过 AbortSignal 或 `cancel()` 清理。测试应同时覆盖同帧突发输入、最后一次移动和卸载。
- 验证高频交互时，同时检查目标控件和无关控件。输入、拖动和弹层开关应保留联动效果，避免无关示例重复写入 DOM 或请求服务端。
- [字段路径和编码](internal/codec/) 同时用于绑定、提交和局部更新。固定数组验证长度，普通切片保持连续，空位用 `state.Sparse` 表达。区分字段缺失、空槽、null 和零值。Form 提交只投影已选路径，不能直接发送整份模型。
- 既有字段值优先于默认展示。显示默认值不能改写源模型的缺失或 null。动态列表重排时保留业务身份，删除字段时遵守 `Preserve`，不要为填洞而改变兄弟项索引。见[表单投影](components/form/projection.go)和[重置测试](components/form/reset_test.go)。
- [日期](date/README.md)、[精确数值](README.md#大整数与高精度小数)和[颜色](components/colorpicker/README.md)保留各自的类型和原始值。原子值不允许按内部路径更新。大整数和十进制文本不经过 `float64`。
- 表单校验、重置、查询和 Form.List 共享 [Form 状态](components/form/store.ts)及[字段边界](internal/browser/shared/form-boundaries.ts)。重置按初值和字段范围执行，保留无关字段。字段注销、依赖变化和重新校验时取消过期请求。网络或协议失败要与业务校验失败分开处理。
- 表单控件保留原生标签、ID 和已有的 `aria-describedby`。Form.Item 追加说明。支持 `HasStatus` 的控件可用 `HasStatus: true` 和 `Status: ""` 显式清除继承的状态样式，反馈图标单独处理。见[反馈测试](components/form/feedback_test.go)。

### 事件、协议和局部更新

| 需要的行为 | 使用的机制 |
| --- | --- |
| 即时修改已知值、显示状态或焦点 | 已有模型、条件、组件 Ref 和本地动作。阻止默认行为或冒泡必须在浏览器同步决定。 |
| 在两端根据值计算结果 | [expr](expr/) 和[操作定义](internal/schema/expressions/operations.json)。保持表达式可验证、可序列化。 |
| 调用 Go 业务逻辑 | [类型化事件端点](event/event.go)，由宿主显式挂载 `App.EventHandler`。需要新的 HTML 时返回已声明的 Region 更新。 |
| 展示动态 Go 内容 | 有限分支可预先准备。需要按搜索词、分页等实时取数时，复用组件的查询或 Renderer。浏览器不执行 Go 闭包。 |

协议字段、枚举和可选性只在 [protocol.json](internal/schema/protocol.json) 定义。可选集合需要区分未传和显式空集合时用 `preserveEmpty: true`。修改传输结构时同步检查编码、双端校验、旧页面兼容性及失败用例。协议不兼容时升级版本。业务数据由 Go 类型描述，不要求接入方生成 TS。

[事件](internal/browser/runtime/events.ts)和[区域更新](internal/browser/runtime/regions.ts)遵循以下顺序。

1. **校验。** 在业务回调前核对请求版本、构建、目标、数据编码和上下文。客户端先校验完整响应。宿主负责身份认证、CSRF 防护和业务权限。
2. **准备。** 加载资源并校验新内容，旧区域保持可用。查询以当前请求为准，业务写入不自动重发。异步等待后重新确认目标、模型版本和 Region 修订号，旧响应不能覆盖后续编辑。
3. **提交或回滚。** 用稳定的 ID 或 Key 恢复相容的本地状态，新受控值优先。提交成功后再发布暂存的通知和聚焦请求。失败时恢复 DOM、模型、字段、样式、主题与焦点，丢弃临时回调。
4. **清理。** 组件卸载时解除监听、订阅、定时器、观察器和浮层。外部代码替换 DOM 时先 `destroy(tree)`，插入后 `await mount(tree)`。重复挂载不能重复绑定。旧实例清理不得影响后来的同名实例。

### 配置、样式和资源

- [通用配置](internal/configuration/props.go)由根页面和透明的 Provider 共用。按字段继承，组件默认对象按其契约替换。保留显式 `false`、空字符串和 0。主题 `inherit=false` 不清除语言、方向、尺寸或禁用设置。
- 组件描述、语义回调和算法按请求隔离。回调读取独立快照，不修改调用方或其他组件的对象。注册的 Go 能力按 App 隔离，名称带版本，语义改变时更新版本。失效的引用要报错，不能悄悄切换到另一种算法。
- 变体复用 [variantcontext](internal/variantcontext/context.go)。通常先看组件显式值，再看 Form、组件级配置和全局 Variant。兼容旧属性或限制可用变体时，在共享解析入口处理，并覆盖不支持的继承值。
- 预览内置主题时，优先把 `config.Props.TokenBindings` 和控件绑定到同一份标量状态。增量计算和 CSSOM 变更必须与完整主题结果一致。验证动态样式时读取生效的 CSS 规则和计算样式，`style.textContent` 只反映上一次写入的文本。
- 主题派生只维护一份[规则源](internal/schema/theme/source/)，[Go 编译器](internal/codegen/theme_program.go)将规则转换为服务端求值指令。颜色、数值及自定义算法由 Go 实现。浏览器直接导入 [生成的主题模块](internal/browser/generated/theme.mjs)。资源指纹包含两端生成的主题代码，跳过仅供生成器使用的规则源。新增 token 时核对类型、默认值、派生规则和 CSS 变量。内部渲染用 `configuration.CurrentStyle(ctx)` 读取样式哈希、ZeroRuntime 和当前作用域的只读 Token。不能修改其中的 map，也不能把它们传给业务回调。对外提供主题时用 `config.Current(ctx)` 返回独立副本。
- 语言数据按语言维护在 [locale/messages](locale/messages/)，生成器根据[命名规则](internal/schema/locales.json)校验并生成 Go 目录和浏览器类型，缺失翻译和非法类型分别处理。
- 只有单独使用时完全依赖 SSR 的布局才用 `scope.RequireLayout`。同一组件带事件、自动聚焦等交互时用 `scope.Require`。测试要覆盖纯布局、混合页面和动态挂载。
- 首屏配置通过 `resultFrom` 引用同页已出现的完整主题结果。每个 Provider 保留自己的作用域、绑定和样式。Region 返回独立结果，不能依赖初始页面里的引用。
- 资源由 manifest 和 `App.Assets()` 提供，保持按需加载、内容指纹和完整性校验。用户内容安全编码，内部属性冲突明确报错。局部片段不能带任意脚本、内联事件或未受管理的样式。宿主控制 CSP 响应头，受管样式、浮层和局部更新沿用页面 nonce。见 [严格 CSP 示例](examples/csp/main.go)。
- 开发诊断只在 `Development` 下启用。警告去重和回滚遵守当前应用及请求边界。诊断不替代无效数据的错误处理，不记录令牌、请求正文或敏感 URL。

### 样式开发规范

#### 命名空间与前缀

项目自定义类名用小写字母、数字和短横线，按「前缀、组件或功能、部位、状态」命名，省略不需要的段。按用途选前缀，自定义动画名和私有 CSS 变量沿用同一规则，变量名前加 `--`。

| 用途 | 命名和作用范围 | 示例 |
| --- | --- | --- |
| Ant Design 兼容样式 | 组件默认用 `ant-`，图标默认用 `anticon`，按当前配置解析。保留上游固定类名和第三方依赖要求的名称 | `.ant-btn`、`.anticon-loading`、`.ant-wave-target` |
| AntGo 自有扩展 | 用 `antgo-`。内部节点和状态优先复用 `data-antgo-*` 标记，选择器限定到所属组件或实例 | `.antgo-alert-error-stack`、`--antgo-spin-percent` |
| 文档站 | 首页、导航、文档布局和站点公共控件用 `docs-`，限制在站点对应区域内 | `.docs-sidebar`、`.docs-dialog` |
| 示例 | 演示内容用 `demo-`，独有样式放在对应示例资源中，共用样式按用途命名 | `.demo-modal-drag-handle`、`.demo-native-control` |

新增和改名按表执行。修改旧名称时同步检查 Go、templ、CSS、TS、JS 和测试中的引用。调用方传入的类名、用于验证外部命名的测试数据保留原值。

- 根配置或 Provider 的 `PrefixCls` 为 `ky` 时，Button 使用 `ky-btn`。支持独立前缀的组件传入 `PrefixCls: "pay"` 时，完整前缀就是 `pay`。Go 用 [config.Prefix](config/config.go)，浏览器从组件节点或作用域配置读取。图标单独读取 `IconPrefixCls`。跨组件选择器、弹层和过渡类要分别使用所属前缀，不能从父组件类名猜测或写死默认值。
- [CSS 变量命名空间](README.md#css-变量命名空间)由 `theme.CSSVar.Prefix` 和 `Key` 控制。前者决定公开变量名，后者标识变量作用域。不同变量前缀使用不同 Key。通用结构模板用 `--ant-*` 表示主题变量，基础样式可通过[公共别名](internal/themecss/css.go)读取当前主题。上游用根前缀生成的局部变量要保留其命名规则，声明和引用一起处理，避免全局替换 `ant-`。

#### 样式来源与覆盖

- 颜色、字号、间距、圆角、阴影、动效和层级优先取对应的主题或组件 Token。固定上游要求的常量、测量得到的几何值和示例特意展示的配色可以保留。站点独有的视觉值在站点作用域内定义，不覆盖组件的全局 Token。
- 全局重置和全库通用规则放在 [base.css](internal/browser/base.css)。组件专用的运行时补充规则放在本组件的 `style.css`。[结构样式模板](internal/codegen/styles/) 由 SSR、浏览器和静态资源共用。每行写一个选择器、声明或结束括号，保留哈希和前缀占位符。
- 共享结构样式用 `scope.RequireSharedStyle(id, build)` 注册，ID 包含影响 CSS 的前缀、哈希、变量作用域等全部参数，同一请求同一 ID 只展开一次。实例尺寸、定位和局部覆盖按节点注册并随实例清理。
- 批量定制用 Provider 的组件默认配置，单个实例通过组件支持的 `RootClass`、`ClassNames`、`Styles` 或 `ResolveSemantic` 指定部位。遵循各组件的部位和覆盖顺序，避免依赖内部 DOM 层级。用 [Go 语义样式](internal/semanticstyles/)和[客户端实现](internal/browser/shared/semantic-styles.ts)合并，只影响所属节点。[semantic.Style](semantic/semantic.go) 用短横线分隔的 CSS 属性名和带必要单位的字符串，保留简写与长写顺序、空值清除和数值精度。

#### 弹层复用

先核对[固定上游](tests/conformance/upstream.json)的结构、默认值和语义部位。同一用途、同一生效条件的规则只维护一份，差异留在组件内。弹层移到容器后按[逻辑父级](internal/browser/shared/logical-tree.ts)恢复主题和布局，沿用 `zIndexPopupBase`、组件 Token 和[嵌套层级计算](internal/browser/shared/z-index.ts)，避免依赖触发器的 DOM 祖先或固定层级。

| 场景 | 复用内容 | 需要保留的差异 |
| --- | --- | --- |
| Modal、Drawer | 遮罩颜色用 `colorBgMask`，浮层背景从 `colorBgElevated` 或对应组件 Token 取得。共享首屏遮罩规则和[尺寸处理](internal/semanticstyles/preview.go) | 居中或侧滑布局、动画、各自的容器部位和样式优先级。首屏临时样式与挂载后样式分开管理 |
| Tooltip、Popover、Popconfirm | 沿用 [Tooltip 运行时](components/tooltip/client.ts)、[圆角箭头模板](internal/schema/popupstyles/)和[浮层测量](internal/browser/floating/)。测量期间的定位重置按相同条件复用，选择器限定到参与测量的弹层 | 各自的内容、色彩、边距、层级和语义配置。隐藏溢出或暂停动画只用于确有需要的测量阶段 |
| 候选列表、菜单 | 复用 [Select 和 Menu 的现有分工](#组件改动时容易遗漏的行为)，通用定位走共享测量 | 列表宽度、滚动、菜单嵌套和交互分别按组件契约处理 |
| 文档站原生对话框 | 站点内同类对话框共用 `docs-` 基础类，统一边框、背景、圆角、阴影和遮罩 | 搜索、预览等场景各自控制宽度和内容布局。示例独有的弹层样式留在示例内 |

#### 样式检查

- 用 `npm --prefix tools/web run test:styles` 检查自定义前缀、弹层规则和全部上游结构样式。日常 `lint` 会运行其中的静态检查。
- 按[检查范围](#选择检查)选用例。改前缀或 CSS 模板时，先对照默认输出，再给根、组件、图标和 CSS 变量设置互不相同的前缀。核对选择器与实际节点、变量声明与引用，参考 [Dropdown 模板](internal/codegen/styles/dropdown/component.css)。
- 改共享弹层时，检查单独加载、同页混用和嵌套打开，核对主题切换、位置、层级和关闭清理。对能稳定复现的前缀遗漏、硬编码主题值或重复注册，在已有脚本或测试中补断言。

### 文档示例的样式与验证

- 示例按官方示例的图标名调用 `icons.XxxOutlined()` 等函数。参数为 `content.Node` 时用 `content.View` 包装，原生根渲染器用 `icons.Renderer`。Provider 中的 Go 内容需注册后用 `content.Use` 引用。保留纯文本和特殊字符输入用例，避免用文字或符号模拟操作图标。

- 每个组件的 `index.templ` 导出 `Article(page shared.Page)`，正文和用法片段归组件维护。共用[示例卡片](internal/docsite/shared/gallery.templ)和[介绍、API、语义结构、主题 Token 与常见问题](internal/docsite/shared/reference.templ)。按固定版本的上游中文文档维护示例顺序、交互与布局，注明本地模拟数据和规模差异。
- 在组件自己的目录中编写 Go 示例，参见 [Descriptions](internal/docsite/components/descriptions/) 和 [Masonry](internal/docsite/components/masonry/)。给导出函数添加 `// Demo: basic`，标识与同目录 `reference.json` 的 `Examples[].Key` 一致。普通示例返回 `templ.Component`，也可以接收内容注册表，或接收 mux 和 app 注册端点。生成器从真实函数提取源码和依赖。`demo.css` 与 `demo.js` 随示例展示，页面专用交互用 `page.css` 与 `page.js`。
- [API 生成器](internal/gendocs/reference.go)提取 Go 结构体、字段、类型和枚举。说明和默认值在组件清单中维护，重名字段写成 `结构体.字段`。通用说明放在 [common.json](internal/docsite/reference/common.json)。主题 Token 默认值由站点调用 `theme.Resolve` 读取。
- 公开示例使用 `?example=<slug>-demo-<key>` 独立展示。回归测试和故障注入留在 [demos](internal/docsite/demos/) 中，通过 `?fixtures=1&example=<完整场景 ID>` 或专用 audit 参数访问。
- 示例应能独立渲染。启用 `ZeroRuntime` 时，按各组件的 `Styles` 接口预载结构样式，检查操作按钮、嵌套控件和弹层。不要依赖同页其他示例加载的样式。
- 自定义组件前缀时，确认静态样式选择器与实际前缀匹配。若切换主题还会更换 CSS 变量前缀，在默认作用域按组件前缀预载静态样式，让样式通过公共别名读取当前主题，参见 [组合主题示例](internal/docsite/demos/workflows.go)。
- 局部主题的文字和背景取自同一作用域。普通容器需要读取局部变量时，用 `config.ScopeID` 和 `data-antgo-theme` 关联主题，参见 [主题面板](internal/docsite/demos/themes.go)。使用原生元素演示自定义控件时，保留其交互语义，用示例专用类和主题变量设置外观。仅添加组件类名不能保证加载对应样式。
- 修改示例布局时，检查窄屏和桌面双栏。放不下的示例可用 `Scenario.Wide` 跨栏，宽表格和双栏控件应能在示例内滚动或换行。不要用隐藏溢出掩盖被裁切的操作区。
- 针对改动检查整页和单独示例（`?example=<示例 ID>`），覆盖首屏和相关的主题切换、弹层打开或局部刷新。验证实际尺寸、前景与背景、滚动可达性和交互结果。涉及对齐时测量内外元素的位置，例如同时检查 Switch 滑块的上、下间距。
- 输入、拖拽、选择和预览优先用 `state.Bind`、`event.Do` 和 [本地计算](README.md#本地联动与延时操作)。简单的派生值使用 `state.Update`，延迟提示使用 `event.After`。在浏览器中连续操作，确认中间帧和最终值正确，检查没有多余的事件请求。需要服务端数据、业务校验、持久化或动态 Go 内容时，保留对应的查询、端点或 Renderer。
- `antgo.ShowWhen` 适合少量轻量分支，隐藏的内容仍会渲染和挂载。多个控件共享一个值时优先绑定同一个模型，避免预加载多套表单或大列表。
- 局部刷新只替换需要重新渲染的内容。组件依赖稳定的 ID 和 Key 恢复动画时，保持两者不变。验证过渡要检查真实交互中的中间帧或过渡事件，不能只核对最终数值。

### 组件改动时容易遗漏的行为

下表按问题列出可复用的实现和测试。组件的全部参数和默认值由对应 Go 声明、使用文档和测试维护。

| 场景 | 需要保留的行为 | 参考 |
| --- | --- | --- |
| 输入和组合输入 | Input、TextArea、Search、Password 复用真实输入控件。OTP 由组持有草稿，组合中间态不提交，结束后避免重复输入。 | [输入控制](internal/browser/shared/input-control.ts)、[OTP 用例](tests/browser/input-otp.spec.ts) |
| 分组和复合控件 | 保留键的原始类型。Checkbox.Group 和 Radio.Group 将组与成员样式分开。内嵌控件不能误改外层分组。 | [分组样式](internal/semanticstyles/group.go)、[Radio 状态](internal/browser/shared/radio-context.ts) |
| 键盘与读屏 | 保留原生控件的可访问名称和焦点顺序。外层快捷键不能吞掉内部可聚焦控件的按键。隐藏测量节点不能进入 Tab 顺序。 | [Steps 键盘测试](tests/browser/steps.spec.ts)、[焦点恢复](internal/browser/shared/focus.ts) |
| 菜单与容器样式 | Dropdown 的 `root` 作用于弹层根，`menu` 作用于内部 Menu 根。自定义前缀和嵌套菜单需要分别检查。 | [部位映射](components/dropdown/semantic.go)、[菜单测试](tests/browser/dropdown.spec.ts) |
| 候选列表 | AutoComplete、TreeSelect 和 Cascader 复用 Select 的交互和弹层。区分未设置的后缀和显式空内容，保留键盘、清除与读屏行为。 | [父子控件接口](internal/browser/shared/base-select-parent.ts)、[条件后缀](components/selectbox/suffix.go) |
| 浮层与反馈 | 按逻辑父级恢复主题、容器和布局。静态服务使用根配置，显式 Holder 使用声明处的配置。弹层关闭时释放焦点锁和滚动锁，确认请求失败时保留可操作的内容。 | [逻辑树](internal/browser/shared/logical-tree.ts)、[定位](internal/browser/floating/)、[Modal](components/modal/README.md) |
| 过渡与动画 | 覆盖中途反向、隐藏、销毁和减少动态效果。恢复同一实例时核对动画阶段和剩余时间，清理临时图标和波纹。 | [动画时钟](internal/browser/shared/animation-clock.ts)、[弹层过渡](internal/browser/shared/css-motion.ts) |
| 响应式布局 | 服务端不猜视口，浏览器读实际媒体查询。主题断点变化时重新订阅。Sider 的固定断点与 Grid 主题断点分开。 | [断点订阅](internal/browser/shared/mounted-screens.ts)、[Sider 对照](tools/web/layout.test.mjs) |
| 表格与大列表 | 复用虚拟范围和高度缓存。核对排序、筛选、分页、选择和展开后的行身份，区分原始数据与当前页数据。 | [虚拟列表](internal/browser/shared/virtual-list.ts)、[Table](components/table/README.md)、[Listy](components/listy/README.md) |
| 日期和时间 | 区分本地日期、时间点与时区，复用解析和面板引擎。覆盖范围端点、禁用项、键盘和有宽度的滚动条。 | [日期引擎](internal/dateengine/README.md)、[时间列](internal/pickertime/README.md) |
| 上传与预览 | 真实文件和请求能力留在所属实例。保留相对路径及修改时间。移除、解码失败和卸载时释放请求、对象 URL 和画布。 | [Upload](components/upload/README.md)、[缩略图测试](tools/web/upload-thumbnails.test.mjs) |

## 生成文件

首次检出或修改生成输入后，执行 `go tool antgo generate`。[CLI](cmd/antgo/main.go) 可在未生成的源码目录中编译。[生成器](internal/codegen/) 从本地 CSS、SVG、翻译 JSON、主题规则和组件模型生成代码与资源。生成由 Go 工具链完成，首次运行需要获取 Go 模块和锁定的前端包。类型和格式检查单独执行。

组件的共享行为直接维护在对应包的 `model.mjs` 和 TypeScript 源文件中，公开给类型检查的接口使用同名 `.d.mts`。esbuild Go API 编译客户端资源和 SSR 程序。部分组件复用同一份模型，服务端通过 Goja 执行。主题元数据和 ColorPicker 的状态布局也由本地模型计算。外部输入见[前端依赖](internal/webdeps/README.md)。

在组件库中，生成器同时更新文档站和示例。生产资源位于 `internal/assets/antgo_assets/`，由同级 `antgo_assets_gen.go` 嵌入。业务模块只在 `internal/antgo/` 下接收运行时代码和资源，安装和升级见 [README](README.md#安装)。

`go run ./tools/dev` 首次启动会生成开发文件和 `.tmp/antgo-assets/` 下的调试资源。重启时根据 `.tmp/antgo-dev.sha256` 核对 Go 版本、源码和开发生成物。全部一致时跳过生成，仍由 `go build` 检查文档服务。删除该校验文件即可在下次启动时强制重新生成。运行期间只改组件 `client.ts`、`*-client.ts`、`style.css` 或基础样式时，仅重新打包浏览器资源。只改文档站或覆盖清单时重新生成受影响的文档并编译文档站。运行库共享代码改动触发完整开发构建。单独打包已有浏览器源码用 `go run ./tools/generate -assets-only`，开发包追加 `-dev`。

| 修改了什么 | 需要做什么 |
| --- | --- |
| 库内 Go、templ、TS、CSS、schema、构建配置、依赖锁或许可 | 运行统一生成，检查实际变化的生成物。即使只改服务端代码，构建指纹也可能变化。 |
| 协议字段 | 开发中可先运行 `go run ./tools/generate -protocol-only` 生成两端类型。完成后运行统一生成。 |
| 结构样式 | 修改 [CSS 模板](internal/codegen/styles/) 后统一生成。对应组件的 `rules.json` 是产物。运行 `go test ./internal/codegen -run TestStructuralStyles` 与独立的上游样式摘要比对。 |
| 组件文档、示例、指南或模板 | 运行 `go run ./tools/generate -docs-only`。每页独立生成 `reference_gen.json` 和 `*_templ.go`，导航和函数登记写入 `internal/docsite/showcase_gen.go`。开发服务和完整生成也会执行此步骤。 |
| 测试覆盖清单 | 修改 [coverage.json](tests/conformance/coverage.json)，统一生成会复制到 [catalog.json](internal/docsite/content/catalog.json)。 |
| 只改 Go 测试、浏览器用例或说明文字 | 按下节验证。没有改变生成输入时，无需单独构建。 |

文档生成器通过 `.tmp/antgo-docs.json` 核对输入和输出摘要。模板变化只编译对应模板，示例、清单、样式或组件 Go API 变化时重新提取相关页面。输出缺失或内容变化会触发重建。

`go run ./tools/generate -check` 在工作区绕过文档缓存连续生成两次并比较文件内容和构建指纹。不要手改或提交生成结果。新增产物时同步更新 [IsGenerated](internal/codegen/application.go)、[忽略规则](.gitignore) 和相关测试。上游对照 fixture 独立维护，常规生成不得覆盖。

## 选择检查

从能复现改动的最小检查开始。出现失败、改动影响调用方，或无法确定影响范围时再扩大。同一份有效结果可复用。

| 改动 | 直接检查 | 何时扩大 |
| --- | --- | --- |
| 说明、链接或命令 | 核对目标、参数与差异，浏览器选集用 `--plan` 验证 | 文档站路由或示例变化时，检查对应路由或示例包 |
| Go 行为或 SSR | `go test ./components/button`，定位单例时可加 `-run` | 共享 API、编码或组合变化时，加测直接使用它的包 |
| 浏览器纯逻辑 | `node --test tools/web/button-parent.test.mjs` | 涉及真实 DOM、焦点、键盘、输入法、滚动或动画时用 Playwright |
| 主题、语言或 Select 计算 | 运行 `npm --prefix tools/web run test:theme`，语言包或 Select 对应的脚本名为 `test:locale` 或 `test:select` | 样式或交互变化时补相关组件和视口 |
| 资源、生成器或 QA 工具 | 按需运行 `go test ./cmd/antgo ./internal/webdeps ./internal/codegen ./internal/gendocs ./internal/assetbuild ./internal/assets ./tools/generate`、`npm --prefix tools/web run test:build` 或 `npm --prefix tools/web run test:qa` | 影响实际加载时，检查资源组、严格 CSP 和示例 |
| 跨组件或发布验收 | 按影响选择 `go test ./...`、`go vet ./...`、相关包 `go test -race` 和下方共享回归 | 无法界定影响或最终整库验收时，执行完整回归并核对视觉、触摸和分发 |

修改 TS 时，可用 `npm --prefix tools/web run typecheck` 或 `npm --prefix tools/web run lint` 单独定位问题。`npm --prefix tools/web run format` 会写入多处文件，局部修改优先只格式化目标文件。

### 性能回归

[固定场景](tools/perf/main.go)使用项目组件和生产资源。对比同一设备、相同版本的 Go 与 Chromium，先执行 `go tool antgo generate`，再分别运行以下命令。不要在构建或其他压测同时运行时比较耗时。

```sh
go test ./tools/perf -run '^$' -bench BenchmarkRender -benchmem -count=3
go test ./components/table -run '^$' -bench BenchmarkFreshTable -benchmem -count=3
npm --prefix tools/web run perf
npm --prefix tools/web run perf -- fields drag
npm --prefix tools/web run perf:components
```

`BenchmarkRender` 统计复用页面声明时执行一次 `Document.Render` 的耗时、累计分配字节和分配次数。使用共享求值器的场景还会报告该求值器创建的 VM 数、调用次数和输入字节数。`BenchmarkFreshTable` 每轮重新创建声明并渲染表格，覆盖查询得到一批新数据后的首次开销。两个基准使用不同的页面结构，分别做同场景前后对比。定位 CPU 或内存热点可配合 `-cpuprofile`、`-memprofile` 和 `go tool pprof`，把输出写到仓库外。

[浏览器基准](tools/web/perf.mjs)自行启动临时本地服务，每个场景使用新的浏览器上下文。输出每页一行 JSON，记录响应首字节、首次内容绘制、运行时就绪、长任务、资源体积、DOM 规模及垃圾回收后的堆占用。纯静态页以 DOMContentLoaded 计时。耗时和帧间隔用于同机对比，断言检查交互结果、额外请求、重复渲染和生命周期。连续执行 100 轮弹窗和 Region 操作时，在第 50 和第 100 轮等待波纹结束后再比较节点与监听器数量。

`pickers-1`、`pickers-10`、`pickers-100` 比较同一页面中不同实例数量下的首次和再次打开耗时。`transfer-10`、`transfer-100`、`transfer-1000` 比较同一组件的数据量变化。[组件目录基准](tools/web/perf-components.mjs)从总览读取路由，分别记录就绪、最长任务和离页清理时间。指定 `ANTGO_PERF_URL` 可复用已启动的文档服务。

### 浏览器检查

常用命令按目的选择，不需要依次执行。

| 目的 | 命令 |
| --- | --- |
| 只看选集 | `npm --prefix tools/web run qa:quick -- Button --plan` |
| 快速验证 Button | `npm --prefix tools/web run qa:quick -- Button` |
| 定位加载行为，运行指定文件及冒烟依赖 | `npm --prefix tools/web run qa:quick -- Button --file button-loading.spec.ts` |
| 组件及其登记的组合用例 | `npm --prefix tools/web run qa:component -- Button` |
| 共享能力，例如布局 | `npm --prefix tools/web run qa:shared -- layout` |
| 全部 Chromium 和已登记适用的 Firefox 用例 | `npm --prefix tools/web run qa:full` |

- `--plan` 列出文件，`--list` 收集用例，均不计通过。`qa:quick` 默认只跑 Chromium 冒烟。指定 `--file` 后运行选中的文件，可重复传参。快速检查和单文件检查用于开发定位，不能替代完整验收。直接执行 `npm test --prefix tools/web` 会跑 Chromium 全套。
- 共享组按[测试策略](tools/web/qa-policy.mjs)选取。`layout`、`forms`、`assets` 有明确范围，`runtime`、`styles`、`theme`、`configuration`、`locale` 会覆盖整库。遇到范围冲突时，查看[选集规则](tools/web/qa-plan.mjs)和未覆盖变更，按实际影响选择更宽的范围。
- 执行浏览器用例时，[QA 入口](tools/web/qa.mjs)会先运行 `generate -check`、类型检查和 Biome 检查。默认启动隔离的文档服务，8090 被占用时可在命令前加 `ANTGO_QA_PORT=8095`。测试使用配置提供的 `baseURL`。避免开发服务重建和 QA 同时改写生成物，验证期间工作区变化会使结果失效。
- 查看输出目录中的 `summary.json` 和失败 trace。完整回归失败时，可在相同范围的正式命令后加 `--failed-from /绝对路径/summary.json`，按需用 `--also 文件名.spec.ts` 补充。保留原失败和未执行项，开发检查不能作为补验来源。
- 只对受影响的主题、视口和交互补证据。`npm --prefix tools/web run qa:visual -- --current /绝对路径/summary.json` 用于安排截图复用和复核，可用 `--reuse` 指定历史报告。视觉结论需要看图，焦点、动画、触摸和 CSP 需要实际操作。
- 保留原有精度和断言，不能靠放宽超时或容差、跳过用例、盲改快照或无依据重试掩盖失败。比较文本节点时保留所有字符和空白。同一 BrowserContext 共用 Playwright Clock，计时测试优先用可控时钟。

## 上游和依赖

- [upstream.json](tests/conformance/upstream.json) 固定 React 版本和提交。核对行为时使用对应提交和 [npm 锁文件](tools/web/package-lock.json)。更新样式、语言或主题对照时记录真实采样来源，保留未重采数据的原版本。常规生成不改写独立期望值。
- 新能力先查现有实现。确有收益再评估新依赖的行为兼容性、体积、维护和许可。运行时直接使用的 npm 包放在 [dependencies](tools/web/package.json)，构建、测试和 React 对照工具放在 `devDependencies`。升级运行依赖时固定直接版本并更新 npm 锁文件，再执行 `go run ./tools/generate -sync-web-deps` 同步[构建锁文件](internal/webdeps/lock.json)。核对版本、校验值和许可，重新生成并运行 `go test ./internal/webdeps`。
- 客户端库由组件或共享适配器封装。类型检查与构建解析指向同一依赖，组件源码不硬编码 `node_modules` 路径。Ant Design、React 和 `@rc-component` 包仅供行为与样式对照，常规生成只读取内嵌的构建锁文件，不依赖维护工具的安装目录或 npm 锁文件。第三方源码、样式、算法和资源的来源、版本及完整许可记入 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，并随资源分发。
- [覆盖清单](tests/conformance/coverage.json)分别记录 `planned`、`partial` 和 `verified`。只有具备 API、状态、交互、视觉、主题和响应式证据后才标为 `verified`。确需刷新全部快速检查记录时，用 `npm --prefix tools/web run qa:quick -- --all --record-coverage`，成功后再统一生成站点清单。该命令不改变兼容性状态。

## 交付检查

1. 用 `git status -sb` 和 `git diff` 检查源码、文档、生成物及新增文件。用 `git diff --check` 核对格式。验证记录说明实际范围和缺口，日志、截图和临时报告放在仓库外。
2. 获授权提交时复核 `git diff --cached` 和 `git diff --cached --check`。使用 Conventional Commits。不要提交凭证、缓存、私有资料和无关改动。
3. 同步或发布前，确认目标分支、公开模块路径、导入示例、第三方许可和对应构建。确认用选定模块版本执行 `go tool antgo generate` 后，协议、manifest、JS 与 CSS 匹配。在公开工作区用 Go 打包候选提交，或下载对应的 Go 模块。将 `ANTGO_MODULE_DIR` 设为模块解压目录的绝对路径，执行 `go test -count=1 ./internal/codegen -run TestModuleDistribution` 核对主题源码、资源指纹和文件内容。普通 `git archive` 不执行 Go 模块的文件筛选。对外发布时从独立 Go 模块验证指定版本安装、SSR、资源读取和示例编译。
