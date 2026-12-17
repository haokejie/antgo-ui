# 项目开发规范

## 项目结构与模块组织

AntGo UI 使用单一 Go module、Go + templ 和 SSR。普通 Go 与 templ 接入共用返回 `templ.Component` 的组件函数。普通消费者只使用 Go 及随源码提供的生成产物，无需 Node，且不绑定 Web 框架。

- 根包 `antgo` 负责 `App`、页面、一次渲染资源收集与资源 HTTP 接入，不转导出具体组件。
- `components/<name>/` 放组件 Props、`.templ`、生成 Go、样式、专属 TypeScript 及就近测试；Go 关键字 Select/Switch 对应 `selectbox`/`switcher`。
- `element/` 提供可识别原生容器声明与 HTML renderer；原生 DOMEvents/CSP 样式由轻量 element runtime 复用现有生命周期，原生属性与浏览器 type 默认值保留。这是底层能力，不增加 Ant Design 基准组件数。
- `key/` 提供字符串与数值的稳定身份；`option/` 区分未指定、null 与显式零值。`internal/render/` 管理请求作用域、ID 与资源收集；不反向依赖公共组件。
- `expr/` 提供不可变同步计算描述，`value/` 提供无损的动态校验值；两者不要求业务书写客户端脚本。
- `state/` 管理不可变模型描述、绑定与本地条件；`event/` 管理类型化绑定、动作与显式 HTTP 端点。`internal/control/` 是 Form 与输入组件共享的字段所有权入口，不能另建一份输入状态。
- `config/` 提供透明 Provider、根/局部通用配置与本地主题动作；`internal/configuration/` 保存请求级配置及恢复机制，通过 `render.Application` 的中立回调接入 event，event 不反向依赖 config/theme。`locale/` 保存不可变语言包；`internal/themecss/` 与浏览器按同一元数据安全序列化 CSS 值。
- `internal/schema/protocol.json` 是协议类型、字段、枚举和可选性的权威定义。`tools/generate/` 生成 Go/TS 类型，两端按同一 schema 做运行时校验；应用数据 codec 由 Go 类型直接描述，无需用户生成 TS。
- Go 固定数组的 codec 使用 `length` 验证精确长度和索引边界，固定数组本身不接受 null，指针可接受 null；slice 保留变长和 nil 语义。值在 Go 解码前拒绝缺少或多出的元素，不依赖 JSON 解码器的补齐或截断。
- 可选集合需要区分未指定与显式空集合时，在 schema 声明 `preserveEmpty: true`；生成的 Go 字段用集合指针保留空值，双端仍按相同集合类型校验。
- `internal/schema/theme/source/` 保存固定上游的主题/色板规则与明确的颜色算子适配；`tools/web/theme.mjs` 生成受限 Go 指令、`theme/algorithms_gen.go`、浏览器代码与 token 类型元数据。高层派生规则不能另写两套；`internal/themeengine/` 只实现生成规则使用的算子。上游期望 fixture 独立保存，常规生成不能改写。
- `internal/browser/` 放共享 TS 与基础样式。虚拟列表的范围、尺寸缓存和滚动计算统一在 `shared/virtual-list.ts`，各组件负责自己的 DOM 测量、调度与渲染。`internal/assets/dist/` 包含生产 ESM、CSS、manifest 与许可，必须提交并随库分发，不能被通用 dist 忽略规则漏掉。
- `internal/docsite/` 是文档站；`demos/` 场景由站点和浏览器测试共用。组件页面入口统一在 `component_pages.go` 登记，路由、侧栏和首页组件清单共用该登记；新增演示必须同时提供可访问入口。组件不能反向依赖文档站。
- `examples/nethttp/`、`examples/templ/`、`examples/csp/` 只使用公共 API。`tests/conformance/` 记录唯一上游基准与覆盖清单，站点 `content/catalog.json` 为其生成副本，不手改。
- `tests/browser/` 放 Playwright；维护者 Node 依赖与配置统一在 `tools/web/`。`tools/generate/` 统一生成，`tools/dev/` 编排重建和 SSE 页面刷新。
- `.task/`、`.design/` 是本地需求、方案和进度，沿用 Git 忽略策略。

公开模块路径为 `github.com/haokejie/antgo-ui`，根包名为 `antgo`。源码、模板、生成器与文档示例统一使用该路径。

## 构建、测试与开发命令

执行 Go 前核对 `asdf current golang`、`go version`，采用 `.tool-versions` 中的 asdf 工具链，不能改用 Homebrew Go。当前 Go 1.27.3，module 最低 Go 1.26.0，templ v0.3.1070。Node 仅供维护者，精确依赖由 `tools/web/package-lock.json` 固定。

| 命令（根目录） | 用途 |
| --- | --- |
| `go run ./cmd/docs` | 直接运行已有生成产物，默认 127.0.0.1:8080 |
| `go run ./examples/nethttp` / `go run ./examples/templ` / `go run ./examples/csp` | 普通 Go、templ 和严格 CSP 示例，分别监听 8080、8081、8082 |
| `npm ci --prefix tools/web` | 安装维护者依赖 |
| `go run ./tools/generate` | 协议类型、templ 与站点清单生成、TS/Biome 检查、esbuild 资源生成 |
| `go run ./tools/generate -protocol-only` | 开发中先生成 schema 对应 Go/TS 类型，供新组件编译；功能组收口仍运行统一生成 |
| `go run ./tools/generate -check` | 运行统一生成，核对 Go 产物、`*_gen.mjs`、`*_gen.d.mts`、浏览器生成目录、站点清单和分发资源是否一致 |
| `go run ./tools/dev` | 单命令构建、文档启动、保存刷新；默认 8080，内部 8091 |
| `go test -race ./...` | Go 契约、渲染、请求隔离与资源验证 |
| `go vet ./...` | Go 静态检查 |
| `npm --prefix tools/web run typecheck` / `npm --prefix tools/web run lint` | 严格 TS / Biome 检查 |
| `npm --prefix tools/web run format` | 手写 TS/工具配置格式化 |
| `npm --prefix tools/web exec -- playwright install chromium` | 安装浏览器测试使用的 Chromium |
| `npm test --prefix tools/web` | 启动隔离的文档服务并执行浏览器用例 |
| `npm --prefix tools/web run qa:quick -- Button` | 日常Chromium快速检查；支持--file定向，非完整验收 |
| `npm --prefix tools/web run qa:component -- Button` | 当前组件及coverage声明的直接组合浏览器检查，先冒烟后回归 |
| `npm --prefix tools/web run qa:shared -- layout` | 具名共享能力的受影响浏览器检查，范围由工具策略明确声明 |
| `npm --prefix tools/web run qa:full` | 当前仓库全部浏览器用例及已声明适用的Firefox范围，不等于T6整体完成 |
| `npm --prefix tools/web run qa:visual -- --current /absolute/qa-summary.json --reuse /absolute/prior-qa.json` | 核对静态视觉证据复用条件，列出需补拍或待看图项；不启动浏览器或判定视觉通过 |
| `npm --prefix tools/web run test:qa` | 选集、适用性、报告、失败阻断、补验及视觉证据复用工具契约测试 |
| `npm --prefix tools/web run test:build` | 核对不同工作目录和依赖软链接下资源文件名及字节一致 |
| `npm --prefix tools/web run test:theme` | 用固定 antd 对照完整主题 fixture 与生成代码，不改写期望值 |
| `npm --prefix tools/web run test:locale` | 用固定上游对照 73 份完整语言包与独立上游摘要，不改写期望值 |
| `npm --prefix tools/web run test:select` | 以锁定 rc-select / virtual-list / overflow 原函数核对选项、缓存、虚拟范围与滚动计算，并只读核对 Select 结构样式来源 |

生成文件不要手改。修改库级 Go/templ、TS、CSS、schema、清单或许可后运行统一生成。构建指纹覆盖 SSR 与客户端权威输入；文档/测试源码不参与库资源版本。公开消费不得隐式运行 Node、下载资源或通过 CDN 补缺。

## 检查选择与结果复用

完整实现和最终验收标准不变。日常开发先验证本次实际影响，按可用功能收口；不把每次小改动都变成完整组件或整库验收。

| 场景 | 默认检查 | 扩大条件 |
| --- | --- | --- |
| 任务、规范、说明或纯格式整理 | diff、引用和相关格式检查 | 工具代码改变时补工具契约，不跑组件功能回归。 |
| 局部逻辑或修复 | 相关Go包/Node契约；交互变化加快速或指定spec | 新失败、实际跨组件影响或无法隔离时扩大。 |
| 功能组/组件收口 | 受影响组件及直接组合，按浏览器/主题/视觉风险补相应场景 | 独立QA按风险启用，可读冻结checkout及已有结果，不自动另建工作区。 |
| 跨组件共享变更或最终验收 | 必要的shared/full及完整Go、oracle、视觉/触摸与分发 | 难以界定影响时跑完整范围；最终T6仍完成全部要求。 |

统一生成已含协议/templ/catalog、TS、Biome和资源构建，同一有效输入不再拆开重复执行。Go先跑受影响包及必要依赖。有效结果不因换人、换worktree、提交或整理记录自动重跑；相关源码、fixture、环境改变或新失败才补相应验证。qa入口内的generate-check仍保护当前资源一致性。

新增测试按职责放置：纯算法、编码、搜索/分词优先Go/Node对照；浏览器验证真实输入、焦点、IME、portal、样式/动画与CSP。不在多个UI用例的每一步重复证明同一纯算法。已有完整回归和精度断言保留；不得靠删断言、放宽容差/超时、重试找绿、skip失败或盲改snapshot提速。

SSR 与 CSR 的相邻文本节点可按完整字符无损合并后比较，保留空字符串和所有空白，不跨元素合并。锁定 Playwright 的 Clock 属于 BrowserContext，同 context 多页只安装并推进一次；计时用例优先使用虚拟时钟，避免真实等待。

### 固定浏览器验收入口

QA 命令在启动 Playwright 前先编译一次文档服务，各浏览器用同一份二进制文件独立启动，结束后清理。直接执行 Playwright 时仍由 go run 启动。浏览器测试默认在本机 8090 端口启动独立的文档服务。端口被占用时可设置 `ANTGO_QA_PORT=8095` 选择空闲端口。新建浏览器上下文沿用 Playwright 提供的 `baseURL`，避免请求其他服务。

| 命令（根目录） | 用途及结果边界 |
| --- | --- |
| `npm --prefix tools/web run qa:quick -- --all --record-coverage` | 运行全部清单项的 Chromium 快速用例。成功后写入构建和代表用例，再用统一生成更新文档站。快速验证独立于完整验收，不更改兼容性状态。 |
| `npm --prefix tools/web run qa:quick -- Select` | 日常Chromium快速检查：foundation与组件@smoke，必须实际有组件用例。 |
| `npm --prefix tools/web run qa:quick -- Select --file select-search.spec.ts` | 指定组件spec完整定向及原冒烟依赖；--file可重复，大型文件可能更慢。 |
| `npm --prefix tools/web run qa:component -- Select` | 当前组件全部已声明用例及必要组合，默认包括已分类Firefox。 |
| `npm --prefix tools/web run qa:shared -- runtime` | 按共享策略选集，无法隔离的共享组覆盖全库。 |
| `npm --prefix tools/web run qa:full` | 全部浏览器用例和已分类Firefox，集中回归/最终收口使用。 |
| 上述入口加`--plan`或`--list` | 只查看选集或采集，不计执行通过。 |

快速和component的`--file`结果标为development。未覆盖的共享变化列入计划/摘要并提示需要更广回归，不偷偷扩大成full；正式component/shared/full保护不变。开发结果不是完整验收，不能作为正式`--failed-from`来源。越界、错误选集、零用例或仅基础冒烟冒充组件快速检查均应失败。

完整回归失败后优先`--failed-from /absolute/prior/summary.json`补失败/超时/未执行文件及实际改变的范围，不为单次全绿再fresh一遍。原失败保留，新增回归与辅助错误分开归因；同输入有效绿测复用，未执行身份不记通过。文件补验仍含兄弟与新增回归；临时开发定位用明确标记的定向入口。

入口共用[执行器](tools/web/qa.mjs)、[选集](tools/web/qa-plan.mjs)和[配置](tools/web/qa-config.mjs)。默认2workers、0retry、原超时和精度不变；Firefox只跑已声明适用范围，未分类仍记未验证；多引擎顺序执行以释放大型结果。

日志放仓外，保留一份机器summary、必要trace和原失败，区分生成/执行/runner耗时及passed/failed/skipped/interrupted/notExecuted。慢项先看用例数和durationMs，区分单例与整组，再定位等待、重复原生采样、DOM/CSS传输和报告成本；不以截断、减断言或重试换速度数字。默认快速检查保持少量关键用例，完整样式/动画精度要求仍在相应回归中。

### 视觉验收与证据复用

结构、样式、内容、主题或状态呈现改变时，只补受影响的代表场景、浏览器和视口；工具/任务文字及无界面影响的内部修改不重复截图。正常演示可读可操作，压力与故障注入场景独立存放。

同一有效画面只实际复核一次，结论跨角色复用；源码、场景、环境和图片字节相同可复用旧证据。静态图不证明动画、触摸、焦点、CSP或未覆盖状态，这些仍需相应真实验证；未满足项保持未完成。

`qa:visual -- --current /absolute/summary.json --reuse /absolute/prior-summary.json`只规划复用、查看已有图或补拍，不能自动判视觉通过。最终汇总全部必需要求，并由用户完成整体视觉验收；无需每轮重拍全站、重复看图或增加阶段审批。

### 交付检查

常规改动按已有授权检查实际diff、相关验证、生成物和暂存内容后一次本地提交；不固定创建全库SHA清单、verified-tree证明、独立交付agent或同步闲置worktree。任务、设计文档继续按本地忽略策略维护，不强制纳入Git。

跨组件大改、独立QA冻结候选或本地分发收口需要manifest时，仅做一次FS/index核对并记录verified tree，后续复用；提交后只核HEAD tree和工作区状态。实际内容变化才补核对应范围，避免pre/post多套收据。

只同步实际参加本轮且需继续使用的协作目录；先保护真正独有的改动，不为已进入main的副本反复创建stash。TASK只更新当前成果、未完项、必要证据入口与下一步；测试数、提交数、保存进度或快速通过均不升级组件完成状态。

## 第三方客户端依赖

客户端采用 TypeScript 工程化开发，允许按功能需要合理复用成熟的第三方 JavaScript/TypeScript 库，不要求所有客户端能力均从零手写，也不强制为每项能力引入依赖。“Go 版组件库”描述公共接入与 SSR 技术方向；第三方客户端能力经本库封装、构建并随 Go 包分发，普通使用者无需安装 npm 包、Node 或手动接入依赖脚本。

- **按需决策**：先确认实际需求和已有实现，综合行为兼容性、可靠性、复杂度、体积与维护成本判断。简单、清晰、稳定的逻辑可以直接实现；仅在有具体收益时引入库，不为了用库而用库，也不以依赖数量多少评价方案。已有实现不因本约定而被机械替换。
- **按能力选型**：日期处理、浮层定位、拖拽、虚拟列表、高精度数值等可复用合适的专用库。核对固定上游版本的相关实现，评估维护情况、类型支持与许可；不为减少依赖而无依据地重写成熟能力，也不照搬全部上游依赖。Day.js 只是日期库示例，不指定所有组件或场景必须采用它。
- **明确声明与锁定**：通过 npm 引入并参与组件运行时构建的库在 `tools/web/package.json` 中登记为直接 `dependencies`，构建、测试和上游对照工具放在 `devDependencies`；使用精确版本和锁文件，不依赖偶然带入的传递依赖。直接复用固定版本源码时记录来源与版本、维护唯一副本，不为同一份源码重复安装 npm 依赖。
- **统一封装**：多个组件共享的能力在 `internal/browser/` 对应功能目录维护适配入口；仅供单个组件使用的实现可就近放置。插件注册、初始化、locale/时区等配置及清理职责由库管理，保持请求、实例和配置 scope 隔离，不要求使用者操作第三方全局对象。
- **保持双端契约**：Go API 与传输协议使用本库定义的稳定类型和语义，不把第三方 JS 对象作为普通 Go 接入要求。Go 负责 SSR 所需行为，客户端适配器负责浏览器能力；通过共同数据契约和对照用例保持一致，不要求将第三方库整体翻译为 Go，也不让 SSR 隐式依赖 Node 执行。
- **纳入现有构建**：TypeScript 与 esbuild 的依赖解析配置必须一致，并覆盖组件源码、共享源码和依赖所在位置；组件源码不得硬编码 `node_modules` 路径。使用组件时由现有 manifest、资源校验与嵌入机制加载已构建依赖，复用共享 chunk，避免重复打包和初始化；不能把依赖留给用户通过 CDN 或单独脚本补齐。
- **验证与许可**：选型后验证 SSR 初值、客户端交互、配置隔离、局部更新和行为边界，核对实际包体与依赖图；未使用该能力的页面不应因此加载相关库。依赖来源、版本及完整许可按“上游、测试与许可”章节维护，并随生成资源分发。
- **执行边界**：已获授权的实施任务内，常规选型与必要接入由执行者自行确定并记录依据，无需逐个要求用户选库；实际安装和其他操作沿用当前任务的明确授权。仅在与已确认需求冲突、需改变接入边界或超出授权时说明具体影响并确认。

## 编码与运行时约定

原生事件的 CSSPseudoElement（例如菜单链接 `::before` 的点击）按有限元数据传输：kind/type、来源 element 与直接 parent；父项可继续是伪元素，沿相同深度限制递归，不序列化活 DOM，也不丢弃 pseudoTarget。字段依据 [CSSWG CSSPseudoElement 草案](https://drafts.csswg.org/css-pseudo/#CSSPseudoElement-interface) 并以实际浏览器事件验证。

Go 使用 `gofmt`、小写包名、导出标识符 `MixedCaps`。TS 开启 `strict`、`noUncheckedIndexedAccess`，构建不能代替类型检查。组件专属行为与组件就近放置，共享机制集中于 `internal/browser/`，不能复制成多套实现。

组件使用 `New(Props, ...templ.Component)`，在渲染时校验。显式 children 在前，templ children 在后，消费后清除 context，不能重复执行内容以收集资源。`Document` 委托 `Prepare`，先一次渲染至请求缓冲，再输出完整资源与 HTML；错误不能被伪装成功。资源由 manifest 白名单提供，内容指纹资源支持 ETag、GET/HEAD 和 immutable 缓存。

用户传入的文本和配置必须安全编码；不能把用户内容拼接成脚本或内联事件处理器。内部保留属性冲突、非法配置和缺少上下文明确报错。App 只保存不可变配置，每个请求独立拥有 ID、数据与资源。

静态服务通过请求级 Scope 根内容队列登记一次，由 App 在业务内容之后使用根配置渲染；不能捕获触发按钮的局部 Provider。显式动态 Go 来源使用 PreparedContent 返回真实内容 owner、HTML、models 与 themes，资源沿同次响应收集；owner 只表达内容生命周期，不伪造 Region 或 revision。发布前与 Region 共用资源、模型、主题和组件校验，保留旧内容至提交成功；关闭或移除后释放其主题。Holder 的源布局上下文单独随 ThemeContext.originLayout 恢复，仍只为真正 Region 传递 revision。Message 的静态方法使用根 Holder，显式 Ref Holder 使用声明位置的 Provider；需要随局部区域或字段销毁的消息应把 Holder 放在该生命周期内。两类反馈各持有一个实例队列，队列、位置和计时的计算复用同一固定 rc-notification 源；共享事件层不再单独创建文本提示。Modal 的五类方法由显式 Holder 或根静态服务管理实例，实际弹窗、Button、portal、焦点与动画继续使用普通 Modal 的同一实现。HTTP 确认动作等待真实请求完成，成功后关闭，失败清除 loading 并保留弹窗；本地动作同步执行。

仅传递事件主题上下文的节点使用 data-antgo-theme-context-only；发布主题时保留其 scope，不给它添加样式 hook 的 CSS 变量类。Notification 的真实变量载体是 placement list，单条 notice 只继承变量；样式消费者诊断仍归 Holder，不为 portal 再建组件实例。

模型初值在 `state.New` 时编码为快照，同一 Ref 的多次绑定共享一项模型描述，不同 Ref 不得复用名称。静态受控值、默认值与 Bind 通常互斥，显式 false/空字符串保持原意。Switch 按固定上游的别名契约先解析 Checked/Value、DefaultChecked/DefaultValue；受控值与默认值同时存在时受控值优先，Bind 与 Form 字段所有权仍互斥。组件本地更新不重新生成整棵 DOM。`event.NewEndpoint` 只描述路由，必须显式注册到 `App.EventHandler`；端点校验版本、构建、数据 codec 和大小，宿主另行处理认证、CSRF 与业务规则。

日期模型使用 `date.Value` 与原子 `Codec.kind="date"`，七种显式 tag 保留未指定、空值、无效日期及 civil/instant 边界；不自动接受 time.Time 或把日期当普通对象递归。NamePath、Partial、merge 和 Form 投影不能拆入日期字段。模型逻辑转换保留日期 envelope 的独立副本；指针 nil、tagged null/undefined、字段省略和数组空槽分别保持。内置 Form 日期规则只对 date codec 使用共用语义检查；civil 没有 epoch，不把数值 Min/Max/Len 暗当 UTC 界限。日期算术/解析/格式沿固定 picker/Dayjs 共用引擎，thin validator 不把整个引擎带入基础 runtime。

协议 v152 对应 Ant Design 6.7.4，清除按钮共享 Disabled、TabIndex、Label 字段，新增组件变体、后缀、分组语义、分页和展开事件等配置。旧版确认按钮覆盖标记已移除。服务端与客户端使用同一构建的协议和资源。

协议 v151 增加 `value.BigInt` 和 `value.Decimal`。两个原子 codec 以 `bigint`、`decimal` 标明类型，传输结构由 `ExactNumber` 定义，十进制语法由 Go 和 TS 共用 [patterns.json](internal/schema/exact/patterns.json)。不根据文本推断类型，不经过 float64 或 JS Number。模型、事件、局部更新和 Form 投影保留原始文本，拒绝类型混用、额外字段与进入原子内部的路径。Go 解码在原始 JSON 上检查重复字段。未提交数组槽的非指针零值为带类型的 0，Field 保留缺失信息。InputNumber 仅在 StringMode 下接入这两种类型，Bind 和 OnChange 使用可空指针，数值编辑沿用 mini-decimal 的规范化和显式精度规则。

颜色模型使用 `colorpicker.Color` 不可变值，复用原子 `Codec.kind="value"`；undefined、null、cleared 与渐变保持区别。颜色快照保留固定 Color/FastColor/AggregationColor 的通道精度、已存在缓存和渐变顺序，模型、Form 与事件不能经 CSS 字符串重新解析。解析、颜色转换与组件状态沿同源引擎；Go/templ 与浏览器共用快照契约，不要求业务传递第三方 JS 对象。

浏览器先校验整份响应及全部操作再执行；查询按通道取消旧等待，校验由每次尝试的 AbortSignal 管理取消，业务变更不自动取消重发；模型记录本地变更发生时的版本和每个目标已接受的 HTTP 请求顺序，防止旧响应覆盖后续本地输入或本地动作，同时允许重叠请求中较新的服务器赋值生效。顺序按请求发起时登记，独立模型互不阻塞；等值响应也确认顺序，事务失败恢复全部标记。普通本地异步动作仍使用严格版本检查。只有实际操作、片段或资源进入事务准备；成功空回包沿请求当前性与 Origin Region 代际确认后发布完成事件，保留现有模型和展示。组件销毁清理订阅、监听、请求、计时器及所属 portal。通用 Ref.Focus/Blur 在提交时读取当前节点登记的组件行为，未登记时使用原生 HTMLElement 方法；登记随实例清理，旧清理不能删除后续同节点登记，组件异常正常进入事务失败。外部局部更新可从页面 ESM 入口使用 `destroy(tree)` 和 `mount(tree)`，重复挂载不重复绑定。Region 使用稳定 ID/Key、目标声明和 revision 执行替换。每次规划尝试为待移除树捕获一份组件快照，投影与提交恢复共用其中的身份、时钟和原生模型引用；等待 Go 主题等异步结果后的新尝试重新读取当前状态。父级更新和外部 destroy/mount 会使旧响应失效。资源准备期间保留旧区域，提交期暂停模型通知；挂载失败恢复旧 DOM、模型、字段、焦点和消息计时器。Reset 只丢弃本地非受控状态，模型更新须明确声明；新受控配置优先于旧快照。未指定稳定身份的组件不保留本地状态。

## 上游、测试与许可

唯一基准是 `tests/conformance/upstream.json` 的正式版本与 commit；参考目录 HEAD 不是基准。升级时按当前版本重新提取 API、样式、主题和语言包。保留历史对照数据的原始采样版本和输入，行为变化处以新版本实测值或运行时 React 对照更新，避免将旧采样标成新版本。读取参考源码时使用固定 tag/commit，独立的上游源码目录始终只读。

Go 测试采用标准库 `testing`，优先验证行为和契约。浏览器用例基于文档站真实场景，记录桌面、移动、控制台和交互证据。`coverage.json` 以 planned/partial/verified 区分状态，完整兼容需要 API、视觉、状态、交互、主题与响应式证据；不能以单次构建或组件存在判定完成。未测性能和一致性只能描述为目标。

实际复用代码、样式、算法及资源须在 `THIRD_PARTY_NOTICES.md` 登记精确来源并保留完整原许可；生成资源同步包含许可，不只留网页链接。

## Git 提交

使用 Conventional Commits。提交、推送和公开发布仍遵循当前任务明确授权；阶段提交不等于允许推送。提交前检查实际 staged diff、生成一致性、许可和相关验证。PR 写明行为、验证和必要截图，不提交本地规划、凭证、原始客户附件、缓存、测试报告或 QA 临时截图。

CSS 使用内容指纹与 SRI；首屏校验字节及规则就绪，新增资源按 manifest 验证，失败不能误报 ready。动态 CSS 使用页面 nonce。`semantic.Style` 使用 kebab-case CSS 属性和带单位的字符串值，空值清除继承声明；组件语义样式通过请求级收集及受生命周期管理的 nonce 样式表输出。交互组件的 Go 语义 resolver 必须纯净，SSR 枚举其有限状态，浏览器只选择已验证结果。Provider 函数使用 App.Options.Semantics 的不可变 semantic.Registry 与版本化 Ref；能力摘要标识注册的名称/组件组合，不是闭包源码哈希。引用随既有 scope 配置传输，Go 恢复及 TS 提交前检查组件/注册能力，针对新控件重新求值；不在渲染时写全局闭包表。Switch 的 Provider/局部 callback 分别接收独立 Props/map 快照，样式按 Provider 语义→Provider 普通 Style→局部语义→局部普通 Style 覆盖。Go 未指定的 size/disabled 使用既定 middle/false 归一化，未指定 JS 属性的 undefined 不是这一 Go API 的值。

通用 DOM 事件使用 event.DOMEvents 的原生事件名、类型化 DOMEvent 快照与显式 capture/passive/preventDefault/stopPropagation；同步选项由浏览器在发送前执行，Go 回调不能伪装成实时 DOM 方法。可用原生标量经 value.Value 保留，touch/clipboard/transfer/animation 传可序列化元信息，File/Blob 字节不进入该快照；非 Element/Document 的原生 Node 只传 kind/nodeType/nodeName 元信息，包含 Firefox MouseEvent.rangeParent 的 Text 节点，不序列化整棵 DOM 或丢弃该属性。禁用鼠标激活过滤沿固定上游，指针/触摸等事件不能统一屏蔽。新增组件 AutoFocus 由运行时汇集本次实际挂载请求，在所有可回滚提交成功后发布；显式聚焦/移焦命令优先，重复 mount 不重聚焦。挂载/销毁/Region/本地动作事务内产生的回调暂存，成功后再按顺序发送，失败恢复期间的回调一并丢弃；失败恢复忽略恢复树 AutoFocus 请求并还原原焦点，不向 Go 漏发暂态焦点/校验请求。片段只接收 HTML/数据及资源描述，禁止脚本体、内联事件和脱离资源管理的样式。主题、Form、portal 与虚拟列表的完整组合验收继续按覆盖记录推进。

主题算法按声明顺序处理同一 seed 和前一份 map，最后执行 alias/覆盖；省略算法用 default，显式空数组报错。Token 为已知名称的标量 map，保留显式零值/false，拒绝 null、错误类型、非有限/不安全数值及无法计算的结果。Go 算子遵循 JS 的浮点运算、Math.round、精确 toFixed、缺失值及对象覆盖语义；颜色原语对未识别格式报错，不能沿用 FastColor 的静默黑色。内置/任意 seed 计算不依赖 React；维护者的 antd/React 依赖只用于上游对照，不能进入分发资源。

Provider 不输出包装节点；组件与 Region 使用明确 theme scope 标记。根与局部使用同一解析入口，按字段继承，inherit=false 重置到上游默认。组件默认值、覆盖及算法顺序来自 schema 源码；CSS 变量名称、单位与组件资源映射统一生成。首屏按已收集资源输出样式，动态样式复用页面 nonce。CSS 值校验配对语法并编码 `<`，不能拼接任意声明/规则。

Region 是内容替换和上下文边界，包装节点继承所在位置的字体与颜色，不因 theme 标记重置祖先语义样式。内部组件按各自原生规则使用当前主题变量。

同一原生节点参与多个组件的语义部位时，沿共享样式计划使用各自的标记命名空间，例如 Typography 的 action 与 Tooltip 的 trigger；后加入的组件不能覆盖原组件的 owner、state 和 part。

协议携带通用配置、主题描述、父级关系、算法注册表指纹及 Region 展示上下文；缺失、循环、能力不一致或非法上下文在业务回调前失败。客户端异步准备后按当前父主题重算新增 scope，局部事务同时快照与回滚样式、scope 代际、模型、DOM 和消息。theme.set/theme.token/theme.apply 与模型命令统一预校验；旧服务端主题命令不覆盖后续本地选择。移除 Region 同时移除其拥有的 scope 样式，复用 ID 保持代际递增。

通用配置的数据类型与编码以 `internal/configuration.Props` / `EncodeProps` 为唯一实现；公共 `config` 保留类型别名与常量，根 `PageProps.Config` 与局部 Provider 均调用该入口。别名保留源码接入形式，反射显示内部定义包名，不承诺原 `reflect.Type.PkgPath`。通用配置按字段继承，组件显式参数优先；Disabled 使用 option.Value[bool] 区分继承与显式 false。主题 inherit=false 不重置语言、方向、尺寸、禁用或前缀。Provider 保持透明，组件及 portal 按各自上游规则输出或继承 dir/lang。class 随有效前缀输出，CSS、主题选择器和组件内部查询使用保留标记；查询限制在本组件直接拥有的元素，避免嵌套插槽夺取输入/清除行为。组件描述可复用，渲染不得修改捕获的 Props。

通用 Variant 与 Input 默认对象由同一配置入口编码；Input 默认对象整体替换，空对象不抹去全局 Variant。Form 新建时声明自己的原始 Variant，空值代表 undefined 并保留 owner；命名字段、无字段内容、Item/Items/List 和 validation status 不另建 variant 来源。Region 同时捕获目标与 UniqueProvider 来源的原始 Form 声明，恢复 nil 必须显式清除旧来源。`config.SetVariant(scope, value)` 更新现有 scope 的局部声明，空值恢复父继承；`form.Ref.SetVariant(value)` 更新既有 Form 的原始声明，空值回到组件/global 默认，不恢复外层 Form。动作沿现有预校验、模型批处理和回滚，不建立第二份配置或 Form store；同步更新实际 Region 展示快照，Unique 标题按存活 Provider marker 的逻辑祖先读取来源。Input 保留原 DOM、草稿、焦点和选区；Card 对受 Form/global 影响的语义 resolver 预备四种有限状态，静态显式来源仍只预备一态，业务 children 始终执行一次。结构类与语义同名时保留结构权属。捕获的 Provider 视觉来源与渲染身份分开：Tooltip/Unique 标题采用当前调用位置的 Region identity、共享计数器及响应 Fragment owner，不能回落到 Provider 的 page 自动 ID；原始 theme/Form 仍来自 Provider。已触发的 Unique 延迟请求在展示事务快照前消费，准入失败报告一次，不能回滚成到期零延时自动重放。

Input 的四种 variant 使用对应边框、背景、hover、focus-visible、禁用和 error/warning 外观；显式 Status 先于 Form 视觉状态，但不移除 Form feedback。Prefix、suffix、clear 由当前 Input 所有，清除按钮使用现有 CloseCircle 图标并参加原生键盘顺序，清除行为沿原字段/模型入口。Input 按上游规则从 DOM 继承语言，不将 ConfigProvider locale 额外输出为根 lang；清除文案继续使用配置语言。RTL 用根样式与原生类实现，避免额外 dir 的 bidi isolate。无装饰时 input 自身是组件根；prefix/suffix/allowClear/基础 ShowCount 或反馈需要装饰时才输出 affix wrapper。Prefix/Suffix 在入口把 content.Node 与原 templ.Component 统一为 Node，按 JavaScript truthiness 判断结构，不以最终 HTML 或 Renderable 代替；空片段和 true 保留空槽，数字 0 在实际条件位置保留原生文本行为。Input 的 Class/RootClass/Style 在最外根，六个语义部位为 root/input/prefix/suffix/clear/count；bare 同节点先合 input 再合 root，保留声明插入位置。Provider semantic→Provider 普通 Style→局部 semantic→局部普通 Style 合并；纯 Go resolver 只补有效 size/disabled，其余 Props 保留原始声明与独立快照。DisabledWhen 只选择有限预备状态，值、Form 视觉状态和外观动作不能冒称重新执行任意 Go 函数。


Input.Events 只绑定实际 input，复用 event.DOMEvents 与现有 DOMEvent 传输；OnPressEnter 使用同一快照。Enter 且未锁定、native isComposing=false 时先发 PressEnter，再发 KeyDown；按下锁不以 repeat 替代，由 Enter keyup、blur、disabled 实际变化释放。同身份 HTTP 事务快照延续锁，锁的同一编解码同时接入既有 native checkpoint；失败过程中的临时 blur/disabled 清锁在最终回放恢复，销毁重建/reset 仍重新初始化。PressEnterOptions 只对真正发出的 Enter 同步 preventDefault/stopPropagation；onInput 先于派生 OnChange。Input.Ref 的 Focus/Blur/Select/SetSelectionRange 都经过唯一 input.control 闭集与同一拓扑检查，generic component.focus/blur 的 null 参数合同不变。Focus 先调用原生 focus，再按实际值 UTF-16 长度设置 cursor；selection 调原生方法，不吞不支持类型的异常。事务捕获目标与原焦点的选区/滚动，成功后发布回调，失败回滚并丢弃暂态回调；这些 Go 动作描述不承诺同步 DOM 对象接口。

Input Count 复用唯一 expr AST 与算子目录。SSR 的纯 Go VM 仅执行由同一受信任 TS evaluator 生成的程序，业务不能传脚本；编译程序不可变共享，VM 每次独立并受 context/时间、表达式和输出预算限制，不要求消费者 Node。同一次 Count 策略/formatter 求值共用工作预算，bulk clone/字符串 join 及隐式数组转换在分配前计量，累计集合/字符串结果与最终文本/属性/HTML 均有明确上限；超限报错而非截断或降级。Unicode 17 grapheme 分词由同一锁定 portable 实现与数据供双端使用，作为显式 input-count capability，普通 Form normalize/transform 不可使用该域算子；库仅由 Input Count 模块导入。Count.Max 的 nullish 显示优先于原生 MaxLength；0 关闭告警/分母，负上限仍可告警但不显示分母。Count.Show 覆盖旧 ShowCount，formatter 的 falsey 输出不删除计数槽；CountElement 的安全行内结构以同一计划 SSR 转义/客户端原位更新。裁剪只在输入或 compositionEnd、非合成中且 Count.Max truthy/策略结果超限时执行一次；初值、外部模型/配置、恢复与清除不裁剪，不二次强行截断 formatter 的返回。裁剪后按原生采集位置恢复选区且不假装支持非法 input type。原生输入的派生计数失败沿现有模型 savepoint、publication、焦点/native checkpoint 恢复并明确报告，不能留下模型/同模型计数半更新。同步表达式不是浏览器执行 Go/templ 函数，任意持续回调和复杂组件内容仍按 coverage 推进。

普通 Input 的 compositionEnd 在不裁剪时保留浏览器已写入的 DOM 值，交给随后 input 提交和派生 Change，避免重复回调；不能用旧逻辑值在两事件之间重绘，覆盖尚待提交的原生编辑。

InputConfig 在现有配置入口中整体替换，包含 semantic.Config、Variant、AutoComplete 和 AllowClear。AllowClear 接受 bool 或 InputClearOptions/ClearOptions；nil 继承、false 关闭、空对象启用。图标、Disabled、TabIndex 和 Label 按字段继承 Provider。Disabled 为 true 时不渲染按钮。未提供 Label 时使用 locale.global.clear。清除按钮以 visibility 隐藏且保留原生 tabIndex，真实 Tab 跳过隐藏态；点击先聚焦输入再发值变更，最后发 OnClear。ShowCount 的基础计数为 UTF-16 长度；正 maxLength 显示分母，0/负数不显示分母，原生 maxlength 仍作用实际 input。Count 的可组合策略/formatter/exceed 沿上述合同；任意持续 Go 回调/动态组件内容、附加单元与各子型继续按 coverage 推进。

Runtime 的组件身份默认仍为根 ID；Input 通过纯模块 identity 返回实际、唯一的 input ID，使同事务 bare/affix 根变化沿既有 snapshot/restore 恢复，不建立第二值仓库或假控制节点。Input 挂载从声明初值开始，不回放 retired 的本地草稿；真正销毁后重建与 reset 恢复初值，保留状态由仍存活的组件所有者显式捕获/恢复。稳定控件的焦点快照包含实际值：值未变才恢复旧选区，值已被新受控配置替换时使用新值 UTF-16 末尾；不支持选区的原生类型不调用 setSelectionRange。身份模块必须已加载；Region 验证声明资源并在首次身份/投影预览前加载模块，同一资源 lease 覆盖预览、提交与所有退出。形状/ID 错误或重复身份明确失败。新受控配置与模型优先，reset 不复用旧快照。未聚焦的 SSR 输入保持解析后选区，不能为了对齐 React createRoot 初态而盲写 caret；Region 的焦点恢复沿既有稳定控件身份。


语言数据由 tools/web/locales.mjs 从固定 Ant Design 和已登记版本的 rc-component 语言源提取，规则及来源版本在 internal/schema/locales.json；Go 全量目录与客户端英文基础数据/类型元数据统一生成。语言对象及覆盖结果为不可变快照，不向外暴露内部 map；原始第三方全局对象不进入公共契约。实际作用域的包随页面/Region 下发，不能为未使用的语言加载全部翻译。自定义包名称和字段在双端校验；缺失文本按明确的英文路径回退，错误类型不能按缺失处理。上游 hash oracle 常规检查只读，刷新须显式 --update；实际复用数据附完整许可。

自定义 Go 算法使用按 App 隔离的不可变 theme.Registry，通过 go:slug@version 注册纯函数；规则变化须更新版本，指纹仅代表版本化能力清单。回调接收独立输入并返回完整 map token，沿用同源 alias/组件规则；不能在浏览器伪装执行 Go 或静默改用内置算法。SSR、Region 恢复和显式 App.ThemeHandler 共用注册表。主题端点须配置 ThemeEndpoint 并由宿主路由显式挂载，沿用 transport 选项及宿主认证/CSRF策略。预计算动作使用独立配置快照；新计算在客户端纯预校验阶段请求，等待后重读 live 模型/父主题与区域代际，同组样式/模型原子提交；销毁取消等待，新选择使旧计算失效。页面级结果缓存有界，事务内保留本次答案，不能跨请求共享用户配置。

Form 复用 state 的单一对象模型，命名 Item 通过有类型的路径绑定字段，不建立另一份值仓库。state.NewPartial 只放宽对象属性的必填约束，保留值类型；缺失属性直到赋值才写入，null、false 和空字符串保持各自语义。路径字符串中的点按字面键处理，数值索引用于数组；普通连续数组不通过补空位接受稀疏赋值；需要空位时显式使用 state.Sparse。Input/Checkbox 的绑定描述统一为 model + path，整值绑定使用空路径，协议升级后不能混用旧产物。命名 Item 独占一个值控件，不能同时传 Value/DefaultValue/Bind；嵌套插槽清除字段上下文。

Form.Component 接受原生容器标签、element.Renderer 或 false；false 用成对惰性标记保存真实兄弟范围，不生成布局根。字段、List、初值、reset、Ref、状态与 Region 按同一逻辑所有权读取，排除嵌套独立 Form 并保持 portal 来源；实际嵌套原生 form 在 Go 输出前拒绝。新 Form 清除外 Item 的字段/status/feedback，保留 isFormItemInput 与 NoStyle 错误汇总链；跨 Form 的 NoStyle 消息按原 merged-name key 更新/删除，不恢复较早同键来源。原生 submit 阻止默认和冒泡，reset 阻止默认并保留冒泡；false 没有原生根事件。

当前 Form 客户端按固定上游复用 @rc-component/async-validator 6.0.0，由组件适配器管理规则、作用域语言、校验代际与销毁；它及实际使用的 @babel/runtime helpers 构建进 Form 的按需入口，普通 Go 消费不安装 npm。表单重置恢复初始模型并清除校验状态，销毁及重新挂载所属控件；区域快照包含错误、警告与触碰状态。未支持的显式选项报错，不以无效参数伪装支持；实现与覆盖进度见 coverage.json。


Form.NewValidator[T] 使用显式 event.Validation 端点与同类型对象 codec，Rule 保存不可变 ValidatorRef；校验器与表单按实际传输 codec 比较，不能忽略字段可空性。Validation[T] 传输表单快照及 NamePath，保留原始字段存在性。协议 v30 的 validation 响应只含消息；服务端拒绝混合命令/片段或使用 mutation 端点返回它，客户端不把消息响应交给页面变更事务。HTTP、版本、身份或消息契约错误进入错误路径，不作为业务校验结果。

异步校验按字段及声明依赖协调，不因无关模型版本变化而丢弃结果。字段重检、依赖变化、重置和销毁取消旧请求；提交等待规则，值变化或校验被取代产生 outOfDate。重置使用最外层命名 Item 作为子树边界，销毁/挂载全部组件子内容并去重嵌套边界；错误容器按 Item 自身 ID 定位，不能让父项接管子项错误。


NoStyle Item 使用不可见的起止标记保留字段边界，不增加布局包装节点；字段控制根显式记录所属 Item，不能再仅依赖 closest 查找。字段规范化、DOM 验证与重置共用边界解析；非法、缺失或反向边界明确失败。有样式 Item 汇总直属 NoStyle 字段消息；独立 NoStyle 不生成错误布局，Hidden 优先并保留字段注册。Help 按 option.Value[string] 区分自动消息、固定说明与空说明，HideHelp 对应关闭显示/子项通知，Extra 独立渲染；显式 Required 控制标记而不改写 Rules。

Form.Preserve 默认 true，Item 显式值优先。非保留字段注销时恢复 Form 初值；无初值的对象属性删除，不改变数组兄弟索引。缺失数组槽位须使用明确的无损 codec，不能静默转换为 null 或改变兄弟索引。整表单销毁先执行字段注销，ClearOnDestroy 再清空 store；实际重新挂载合并初值与实时模型，不重复清理而覆盖卸载期间的显式赋值。稳定身份的 Region 替换保留同名字段，只清理移除的字段；被移除项的继承选项按新 Form 配置解析，显式 Item 覆盖仍优先。Runtime 在预览模型内计算注销、初值合并与清空，随后准备命令和主题；事务同时提交/回滚注册元数据。Reset 使用内部销毁路径，不作为字段注销；MutationObserver 仅辅助处理未按约定销毁的节点。

Form 命名字段以实际 codec 描述控制器来源，递归核对 nullable/object/array/value 兼容性；不将指针统一归为 scalar。字段显示的 Go 零值不改写源模型的缺失或 null。Item 与 ErrorList 的实际消息节点分别使用 explain-error / explain-warning；显式 Help 使用当前状态，不把 warnings 当 errors。

state.Sparse[T] 的 codec 使用 array + sparse 格式，以长度及已存在项传输；空位、null 与显式零值分别保留，数值路径访问逻辑项而不暴露内部元数据。索引和长度沿用 JavaScript 数组上限，双端拒绝非规范键、越界、错误元素类型及非法 metadata。普通 []T 保持连续数组契约，不隐式转换。对象深合并按 codec 递归，所有数组整体替换。Form 的绑定、依赖、规范化、字段存在性与投影共用 codec 路径读取；选择缺失项也保留其逻辑长度，校验适配器只在本地规则边界恢复逻辑数组。Sparse 描述的元素类型在同一递归守卫内遍历，不能绕过 codec 深度或循环限制。

Form 的 Submit/Failed 在独立提交 codec 中递归转换普通数组：每个逻辑槽位以对象表示，缺失槽为 {}，存在槽为 {value: ...}；复用现有 object/array 协议类型，不改变模型 codec 或 Validation 全量快照。客户端先按注册路径建立选择树，再生成数组，字段顺序及父子路径重叠不能影响结果；未选中的值不能进入提交。Go Values 将缺失项解码为相应零值，原始快照与 Field(path) 保留存在性及 null 区别；重新编码已解码事件保留其快照。数组长度由实际槽数组决定，不用可伪造的紧凑长度头展开普通 Go slice。Sparse 保持原有无损格式，其元素中的普通数组同样遵循提交 codec。原始整数组 Field 返回提交格式，不能将其误当模型 JSON。

Form.List 通过 NewListRenderer 的显式 Go 查询端点重渲染所属 Form；handler 只保存不可变配置，请求携带实时模型和稳定 key 快照。key 与索引分离，嵌套路径随父项重排，Item 默认 ID 按稳定 key 派生。List 是数组字段，提交包含其完整数组值；普通数组不兼任 Sparse。结构操作与重置等待期间禁用相关按钮，字段仍可编辑；模型版本变化使整个响应失效。失败回滚恢复模型、DOM、key、字段状态和焦点。Region 先在预览模型中应用命令最终值，再校验、挂载和恢复组件；字段快照按稳定身份比较真实值，移动保留状态，真实值变化清除旧消息。

List 规则复用 Form 字段状态与取消机制，只接受显式 Go Validator、Message 和 WarningOnly；Item 与 List 共用 validator codec 校验。List 用不可交互的 template 标记注册为数组字段，既不需要假值控件，也不增加布局包装。ErrorList 的 Name 订阅同 Form 的列表消息，可先于 List 输出，由 Form 完成注册后校验目标；Errors 为独立静态文本，两者互斥。静态 ErrorList 可独立使用并沿配置继承前缀、语言、方向和主题。结构变化重检已触碰/校验的 List；恢复字段同时比较规则与依赖快照，避免最终模型已提前提交而漏掉依赖重检。

Item/List InitialValue 使用 option.Value[any]，省略不初始化，Null 与显式零值分开；Some 的顶层 null 仍须报错。默认值按字段 codec 校验（即使被 Form 初值覆盖），只填缺失路径；Item 初值不能放在 List 内，应改用 List 或 Form 初值。SSR 将实际值写到请求内 canonical 模型快照，所有绑定和条件从该快照读取；Ref 原始定义与 Form 原始初值保持不变，字段移除不把字段默认值误作 Form 初值。模型条件按 JSON 结构比较，不能依赖键顺序。

初始化、重置和字段挂载进入模型预览，先注销清理再初始化新字段。普通数组只能连续写入，Sparse 明确携带长度和 entries；不得补 null 或改变兄弟索引。List 请求携带注册字段 id+name，普通字段重命名视为新注册，List 按稳定 key 保留身份。新增嵌套 List 的初值在 Go 单次渲染中计算，由 form.sync 同新 DOM 原子提交；渲染结果携带值快照，不能在渲染前固定旧值命令而丢失新默认值。Reset 使用 Form 原始初值加当前声明的字段/列表默认值，失败回滚恢复原 store；显式 destroy/mount 不初始化已经不存在的列表父项。

Form.ValidateTriggers 为默认触发集合，Item.ValidateTriggers 覆盖继承，保留 Item.ValidateTrigger 单值便利入口但不能同时设置；空集合关闭自动验证，提交与依赖重检仍执行全部规则。Rule.ValidateTriggers 是 Item/List 集合的子集；协议用可选 FormTriggers 对象区分继承与显式空集合。ValidateDebounce 只延迟事件触发的验证，输入、重置和销毁取消等待，提交立即执行；时间为非负整数毫秒且处于浏览器 timer 范围。ValidateFirst 与 ValidateParallel 互斥：串行在首个错误或警告结果停止，并行取实际最先完成的失败结果（包含 warningOnly），警告仍不阻止提交。

Models 通知携带本次内部输入/外部赋值来源，批处理、恢复与回滚清理来源记录；内部输入在没有触发校验时保留已有消息，实际验证开始时清空消息；外部赋值清理旧消息。组件只消费模型通知，不维护第二份值。Rule.Type 与固定 async-validator 支持的 JSON 可用类型对齐，date/regexp/tel 仍按对应上游规则校验，不将字符串伪装为函数。


校验模板使用协议 FormMessages 的固定键和嵌套分组，叶子只能是字符串（包括空字符串）；不接受 null、未知键或可执行内容。config.Props.Form.ValidateMessages 按 Provider 深合并继承，主题 inherit=false 不重置它；Form.ValidateMessages 再覆盖，Rule.Message 优先。验证时合并所在 locale，Item.MessageVariables 可覆盖 label/name 或增加变量；转义与未定义变量沿用固定 rc-form，消息仅写入 textContent。Go 描述、Provider 与 CurrentConfig 均使用独立快照。

Form Ref.SetFields 的值与 metadata 动作进入统一操作预校验；字段值复用模型预览，状态由所属 Form 实例管理。协议用可选消息对象区分省略和显式空数组，不能因 omitempty 丢失清空动作。SetFields 值保留未指定消息，显式 Validating=false 取消旧校验；metadata 不为未注册路径创建假字段。动作失败回滚已修改的字段状态，Region 命令在新注册恢复后应用。ScrollToField/FocusField 根据当前注册路径定位实际控件，List 重排不能沿用旧索引；滚动依赖仅进入 Form 按需资源。ScrollToFirstError 按根/Provider 继承，Form 显式 true/false 优先，主题 inherit=false 不重置该设置；Boundary 使用明确的元素 ID，非法选项或不存在的指定边界不能静默回退。

Rule.Fields 用 map[string]Rule 声明对象的字面属性名或数组的十进制索引。Go 和浏览器共同拒绝非规范数组索引。子规则沿用完整路径、字段 codec、取消信号和顶层消息插值。外层 DefaultField 在父规则及显式 Fields 均成功后执行。

Rule.DefaultField 仅用于 array，父规则成功后递归验证存在的元素；完整 NamePath 使用数值索引，元素校验通道包含顶层规则与递归索引，不能相互取消。验证使用同一原始模型快照，消息按数组位置汇总；warningOnly 分类与自动触发由顶层规则决定。Go 构造和浏览器读取共同限制嵌套深度，嵌套 validator 仍核对完整 Form codec。规则引擎向第三方验证器使用固定内部键，真实路径仅进入消息格式化，避免 prototype 同名字段成为其内部对象的键。Sparse 的逻辑空位跳过 defaultField，保留 null/零值差别，不重现上游数组空位展开异常。

Checkbox.Group 复用 checkbox 资源与样式，组件节点以明确 group 标记区分单项；单项/组的协议和生命周期分别校验。Options 与 Choice 子项共用一个注册入口，查询限定在所属组，Label 插槽清除字段和组上下文。绑定组只读取/写入原模型数组；无绑定组在所属实例管理本地数组。事件按注册顺序过滤/排序，内部非受控值保留未注册项；成员卸载/挂载、Region 恢复和回滚同步注册，静态新受控值优先。普通数组值类型与模型元素 codec 对齐，不接受 Sparse 或可空元素。命名 Item 对数组值控件使用同一独占契约，样式 Item 的标签输出唯一 ID，并与控件的 aria-labelledby 关联。


## 同步表达式与校验值

expr 的操作/参数数量/循环作用域只在 internal/schema/expressions/operations.json 维护，Go embed 与浏览器 JSON import 共用它；表达式结构仍由 protocol.json 生成。描述不可变，Go 在构造 Item/Rule 时校验并快照；客户端在挂载时再次校验。NormalizeExpr 与旧 Normalize 互斥，旧字符串序列仅编译为同一 AST，保留字符串控件限制，不维护两套执行器。新用法优先表达式，旧入口退出时间留到完整 API 收口决定。表达式范围、类型和明确限制见 README，不把目录外的任意业务函数列为兼容。

normalize 同步读取完整旧模型与该模型同一逻辑树上的旧字段值，保持存在性和引用关系；值先转换为绑定 codec 的存储格式，再由 Models.write 整体预校验。undefined 只可删除可缺失属性/Sparse 槽，不能伪造 null 或删除普通数组槽；失败先恢复控件并 report，再停止此次 change。Input、Checkbox、Group、Switch 共用入口，初值、外部动作、reset 不执行 normalize。Rule.Transform 仅影响每条规则的校验副本，DefaultField 按原数组递归，父转换不替换子数组数据；自定义 Go validator 的 Value 接收转换值，Values/Field 保留完整原快照。

协议 v30 增加 codec kind=value 和 ComputedValue，用带判别字段的结构传输 undefined/null/标量/对象/稀疏数组；数值使用文本保留 NaN/Infinity/-0。Go 与 TS 均检查精确形状、数值格式、索引和嵌套上限，HTTP 校验请求必须同时带 values/name/value，不能缺省转换值。value.Value 不暴露可变内部容器；普通 JSON 解码遇到非有限数、undefined 或空位明确失败，调用方通过 presence-aware Lookup 或 Float64 处理。


## Form 标签、布局与联动内容

`form.Props` 与 `form.ItemProps` 共用 Grid 的 `LabelCol` 和 `WrapperCol`。字段声明覆盖整组列配置，内层布局项单独解析。`LabelAlign`、`LabelWrap`、`Colon`、`RequiredMark` 和 `Tooltip` 沿配置作用域解析。`RequiredMark` 控制提示样式，校验仍由规则决定。`HTMLFor` 可指定目标或用 `option.Null[string]()` 关闭标签激活。Form 的语义部位为 root、label、content、help、helpItem、extra，动态消息沿用同一份样式声明。

`form.NewUpdateRenderer` 接收所属 Form 的 Ref 和无名 Item，使用显式 Query 端点更新自己的 Region。`Dependencies` 在客户端选择路径，`ShouldUpdate` 在 Go 中比较前后两个同类型值，两者任选其一。均省略时响应整个模型。`UpdateInfo` 提供当前 Ref、前后值、首次渲染标记和字段存在性。旧查询不能覆盖较新的值，条件字段沿用 Form 的 Preserve、校验和注销规则。

Checkbox 的单项、Options 和 Choice 在真实 input 上监听 Focus、Blur 和 KeyDown。Ref 的 InputID、NativeElementID、WrapperID 分别定位 input、图标容器和外层标签。Provider 与局部 root、icon、label 样式按选中、禁用和半选状态解析。

## Form 反馈状态与图标

支持 Status 的输入和选择控件可用 HasStatus=true 显式声明空 Status，清除继承的校验样式并保留 Form.Item 反馈。NoStyle 子项因编辑自动变为 success 时沿用父项非空状态，显式校验状态和子项自身的错误、警告仍优先。LabelAlign 支持逻辑方向 start 和 end，兼容 left 和 right。

每个 Item（包括无名称布局项和 NoStyle）通过协议 FormItemStatus 声明状态父级、显式状态和 hasFeedback；浏览器按实际 DOM/无包装边界及运行时已登记的 Portal 逻辑链校验最近状态父级和 Input 归属。命名字段注册仍校验物理边界，不因状态继承扩大字段所有权。字段值与校验 metadata 仍由原 Form 实例维护，显示状态不另建模型。显式 ValidateStatus（包括空字符串）优先，再按 validating、errors、warnings、touched 或反馈启用且已校验的顺序计算；NoStyle 无本地状态时继承父状态，未指定 hasFeedback 时继承父图标来源，两者可以不同。真实错误和 aria-invalid 不因显式显示状态改变。

Form 与每个有布局的 Item 分别注册固定上游的 Form 结构样式，Item 使用当层配置的 prefix/theme/hash/cssVar，组件变量同时发布到真实 Item。ItemHolder 使用实际 Grid Row/Col；主体样式先于子 Grid，原 -998 fallback 子块在 Grid 后注册，SSR 与重挂共用同一规则。控制区的私有 Grid display 和 item-label-margin 变量沿根 PrefixCls 去点后命名，保留大小写，不使用 Form 自定义前缀或 CSSVar.prefix；Grid selector 则保留根前缀中的点。私有变量占位符一次展开，不能再被普通 token 的 --ant- 别名替换。Form 不从 locale 自动附加 lang，调用方显式 Attrs.lang 保留。

Form.FeedbackIcons 为图标默认映射，Item.FeedbackIcons 整体覆盖它并启用反馈；缺项/空 Content 使用内置 glyph，Hidden 表示不显示该状态图标，不能同时提供 Content。NoStyle 的显式 HasFeedback=false 关闭继承。Input 在既有 suffix 中保留四个稳定装饰槽，状态变化不替换输入；已有 Prefix/Suffix 仍继承状态，只有图标 Content 清除字段/状态上下文，避免递归反馈与重复字段所有权。自定义内容各渲染一次，资源按原链路收集；隐藏态不重新执行 Go。FeedbackText 仅投影状态、错误、警告及数量，以 textContent 更新，装饰容器保持 aria-hidden 且不进入键盘焦点序列；Input 等既有容器保留 inert，Select 仅对隐藏预备容器设置 inert，显示时解除以保留原生反馈样式；外层采用 display:contents 保留有限缓存，活动图标维持原生 span 排版。Form 不从 locale 自动输出根 lang，显式 Attrs.lang 可用；Item 自行重置字体/列表排版，控制区保留原生布局变量。任意条件的同步反馈回调映射仍单列缺口。

SetFields 的 errors/warnings/touched 动作不改变已有“校验已执行”标记；显式 Validating=false 标记为已校验，true 标记为未完成并取消旧请求，沿用固定 rc-form。HTTP/身份/schema 等传输失败保持独立失败标记，报告错误但不生成业务校验消息或成功反馈；编辑/重检及显式校验 metadata 动作清除该失败标记。Region/失败回滚与重置同原字段状态生命周期处理；快照区分手工 validating 与实际待完成请求，后者在保留字段恢复后按原触发集合重新检查，不能恢复为成功或接受旧响应。四个默认 SVG 来自固定 icons-svg，完整许可随 dist 分发；旋转/出现动画使用已有 motion token 并尊重 reduced-motion。

Form 查询使用不可变 Query[R] 描述，Capture 将结果写入同类型输出模型；动态值、值集合、实例描述沿 value.Value 无损 codec。GetFieldsValue 的指定父路径只展开已注册后代，nil/空名称集合保持区别；Filter 读取字段完整 Meta。查询预览与命令共用当前事务模型和字段 metadata，顺序可组合且失败原子回滚，不能在预校验时修改 live 状态或取消校验。GetFieldInstance 只返回可定位描述，不能向 Go 传输 DOM 对象。

Watch 使用同一查询引擎和单一 Form store。注册/注销与状态变化发布本地通知，微任务合并后再读最终状态，回滚或同值 Region 恢复不会产生无效 OnChange；订阅由组件生命周期释放。默认观察注册字段，Preserve 显式读取完整保留值；SSR 仅输出占位文本，实际 watch 在挂载后计算；普通文本投影使用 span，宿主按实际需要安排读屏播报，避免多处查询隐式成为重复 status 区域。OnChange 是可选、显式类型化事件，不隐式绑定远程接口或把 Go 回调伪装为同步 selector。选择器/过滤器沿现有 expr AST 校验与预算，默认变化判定遵循固定 useWatch 的 JSON.stringify 行为。


Form.ValidateFields 由成功事务提交后启动，使用同一规则引擎、完整校验快照和 GetFieldsValue 注册投影；Names 的 nil/空集、Recursive 与 Dirty 按固定 rc-form 行为区分。Dirty 独立于 touched/validated，输入、metadata 写入和普通校验维护它，初值也纳入筛选；快照、回滚与重置保持该标记。无规则字段不启动校验，手工消息保留显示且不阻止提交；blur 只有实际触发的规则可以使字段 dirty，不把聚焦/失焦当输入。

ValidateOnly 使用独立控制器，不更新/取消界面字段状态；HTTP 层不再用字段通道替换有显式取消信号的校验，避免并行静默检查取消界面校验。每次调用只通过显式 OnSuccess/OnFailure 返回结果，不借用提交回调或自动滚动；过期尝试携带 OutOfDate，传输失败仍走 report。失败事务取消尚未启动的检查，旧待完成字段检查在恢复模型及 metadata 后重新执行。

模型整值/合并赋值对实际变化字段标记 touched/dirty/validated 并清理消息；同模型路径 patch 复用 SetFieldValue 语义，对精确字段清消息和标记 touched/dirty（包括同值），保留 validated。SetFields 的值更新保留省略的后代消息/触碰/dirty/validated。动作及查询预览应用同一 metadata 规则；Sparse 依赖比较 codec 存储值，不能因逻辑数组的空位遍历跳过变化。重置先建立初值比较基线，再重新挂载控件，避免将 fresh 字段误判为外部编辑。

Form.ResetFields 使用 FormNames 描述精确路径，nil 沿用整表单 Reset，空集合无副作用。值恢复与 metadata 预览在同一事务中计算，保留未选字段消息/touched/dirty/validated；普通父路径没有注册字段时仅恢复值。重置、控件挂载和后续 Capture 共享初值基线，不能通过外部赋值更新把 fresh 字段误标为编辑过。未声明的类型路径、普通数组空位和非法边界在提交前失败，不自动补 null。

Item/NoStyle/List 重置边界使用现有所有权和无布局包装标记。List 新增独立结束标记，与 NoStyle 共用嵌套顺序校验；选中外层范围覆盖内部范围且只挂载一次。Runtime 提供 commit/rollback 计划，在整份操作预校验后替换选中节点；失败恢复原节点、组件状态、焦点和选区。未注册的控制根不因独立字段 reset 自动重新激活。原生 reset 也进入 Events 的同一事务，不依赖 DOM 事件异常跨 dispatchEvent 传播。

List 局部重置携带浏览器当前声明的初值结果与明确字段/List 范围，Go 验证同一 codec、注册快照和 key 后单次渲染；form.sync 与 form.reset-state 同响应原子提交。整表单 reset 保持现有完整初始化策略；局部 reset 保留未选字段，直接选中 List 保留其自身位置 key，范围内被重挂载的嵌套 List 重新初始化 key 管理器。结构请求等待期间的任何模型编辑使旧响应失效；失败后恢复原树和 metadata。字段校验的延迟任务检查状态身份与代际，不能在已重置的字段上重新启动旧等待。

Form 提交与显式 ValidateFields 共用失败字段收集逻辑，读取本次规则结果而非完成时的实时 metadata；注册顺序决定首条 Message，失败字段保留伴随 Warnings，warningOnly 不阻止成功。Failed[T].Message 使用 codec kind=value 保留 undefined，值继续使用既定注册提交投影，不上传未注册 store。后发尝试使旧提交回调携带 OutOfDate，重置/卸载的代际单独终止旧回调；传输失败不能转换成业务校验失败。

Form 的 OnValuesChange/OnFieldsChange 使用类型化快照，动态 Value 保留 undefined/null 与数组空位。控件在共享 normalize 中比较逻辑原值与返回值的身份，再按值更新/控件 OnChange/规则启动分阶段通知；不能用 JSON 相等替代数组引用语义。依赖检查与同一尝试的规则阶段集中收集，显式赋值/reset/挂载恢复保持静默；失败事务只丢弃提交后任务，不能提前通知。Go List 响应的 form.change 只用于成功 add/remove/move，在完整事务提交后发布；refresh/reset 不发布。父 List 不因子字段输入自动运行规则，列表规则由结构变化、显式校验与提交触发。

Form.Provider 以无布局模板节点注册，Name 用 option.Value[string] 区分省略/空字符串并保持业务名称与 DOM/Ref ID 独立。嵌套通知从内到外再到 Form，命名映射按注册顺序更新、注销直接删除；不能用遍历当前节点时恢复较早同名者替代固定上游行为。Provider 上下文复用 ConfigSpec/ConfigResolved 的内部 formProvider 字段，随 Region 配置链恢复，不另建一套主题或字段状态仓库。

Provider 的 Instance 只携带活身份与 codec 描述，复用同一 refBase 查询/动作。codec 作为已定义协议的 JSON 文本校验，不引入任意 JSON codec 或整 store 快照。form.instance 在同一操作预览内展开守卫动作，FormRead 的 instance 校验同一挂载身份；稳定 Region 在预校验前继承身份，普通卸载/重置片段生成新身份，失败恢复原身份。Provider 的命名注册快照与新配置协调，保留新注册与名称变化，回滚不得泄漏临时成员。

Form 内 Region 的完整 Item 片段使用 form.Items，显式复用原 New 的 Ref 和配置，复用同一渲染函数而不输出第二个 Form。模板 marker 关联当前所属 Form，浏览器核对配置/前缀与实际 DOM 归属；Item 绑定和 metadata 仍由原 Form 统一管理，不为局部片段新建字段仓库。ItemContent 复用 Item 的唯一渲染逻辑恢复区域外父链，保持原包装/标签/错误容器，字段协议、状态与 FormItemPresentation 一起校验；自定义 Go 内容只在服务器持有。命名父控件保持身份，明确无控件分支沿既有 inactive/Preserve 协调注销，重挂后恢复注册；父配置改变仍替换完整 Item。原 Item 保留、只替换内部控制器时，同一 control/form/item 身份延续原字段注册、值和 metadata，包括 Preserve=false；这不替代新 Item 的声明。List/portal/虚拟组合继续按覆盖缺口验证。

NewListFieldsRenderer 复用 ListRenderer 的唯一模型/key 操作与请求校验，Form 自动声明内部字段 Region，持久内容位于其外且不能声明其他动态 List。同步 marker 与 form.sync 必须匹配，同一预览验证模型和 List 注册；ancestor prepareChange 只在提交时更新 Form 的 lists/values，失败恢复原声明。其余 Form 协议字段不能由快照改写。稳定 List key 将旧字段路径映射到当前路径，metadata/pending 复用同一 resumeField；结构删除跳过旧数组子路径清理。完整重置的值由浏览器同一 resetStore 取得以保留持久 Item 初值，服务端仍核对 codec/keys；reset-state 的整表单分支仅用于此字段渲染器。Region 的 Go 输出由 internal/render.Region 统一实现，根 API 与组件拥有的区域都委托它。


Wave 的公共数据入口为 wave.Config/Effect/Layer，根/Provider 整对象继承和替换；浏览器唯一实现位于 shared/wave.ts。五种触发使用 capture 与逐帧最后事件合并，执行帧重读全局配置/主题/目标，控件禁用守卫不移到 RAF 重检。声明效果使用既有 expr AST 的 Value 上下文，实时 token/节点几何/事件参与计算，nil 默认与空 Effect 完全区分；不把 SSR 常量或 Go HTTP 通知冒充实时回调。wave.set 与现有主题图和事务共用版本/恢复机制，nonce 图层样式、动画、observer、RAF 由组件所有者管理。默认波纹按需读取原生事件属性，读取通知 detail 或效果引用事件时保留独立快照。自定义效果替换默认，运行中效果不因新 disabled 自动清除；卸载取消并清理，失败恢复不重放瞬时效果。任意 JS showEffect 副作用仍是公开兼容边界。


通用配置 IconPrefixCls 默认为 anticon，空/省略继承，独立于组件 PrefixCls 和主题 inherit。当前内置 Switch/Button Loading 与 Form 默认反馈图标的包裹、前缀类、role/ARIA 和 1 秒旋转统一由 internal/icons 及 base.css 管理；不对自定义 SVG 强制动画，组件不再维护另一份旋转规则。motion=false/reduce 不停止内置 Loading。显式 medium 与兼容 middle 均经共享协议接受，Go 未指定默认仍 middle；Switch 另保留 default 兼容值。Switch 的方向键按原生 keyCode 对齐 React keydown 数字归一化，普通 HTML reset 不重置自持状态；命名 Form 字段仍由原字段所有权和 reset 事务负责。

Search 标准按钮沿公开 Input、Button、Compact 组合，实际 Input 保留唯一字段/值/事件与 Ref 身份；内部 Search 元数据仅由紧邻 Compact 消费，不能放宽公共保留属性校验。自动 DOM ID 不建立稳定状态键，明确 ID/Ref/Key 仍参与既有 Region 快照。SearchEvent 携带提议值、input/clear 来源及原生事件快照，clear 按 Search→Change→Clear 发布；Enter 先 PressEnter 后 Search，composing/loading 抑制 Enter，按钮 mousedown 只在输入已聚焦时阻止默认行为。root 样式和 data 属性在 Compact，其他输入语义与 aria 属性在实际 Input；Input token 的同一生成映射同时覆盖 Search 根，按钮从该根继承 Input token，不使用缺失变量的默认值掩盖作用域错误。Region 预校验从实际待挂载树查找 Search 的直接父子归属，不能用全页 ID 查找误指旧同 ID 树；Input 默认 variant 不影响搜索按钮，显式/全局/Form variant 由同一来源动态解析。InputSearch 默认对象独立继承并整体替换，图标按 undefined→Provider→builtin 取值，显式 null/false/0 停止继承。Search 纯 Go resolver 使用独立公共 Props 快照并枚举有限 configured-variant/disabled 状态；size/disabled 沿 Go 既定归一，EnterButton 默认 false，Variant 空串保留未配置含义，不能暴露内部生成 ID。root 与标准 Button 的三个部位使用独立受管 selector namespace，只有 selector 构造采用该命名，CSS 值中的同名字面量保持原样。Search 内部 button 子部位样式对象浅替换；Button 自己的静态默认层由同一 ButtonPart 合并入口保留，显式空值在输出前清理，不叠两个相互覆盖的样式权威。Button/Compact 渲染 authority 提供非 Search 语义的结构类快照，动态切换不删除 loading、尺寸、compact、Provider 等原生类；Search 自己拥有的外观类可正常撤销。Config.Button 的整体默认与注册语义回调由唯一 Button 合并入口处理，Search 标准按钮只传有限局部 Props，Search 自身仅管理根样式；clone 继续沿自己的 Button 语义。

Search 只克隆可识别的 `button.New` / 原生 `element.New("button", ...)` 或 `element.HTML("button")` 声明，不先渲染内容来猜测 DOM 身份；任意 templ 内容仍沿普通内容合同。声明的 Props/map/children 在构造时快照，clone 不污染原声明；原 key 被 Search 自己的实际 clone ID 身份替代，显式原 ID 保留。native 保原 class/style/type，Search loading 会禁用；Antd 保自身外观/图标/语义，size 由 Search 覆盖，Search loading=true 整对象覆盖原 loading 的 delay/icon。Search 嵌套 button 语义仅作用标准分支，clone 自己沿唯一 ButtonPart/有限 Button resolver。Go resolver 接收合并后的 type/color/variant/danger/shape/size/disabled/iconPlacement，Loading.Active 为实际 innerLoading，Delay/Icon 保留声明元信息；disabled（含 Form pending）、延迟 loading 与有限 Search 类维度使用同一套预备结果，不新增状态仓库。

原事件及可同步完成的本地动作先执行，再做 Search 的 mousedown 焦点判断或 click 原生值读取；同步 preventDefault/stopPropagation 不取消该同目标后继搜索。Button loading 的逻辑状态与样式类分开：prefix loading class 沿单一 JSON/SSR/客户端共享样式规则保留外观，click、Wave、snapshot 和有限语义只读实际 visibleLoading；调用方同名 class 不伪造状态。可用性在同次原事件开始时确认，原动作事中禁用不能撤销已接受的 Search。Button loading/disabled 只在自身 bubble click 门控，不用 stopImmediatePropagation 吞祖先监听，capture、mousedown、键盘默认激活与 Form 原生提交各沿原有生命周期。HTTP、远程 Go 计算与任意 JS 同步 throw 不伪装为同步 DOM 函数；DOMEvents 保留选项先于快照的既定合同。Href 沿唯一 Button SSR/client 在 disabled 时移除并在启用时恢复，目标需双端校验。原生 element.New 复用同一 HTML renderer、DOMEvents、nonce styles 与生命周期，stateless snapshot 不另建输入值；旧 HTML renderer 在未克隆时保持原始懒内容/上下文路径。

Password 沿实际 Input 同一值、字段、Ref、语义和生命周期组合；suffix 始终是片段，visibilityToggle=false 也不退为 bare。外层 Password 解析独立 InputPassword defaults/variant（回退 Input variant），其合并样式再交给内层 Input 默认层，不共享 Search 配置。Password 回调保 raw type/size/visibilityToggle，合并 disabled/variant；Input 回调使用实际 password/text 与原有效 size。IconRender 为 bool 有限纯函数，Provider 编码两态 content 描述和既有版本化引用，无全局闭包表。两态内容各渲染一次，非活动分支用 template/DeferStyles，只在激活时沿正常 mountOwned/destroyOwned 安装；不使用 hidden span 提前挂载控件，不静默改写同 ID 分支。默认 icon 样式仅在 Password prefix 等于 Input prefix+"-password" 时命中，保固定原生自定义前缀行为。

显隐可由静态 Visible 或独立布尔 Bind 控制，不能抢命名 Form 的字符串所有权；受控 Bind 的内部 visible 沿 effect 镜像模型，隐藏请求的清理 timer 保留其先后关系；mouseover 连续事件在 timer 后提交显隐，click/键盘离散事件即时提交。原生 value attribute 清理位于 mount/focus/blur/change 和 hide 请求，执行时只检查实际 type=password；先保持 IDL dirty value，避免清除 SSR 实际值。移除属性不清 store。稳定 Password Region 属 prop 更新，project 不重新安排冷 mount timer；框架 restoreFocus 用局部只读标记区分用户/Ref focus，不重复清理 prop 更新的新声明，原有焦点恢复顺序与 selection 算法不变；禁用原聚焦输入仍保留 blur 清理。真正 reset/新实例仍按原组件生命周期。Password 的 value/type/variant/disabled/focused 渲染签名只用于避免无关模型刷新重写 defaultValue，不是另一值来源；Region 恢复局部状态不以旧 attribute 覆盖新 SSR 声明，原子 native rollback 才恢复原属性。失败编辑取消本次清理 timer，native checkpoint 也撤销恢复焦点/子树期间新排的 timer。Mounted.native 可提供仅事务期间持有的 checkpoint 闭包恢复 prepared 子树原节点/Region/子控件状态；普通 native snapshot/restore 仍为 JSON，不增加持久节点缓存或第二值仓库。

TextArea 与 Input 共用字段/值、Ref 和事务内核，独立 TextArea defaults 复用 InputDefaults 数据编解码形状但不继承 Input 字段；语义组件为 TextArea，部位仅 root/textarea/clear/count。resolver 保 raw caller Props，DisabledWhen 仍是 Go 条件声明而非原生 props.disabled 回调；不注入 context 的 size/disabled/variant。bare 节点按 textarea→root 合并普通样式；count.show 与旧 showCount 类条件分别保留，data-count 只来自唯一 Count evaluator 的字符串结果元数据。TextArea 原生 value tracker 仅记录 DOM 值变更元数据，重复 input 仍发布通用事件但不派生重复 Change，不构成第二文本 store。TextArea Enter 不使用 Input keyLock，compositionEnd 不跳过同值 Change；真实 textarea 的 value/defaultValue/textContent 按换行与 dirty value 规则处理，不走密码 attribute 清理。

TextArea bare/affix 改变只保留外层逻辑值、focused/resized/dirty 展示状态，原生 textarea slot 的焦点、选区、手动尺寸与测量 effect 重新建立；private focus key 与逻辑 state key 分离。AutoFocus 的声明独立于原生属性，首次 runtime mount 完成监听安装后聚焦。bare 的稳定 Region 切换 borderless 时保留旧 computed padding 作为真实 CSS 过渡起点，由原生 ResizeObserver 读取中间尺寸；该 RAF 与起点同实例快照、清理及失败恢复；按各物理边实际匹配的过渡设置起点，property 列表的最后匹配及 duration/delay 循环遵循 [CSS Transitions](https://www.w3.org/TR/css-transitions-1/#transition-property-property)。Input 的 range/Compact hook 与 TextArea count hook 共用 JSON 权威，按 prefix 首次加载顺序保留到 document 生命周期；首次激活事务失败撤销样式元数据及节点。

TextArea 自动高度沿锁定 18 项 computed sizing/scrollHeight 算法，使用 owned nonce 测量节点及同一个 canonical semantic sheet；detached CSSOM 承担声明赋值/移除规则，不用 fallback 掩盖无效有限 CSS 值。root/textarea 的活跃 longhand 保留原始声明来源，名称顺序由原生 CSSOM 管理；快照保存当前顺序、仍占属性槽位的原始来源及 previous props，不累计操作历史，不用 cssText/getPropertyValue 重解析普通 Go Props。恢复先建立属性顺序，再重放原始来源并移除已清除 longhand，维持跨 shorthand 清除、原始数值和优先级。测量 CSS、几何、observer frontier 与 RAF 同属实例展示状态，snapshot 为 JSON；不另建文本 store。稳定 Region 更新先恢复旧 effect 展示，只有 value/min/max/enabled 或真实 bbox ResizeObserver→RAF 触发重测，placeholder/font/size 的 prop 更新不擅自冷启动；原生拖拽写入的尺寸合入已有展示快照。所有 TextArea 都有内部 resize observer，鼠标/文档 mouseup、observer、RAF、测量节点与可变样式同 owner 清理，失败恢复原 presentation 与未发布回调。

OTP 复用真实 Input 子格，组是唯一草稿与 Form 字段所有者；子格通过所有权桥读取显示值，不建立第二份文本 store。共享 inputeval 将同一纯表达式 formatter 用于 SSR 与客户端；原始 length 的有限零、负数、分数、UTF-16 split 和先补洞再 formatter 的顺序保持固定上游。完整值变化才写入 Bind/Form；组合输入期间跳过中间值，compositionend 提交时忽略同帧重复 input。每格读屏标签使用 locale.Input.otpCell，aria-invalid 由输入格承载。computed value 保留 undefined/孤立 surrogate。受控 value 以 effect 镜像，不按父级每次同值刷新重置草稿。

OTP 子格保留原生 Input 的 focused 展示状态；bare/affix 槽改变可丢失实际焦点但不擅自清组件展示态，disabled 才清。同 key 的 HTTP 更新禁用原焦点格时，在旧 owner 仍存活的事务阶段执行真实 blur；实际事件通知归属已校验的后继 owner，失败则随 publication 丢弃并恢复焦点。选区前沿是同一 Input 的展示元数据，select/beforeinput/真实值写入时更新，失败输入在值与原生 checkpoint 恢复后复原该前沿。父组真实 patch/effect 重绘与无关 model refresh 区分，密码 defaultValue 按实际渲染反射；prop 更新保留原已缺失的空 value 属性。

OTP 客户端对已有 class 串按 HTML ASCII 空白重分词，内部 NBSP 等 Unicode 字符保留在单个类名中，与既有 Input 客户端一致；共享 MergeClasses 已按 HTML ASCII 空白合并，保留首尾 NBSP 等非 ASCII 字符；OTP 等其它 strings.TrimSpace 入口仍有首尾 Unicode 归一限制，原有内部 NBSP 验证不覆盖这些入口的首尾字节。OTP 使用独立 defaults 和三部位 resolver，有限解析只注入 length/variant，Input 子格保留现有 Input defaults 与语义内核。子格清命名字段上下文、保最近 Form status owner，并通过 owned feedback proxy 抑制反馈图标；分隔符也不继承字段绑定。Ref/命名 Form focus 委托真实首格，scroll 仍定位组。mask/type/选区/密码属性清理复用实际 Input；稳定 Region 视为 prop 更新，group/cell state key 与普通 Input 家族分离，动态长度保留不可见尾部草稿。原生 Element 编辑器沿实例快照保留值、选区、checked 与滚动，tag 改变不继承旧 editor 展示，native rollback 严格校验目标；file 不采集值。`element.New("input", ...)` 提供无皮肤原生 void 编辑器，支持 owned Style/DOMEvents/disabled；仅接受 nil 或 templ.Nop 子内容，legacy HTML renderer 仍只接容器；不承担 Input/Form 值模型。调用方 role 可声明但 OTP 最终固定 role=group。原生 Element 编辑器未交互时保 HTML parser 的初始 caret=0，与 React CSR 写入默认值后的末端 caret 分开验证；用户编辑/选区与 HTTP 稳定更新继续严格恢复。首次隐式 focus + fill 的选区依 owned select RAF 与 input 的真实先后检验，不把单次黄金帧顺序当常量，后续 Enter/显式选区保持严格。React hydrate 清除 parsed 密码默认值的合同与 Go 先保 dirty IDL 的 SSR 合同分别保留；Go HTTP echo 属异步网络，首 focus RAF 之后回包改值时光标在 UTF-16 末端，不能在通用 controlled mirror 中额外 select 来模拟同步 JS 回调。



Search 的 AddonAfter 与输入框和搜索按钮同属 Compact。声明式 HTML 元素保留内容根，数值零保留文本节点，布尔值不产生空白标签。加载状态沿用 aria-busy。

## Button 外观与内容存在性

Button、Tag、Steps、Alert、Timeline 和 Divider 通过 variantcontext.Supported 解析受限的变体。显式组件选项优先，继承顺序为 Form、组件级配置、全局 Variant。继承值超出组件支持范围时选用组件自己的默认变体。

Button 外观由唯一 CSS 变量模板合成，颜色层覆盖 default / primary / danger / link 与固定预设色，variant 层覆盖六种外观；disabled 与 ghost 在其后。预设 hover / active 使用真实派生 token，不能用固定色板索引代替暗色算法结果。原始 Danger 控制兼容 dangerous 类，有效 danger 色输出 color-dangerous；text / link 不添加 ghost 类。根 button 使用 UA normal 行高，anchor 继承宿主行高；Provider RTL 仅添加原生类，不额外输出 dir / lang 或强制方向，显式 Attrs 仍可声明。

Button 直传的单个 element.New 或 element.HTML 声明接收内容部位的样式和类名。普通不透明组件保留外层 span。自动空格范围按 React 的 U+4E00 至 U+9FA5 判断。

HasContent 区分不透明空 Go / templ 片段的逻辑存在性；false 不执行隐藏 children，省略时仅按单次渲染输出判断，不解析内容 DOM。无内容且有原图标或可见 loading 时沿原实例生命周期维护 icon-only，尺寸取当前 controlHeight 与 onlyIconSize；不建立另一份 loading 状态。Button 后代沿原生 content-box，共同 box reset 只作用实际组件 prefix 的类及其伪元素，由同源 buttonstyles 规则提供；content 包装的内部标记不改变其原生 content-box；内部其它组件的受管根、部位及伪元素仍保留各自的 box reset。共享内建加载旋转沿固定 icons 的 loadingCircle 名称，不能引入第二份同义 keyframes。paddingBlock / contentLineHeight 虽是公开 token，固定上游 prepareToken 未将它们用于几何，不能为“补齐”而激活它们。

Button Provider 的 Color/Variant/Shape/AutoInsertSpace/LoadingIcon 与 Resolve 一同整体替换，根与局部共享配置编码及恢复准入。外观依次取局部完整 pair、Type/Danger、局部 solid、Provider 完整 pair、Provider solid、default/outlined，Ghost 最后归一。Shape 的 square 与 default 均无形状类；中文间距使用 nullish 继承，Provider loadingIcon 使用 content.Node.Truthy，局部非 nil Loading.Icon 先于 Provider。Button Provider/局部 resolver 使用独立 Props/map 快照，归一有效外观、尺寸、禁用、实际 loading 与 iconPlacement，其余原始声明和 nil/空 map 保留。跨 shorthand/longhand 空值由共享有序声明计划在实际 nonce 规则上按 CSSOM 赋值/移除语义清除，SSR 保留有效原始声明，不另建 CSS 解析器。Button 语义 owner 权重为 6，保持普通 inline 等价样式高于 Search 结构规则。Search 的 enterButton=true 保留逻辑内容存在性，false/省略时按上游允许 Button Provider 外观接管；有限 appearance 描述由 Go 同一解析入口生成，浏览器只选择 color/variant 与回调结果，不另写优先级算法。

Button loading 的业务可见状态与默认 spinner 的离场存在性分开保留在同一个私有 controller；进入/退出、延迟计时、图标占位、icon-only 与有限语义使用同一状态。立即首次 loading 不执行 appear，延迟首次显示可 enter；正 delay 更新保留已显示状态，相同归一 loading/delay 不重排计时。仅无原图标的默认 spinner 使用 CSSMotion 行为，已有图标直接替换。局部 loading.icon 随 false 声明消失时可先挂默认 spinner 再 leave；Provider loadingIcon 持续存在时直接移除，局部优先不能抹掉 Provider 的持续来源。

图标只准备本声明可达的有限分支，各分支 Go/templ 内容渲染一次；惰性 source 沿 DeferStyles 与普通受管子树生命周期，不能隐藏仍活跃的旧图标实例。Region project 早于新主题 scope 准入，只准备物理子树并保留旧快照；默认 glyph 没有受管子控件，实际 motion 策略在 mount 时读取已安装 scope，不能提前读取或为缺失 scope 提供默认值。默认 glyph 仍取 internal/icons 的唯一模板，custom wrapper 不加默认 loading-icon 类。默认 motion 的结构/逻辑 margin 规则取同源 internal/schema/buttonstyles，width/opacity/transform 用 nonce 几何样式覆盖 icon 语义，结束撤销；实际宽度读取当时 scrollWidth，不把旋转内容宽度写死。start 后两 RAF 到 active，再两 RAF 到 activated；active 只接受 wrapper 自身首个 transitionend/animationend，不筛 property/name，不增加上游没有的 deadline。motion=false 影响新状态的伸缩，reduced-motion 只抑制 Button 根过渡，二者都不停止既有 glyph 自旋。

Modal 和 Popconfirm 释放临时 loading 时，若默认图标仍在进入阶段，且实际宽度和透明度均为零，直接移除图标并取消其待执行帧。此时收起前后没有可过渡的差异，浏览器可能不会发出结束事件。已展开或正在展开的图标保留正常离场动画。弹层先隐藏可能导致浏览器取消过渡。仅对临时 loading 的离场图标，在激活或收到取消事件时核对包装节点自身的动画。没有待启动、运行中或暂停中的过渡和动画时，沿原有事务清理图标。普通 Button 仍按自身结束事件处理。

同身份 Region 将实际 root opacity transition、wrapper transition 与 glyph animation 的时间进度、延迟剩余及待执行 RAF 一并保存；nonce 临时起点按有界反向起点/缩短系数重建实际 CSS transition；同页私有原生模型保存未序列化的端点和 timing，不能把跨页 JSON 当作原生模型的无损替身。共享 animation-clock 按原生 document timeline 恢复 running 起点或 paused hold，延迟业务计时才使用 performance 时钟，不将同一 JS job 的执行耗时加到 CSS 动画进度。内建 loadingCircle 只读 phase，不替换它的原生 effect。外部脚本在运行时暂停 opacity 过渡或内建 loadingCircle 时，先在无目标的副本上验证原生时钟输入。同页恢复时若 Firefox 冻结的合成画面与原生时钟读数不同，只保留该属性的实际暂停值。恢复播放、定位、取消、解绑或销毁时释放临时效果。新输入仍按新的声明决定业务状态，reset/新身份保留首次挂载语义；销毁和失败恢复必须取消任务并恢复子树、样式、焦点与事件发布；root opacity 同时接入既有 native checkpoint，以覆盖 timer/RAF 及本地动作的失败回滚，不能重新进入 loading 事务。此处描述 Button 的有限 loading 生命周期，不把任意持续 Go 内容/回调或全库样式模式视为已经完成。

Button 根节点因鼠标移出而发生透明度反向过渡时，浏览器可能已经取消旧动画。此时用新过渡的实际时长除以当前 CSS 声明中匹配 opacity 的时长，得到反向缩短系数。匹配遵循 transition-property 的最后一个适用项与 transition-duration 的列表重复规则。没有可验证的时长时仍然报错。

root opacity 快照区分静态值、活跃过渡与未渲染状态；断开节点或 display:none 祖先下的节点不创建采样过渡，也不填造静态 opacity。恢复时任一端未渲染，只撤销准备阶段的过渡，由实际 CSS 与浏览器重新决定显示后的行为。 原生回滚时，静态状态仅在当前无活跃过渡且原生 opacity 严格相等时复用当前 before-change；仍未渲染的同态也沿正常 change 边界恢复，避免为未变化的全页根逐一安装临时样式。

共享 animation-clock 对真正 pending play、startTime=null 且本地时间为 0 的 CSS transition 直接保存该精确原点，不为采样替换原生 effect；重复快照不能重排其 ready 任务。零倍速暂停在 ready 之前可保留原生 startTime。该时间只随同页原生模型传递，序列化快照仍用本地时间表示零倍速。

## 开发诊断

宿主设置 CSP 响应头，每份 HTML 的随机值通过 PageProps.Nonce 传给组件库。仅 Development=true 时，Head 在首批样式之前同步加载独立的 CSP 诊断脚本，沿用页面 nonce、构建指纹和 SRI。该脚本只根据浏览器实际强制执行的 securitypolicyviolation 事件提示可归因的拦截，按页面、指令与原因去重，不记录完整策略、nonce 或请求参数。它不依赖 runtime 挂载成功，不触发 antgo:error 或 Go WarningHandler。接入和排查见 [README](README.md#接入严格-csp)。

App.Options.Development 显式启用开发诊断，默认 false，生产页面和片段不输出诊断描述。WarningHandler 接收成功 Prepare/事件响应渲染后的 antgo.Warning；省略时写标准 Go 日志。回调可能由不同请求并发调用，调用者负责共享接收端同步。Go 去重和弃用聚合按请求隔离，handler 收到完整独立快照；SSR 失败不发布。浏览器按当前页面实例去重，挂载/Region publication 成功后写 console.error，strict=false 的 deprecated 仅首次 console.warn，后续更新同一聚合对象。浏览器挂载回滚不发布或占用去重记录。Go 成功响应的诊断不表示浏览器已提交；两端分别诊断，不跨请求保存全局 mutable list。

config.Props.Warning 使用 WarningConfig{Strict: option.Some(false)} 聚合弃用信息；nil 继承父对象，非 nil 空对象整体替换并恢复默认严格模式，Strict=null 明确报错。配置独立于 theme.inherit；strict=false 不隐藏 usage/breaking。Switch 仅显式 Size=Default 发 size=medium 迁移提示，Middle/Medium 与继承尺寸均不发这一警告。迁移提示使用 AntGo 自己的前缀，不作为 antgo:error 或业务失败。

组件 token 弃用由 internal/schema/theme/source/deprecated-tokens.ts 的唯一表与映射函数维护，当前 Layout 三对、Skeleton 两对、Popover 两对。诊断事实在组件算法派生后、alias/default 合并前产生，Resolved.TokenWarnings 是纯结果，不重复调用 Go 算法；纯 Resolve/Compute、主题端点或仅 Provider 配置不发布消费警告。协议携带闭集、顺序化事实，Go/browser校验canonical消息；Layout各区域、Skeleton家族与Popover真实style消费才读取；Popover交互template控制器与静态Panel分别登记开发消费，生产不发marker。token种类始终逐条error，不走Warning.Strict的prop聚合；仍复用请求/页面去重与现有publication。

开发模式下普通根使用受管consumer属性，透明Skeleton使用JSON注释，保持无元素wrapper、无公开ID和CSS子项序号；注释中的连字符转义，统一校验当前scope/组件。注册、动态主题、destroy/mount、外部移除、Form reset和失败回滚通过同一Runtime消费表；无独立once缓存或值仓库，发布前再检查活节点身份。显式有限预备只携带惰性消费描述，不提前发布，激活时读取当前事实。生产SSR/Region/ThemeHandler/SetResolved wire省略诊断事实与marker，纯公开Resolve仍可返回事实且无副作用。原生rc-util在render期间可立即输出并以SSR模块全局once缓存；AntGo按已有成功请求/浏览器事务发布和请求隔离处理，这一副作用边界不同，不声称失败render行为等同。

## 组件结构样式

Alert、Avatar、Badge、Button、Card、Checkbox、Layout、Progress、Radio、Space、Spin、Switch 和 Tag 的结构规则由对应 schema 与 internal/ownedstyles 管理。SSR 和浏览器按组件前缀、hash 和 CSS 变量命名空间计算样式身份。最后一个使用者卸载时释放动态样式。显式 Styles 提供 ZeroRuntime 静态入口。Button 的 Compact 规则复用 compactstyles，锚点不注册紧凑按钮样式。

Badge.RenderCount 与 Spin.RenderIndicator 可用 element.Fragment 管理多段非交互行内内容。转发属性的 span 使用 display:contents，保留生命周期根且不创建布局框。交互与焦点根应使用实际元素。

## CSS 变量命名空间

Ant Design 6 的 cssVar 始终使用对象配置，本库同样不提供 v5 的布尔开关。theme.Config.CSSVar 的 Prefix 使用 option.Value[string]：省略继承、显式空字符串保留、null 报错；前缀允许 CSS 标识符字符及 Unicode，拒绝控制符和 ASCII 语法分隔符；从 PrefixCls 推导时保留已支持的 DOM class 字符，输出 CSS 属性名和 var 引用时统一转义标识符，不能直接拼接属性名；Key 为空生成稳定 css-var-<scope ID>。配置的 Theme=nil 与显式空主题在协议 explicitTheme 中保留区别：nil 沿父主题 key；显式对象取本地非空 key 或本 scope 自动 key。前缀来源同时保留，尚无具体 theme 对象时沿控件当前 PrefixCls，已具体化的父前缀继续继承；inherit=false 只重置 token，不重置 CSSVar 前缀。config.CurrentConfig.CSSVar 提供渲染作用域最终 Prefix/Key；theme.Resolve.Effective 保留可继承的描述，自动 key 属于渲染上下文。

无皮肤的 managed Element 保留调用方 Class，使用 data-antgo-theme 的同一变量作用域，不自动添加 namespace key 类；调用方主动声明恰好等于 key 的类也不移除。其它组件与 portal 的 key 所有权沿原规则。

公开变量按固定上游完整名称转换，Go 使用固定 golang.org/x/text/cases v0.43.0 的 Unicode 默认小写处理，以对齐 JS 的扩展/上下文映射（如 İ 与希腊词尾 Sigma），不使用仅逐 rune 的 strings.ToLower；MyBrand 为 --my-brand-*，空前缀为 --color-primary 等。组件全局覆盖仍使用全局变量名，只有组件专属 token 使用 --my-brand-switch-* 等组件名。现有静态资源通过同 scope 受管 --ant-* 别名消费公开变量，不形成自引用；后续资源保持这一单一入口，公开接入只依赖配置的变量名。key 类实际参与 CSS 变量规则，动态更新仅移除库拥有的旧 key 类，明确传入的 Class/RootClass/语义 root 类保持调用者所有权，并保留当前控件；Switch 整体 class 重算、portal、外部 mount/Region 和失败回滚共用主题图解析。改变的变量样式按实际写入放到末尾，同 key 同前缀以后写者覆盖；回滚同时恢复样式内容、顺序与类。不同前缀应使用不同 key，固定上游与当前按 data-scope 隔离的实现对同 key 不同前缀冲突尚不等价，后续 hashed 组合审计继续保留，不能据本轮声明 CSS-in-JS/hashId 或 zeroRuntime 完整兼容。

Divider 使用 root、rail、content 语义；语义样式只命中本根及直接部位，结构样式按实际前缀匹配，保留上游同前缀嵌套穿透。无标题时根同时是 rail，按 root→rail→普通 Style 保留声明位置和覆盖；CSR 使用真实 CSSOM 处理 shorthand/longhand 空值清除，SSR 保留原始有效声明。Orientation 优先于 Vertical，再取弃用 Type；Left/Right 按配置方向归一，DOM dir/lang 只沿调用方属性和祖先继承。未指定尺寸沿原始 Provider 声明，全部未配置时保持空值；无标题水平默认间距为24px，带标题为16px。Title 的 content.Node 保留0、true、空fragment的存在性，与 children 互斥；HasTitle 兼容不透明Go/templ内容。OrientationMargin 接字符串，OrientationMarginNumber 接原始数值，两者互斥；垂直模式不执行隐藏内容。Ref.ID() 提供原生div稳定定位，不向Go传输DOM对象。

Theme.Hashed 与 ZeroRuntime 按 Provider 样式链继承，inherit=false仍保留父样式模式，显式false不丢失。Divider以固定版本salt/CSSVar前缀计算真实hash类，正常结构CSS由同一JSON供SSR、CSR和静态构建消费；ZeroRuntime仅决定该逻辑实例首次挂载是否激活结构hook，稳定ID/Key的Region保留该状态。HTTP片段将结构hook交给实际挂载实例准备，避免服务端提前注入与保留模式冲突的CSS。divider.Styles()显式加载默认前缀静态CSS，组件不隐式代替调用方加载；变量和语义样式继续管理。Flex、Empty 和 Skeleton 也复用样式哈希、首次挂载模式与稳定身份的 Region 恢复。各包的 Styles() 引入默认前缀静态资源，Styles("brand-flex") 等显式前缀可为 ZeroRuntime 预载对应选择器。

Flex 的 Provider 仅有 Vertical、Class、Style，非 nil 对象整体替换父值；Orientation 优先于显式 Vertical，再取 Provider。预设 Gap 读 paddingXS/padding/paddingLG，不受 ComponentSize 影响；普通 Style 覆盖类规则，显式非预设 Gap/Flex 最后覆盖同属性。数值 Gap 加 px，Flex 数值无单位，空字符串保留清空语义。固定上游显式 Align=stretch 不产类，垂直省略 Align 才自动 stretch。resetStyle=false 通过受管 data-antgo-reset=false 让基础字体与盒模型规则跳过根，保持宿主字体与原生标签 UA；其他根的选择器特异度不变。element.Renderer 向单 HTMLElement 转发完整 attrs、按自身逻辑消费惰性 children；element.HTML 以明确 flow/phrasing 容器名单及自定义元素接受根，拒绝 raw-text/void/文档/foreign-context 标签和解析别名，子内容仍须遵守原生 HTML 内容模型；并复用唯一原生属性入口检查名称/内联脚本与 URL，URL 按 templ 安全规则校验，失败报错而非替换；SafeURL/命名字符串显式转为可输出字符串，调用者 attrs 不被修改，普通 Go 与 templ 共用该入口。原生根是 Go/templ 组件映射，不能声称执行 React 客户端组件函数。


Empty 的 Image/Description 使用不可变 content.Node 区分省略、null、布尔、文本、数值、Go/templ View、应用注册引用与内置图身份。Image 省略/null 继承 Provider；Description 只有省略使用语言。HasFooter 显式保留不透明空片段或跳过隐藏 children；省略时非 nil Go child 或实际非空 templ 输出表示存在。语义函数读取原始 Props（克隆保留 nil map/slice 及嵌套 Style 的存在性），不预先写入 ID、图片、locale；root 按 Provider semantic→Provider Style→本地 semantic→本地 Style 合并，弃用 ImageStyle 低于所有 image semantic。Empty 语义声明使用共享生成器的 direct-part 模式，只作用根的直接包装，避免修改嵌套 Empty；normal/small 的结构后代规则沿固定上游保留。Empty 本身不设置 direction，默认根继承宿主 color，normal/small 使用说明色，仍重置字体和盒模型。

Provider 的 Empty 配置整体替换。可序列化 content.Node 不保存 Go 闭包；content.Registry 通过 go:slug@version 注册不可变、可并发渲染的组件，App.Options.Contents 显式绑定。指纹代表排序后的版本化能力清单，不是函数源码；语义变化更新名称版本。SSR、浏览器 scope admission、Go Region Restore 均检查引用；本地 View 无需注册、不能写入 Provider。Empty image 文本在配置/恢复层与实际渲染层按 image-context URL 政策校验，相对地址、HTTP(S)、blob 与 raster data:image 可用；URL 使用 URI 编码；ASCII 空白/控制符、反斜线、无效百分号转义、缺少 HTTP authority 与不安全 scheme 报错，Go/浏览器共用 internal/schema/imagepolicy/policy.json 安全词法规则与配对语料，不分别调用 net/url 与 WHATWG 作为配置入场条件；图片地址的原生解析、加载或解码失败只影响图片，不中止页面 boot。描述文本不按 URL 处理。

`config.Props.RenderEmpty` 使用组件名与 `*` 声明可恢复的空内容。显式组件属性优先；Provider 的非 nil map 整体覆盖继承配置。Select、Cascader、TreeSelect、Mentions、Table、Table.filter、List 与 Transfer 从相同配置读取空内容。

开放 ShadowRoot 由浏览器 runtime 的 `mount(shadowRoot)` 登记，`destroy(shadowRoot)` 移除登记及复制的样式。浮层通过配置的 ID 或选择器定位登记容器。样式进入 ShadowRoot 时沿用页面资源、主题样式和 nonce，动态作用域变化继续由原主题运行时更新。

Empty SVG 配色通过同一可信主题规则导出 emptyColors，在 Go 解释器和浏览器执行；使用全局真实 token，组件 Empty 的覆盖只影响几何/opacity；仅实际使用 Empty 资源时校验/计算图形配色，主题预校验仍检查全部公开 CSS 标量。图形配色保持原生 SVG fill/stroke 属性，由已有主题节点发布与回滚更新；配色属于实际图形，不向全局 CSS 变量表添加 Empty 私有颜色。FastColor onBackground 保留背景 alpha，双透明结果与固定上游一致。PresentedImageSimple 保留简洁常量身份和 normal 布局，普通 View(SimpleImage()) 没有该身份。

Space 逻辑项由 Go variadic 参数或 templ Child/Value 声明确定，不依靠可见 DOM 数量、不预渲染 body 收集资源。声明 callback 执行一次，Child body 后续执行一次；未标记 templ slot 视作一个 opaque 元素，空输出省略，混合声明与未标记输出报错。Value 区分标量/空值，Space 布尔/空串可有空 root 但无 item，opaque 空元素仍有 :empty 隐藏包装，separator=0 输出裸文本；Compact 过滤布尔/null，但空串仍占逻辑 cell。Space semantic Props 合并 size/orientation/align，其余 map/slice 存在性保留；数值 gap/wrap 在全部 root 样式之前，普通 Style 最后覆盖。Space 配置整体替换且不影响 Compact/Addon。

Compact 逻辑 cell 的 size/orientation/first/last 通过 internal/compact 请求上下文传给已接入控件；内层 size 取自身/ConfigProvider，不继承外层 Compact，首尾取与父边界的交集。NoCompactStyle 清空上下文。Region 按目标保存 LayoutContext 胶囊（含显式空对象），与 theme scope 分开；协议34的 layouts keyset 与声明目标一致，SSR/browser/GoRestore校验后 FragmentContext 分别恢复，不能将cell信息写入公共ConfigProvider字段。Space/Compact不重置宿主字体/盒模型，RTL类设置实际方向，默认不强制宿主LTR；Addon按原生reset且仅取Compact size。

紧凑 Button 的条件结构 hook 在 Go/TS 共用 internal/schema/compactstyles/rules.json，按实际非anchor消费者/前缀注册和引用计数，最后owner清理；anchor自身不安装hook，同前缀已有hook可影响它。共享CSS状态置于:where，普通button.Props.Style通过既有nonce语义通道优先。失败清理先解除缓存归属，再移除DOM；受管hook按稳定ID和唯一head-order恢复能力处理Region、公开destroy与本地动作回滚。Input/Addon只实现固定上游横向拼缝，不伪造vertical支持。Addon组件token域独立，disabled仅视觉class、无disabled/aria-disabled属性，变体/状态/普通Style优先级沿固定上游。

Input 的 large 几何使用 lineHeightLG，避免全局普通行高将相邻 Addon 撑高；紧凑 Input 规则置于自身 size/status 样式之后，不能依赖 Space 资源与 Input 资源的加载先后。Space/Addon 的组件变量结构谓词均置 :where，仅scope/key保留特异度1，普通Style owner/state2在动态主题样式移位后仍优先。Compact尾部未标记templ slot单次执行前，依据已知Go逻辑cell预置First；Last取父边界，marked声明仍按最终index求值，防止冻结raw时记录错误Region胶囊。


Skeleton 主体与五种独立占位共用 Skeleton 主题域。主体 Loading 以 option 保留存在性：省略显示骨架，显式 false/null 透明输出 Go/templ children；骨架分支不执行隐藏内容，透传不 Claim 消失根的 ID，也不清除 Form/Compact 上下文。主体语义函数只补 Avatar=false、Title=true、Paragraph=true，其余字段保留调用者值，map/slice/array 快照保留具体类型、nil 与显式空值；内部对象 Style 沿固定源码由主体语义覆盖，Class 可用 Some("") 或 Null 清除对应语义 class。Paragraph Rows 保留0，负值按原生输出空集合，宽度标量仅末行，数组逐行，缺项仍由结构CSS决定。

Skeleton Provider 配置为整体替换的 semantic.Config，只作用主体；独立 Avatar/Button/Input/Image/Node 仅支持静态 root/content，普通 Style 作用 content。前三项继承 componentSize，数字仅 Avatar 支持；主体头像自行默认 large，Node/Image 不读尺寸。独立元素为 div/span 占位，不进入 Form 控制所有权，Node 保留子内容上下文且默认无图标。内部对象 PrefixCls 复用既有单 class 校验，非法值明确报错；动画与其余结构规则位于 internal/schema/basiccomponentstyles/skeleton.json，由 Go SSR、浏览器和静态样式构建共同读取。嵌套语义部位通过共享 OwnedCSS 的 part-owner 标记限定，不用后代选择器误伤内部组件。字体/字号/box重置与颜色/行高继承按上游分别处理，页面自有标题规则不得覆盖骨架 h3 的 UA 排版。Skeleton 的旧 color/colorGradientEnd 映射由可信主题源统一处理，新 gradientFromColor/gradientToColor 优先；Active 沿固定版本保持1.4秒渐变，不把 motion=false 或 reduced-motion 误当暂停。

Skeleton 在 SSR 和客户端挂载时按后代先于祖先的顺序注册结构样式，保留兄弟顺序。相同组件前缀跨 CSS 变量前缀嵌套时，等特异度规则沿固定上游的顺序级联。


Grid 使用 Row/Col 两个透明内容入口，均为实际 div；Observe 用 template 适配七档断点模型与类型化回调，SSR 不推测视口。Row Gutter 接受数字/CSS长度、响应式 map 或水平/垂直二元值；SSR 响应式 gutter 取最高已声明断点，对齐 map 暂无 class。浏览器 XS 查询 screenXSMax，其余查询 screenSM 等值；列 XS 规则无条件，SM+ 使用各自全局 Min。只在 Row/Observe 消费时校验原生断点顺序，允许相等且去重查询，XS 与较高 min 可同时匹配。Grid 字体覆盖读组件 token，媒体与观察器读全局 token；继承颜色、宿主行高与实际 dir，RTL 类不强制方向。

Grid 响应式列按 CSS 属性级联，不把最大断点对象整体替换；基础 span 显式0会隐藏，基础 offset/order/push/pull 数字0省略、字符串"0"保留，响应式 ColSize 的0生成复位类，裸字符串尺寸沿原生忽略。基础 flex 声明优先于响应式 class，响应式变量使用 ConfigProvider 根 prefix（保留大小写、去点），不借用 CSSVar prefix。计算样式先写、普通 Style 覆盖相同声明位置，新 map 属性按字典序追加，响应式变量最后写；Row 始终创建 row-gap 槽，margin-inline、列 padding-inline/flex/min-width 只在实际计算时占槽，不能把未生成的属性当作已有计算样式；Go map 不承诺 React 对象任意插入顺序。有限状态 SemanticStyle.order 是共享唯一 CSS 序列化入口的可选精确排列，既有组件仍默认排序。

Row/Col 的样式状态复用共享 style-declarations 与有序 CSSOM 计划，保留原始声明来源、属性顺序及上一组 props；只重写发生变化的字段，不在每次断点变化时重复清除未变的空 longhand。SSR 使用未知屏幕，浏览器首次提交时读取 matchMedia 并选择实际断点；Col 读取逻辑父 Row 当前阶段的 gutter。SemanticStyle.numberProperties 标记计算声明的原始 number 类型，CSS 值仍按字符串传输；普通 Style 覆盖后去掉标记，避免 number 12 与字符串 12px 序列化相同却漏掉原生更新。双端拒绝重复、缺失属性或空值的 number 来源标记；有序层合并保留最终来源。SSR 输出原始非空声明，浏览器从声明计划接管，不从 cssText 反推原始值。稳定 ID/Ref/Key 通过共享 StateKey 标记保存样式状态，Region 与失败回滚恢复该状态；真正重挂须使用新 Key 或显式销毁后挂载。语义样式与布局/媒体/响应式变量使用独立 owned 样式，前者先于后者；布局样式沿 canonical semantic ID 加 -layout、owner 加 :layout，统一 nonce、销毁与失败清理。Grid 普通后代不统一重置 box-sizing，对应 Row/Col 前缀后代和受管组件各自沿既有规则重置；同源选择器在 grid schema 维护。Row/Col 上游独立入口是 Grid 重导出，Go 统一使用 components/grid。

Grid、Steps、List、Pagination、Descriptions、Avatar 和 Masonry 随主题重算媒体查询，查询变化时重新订阅，Region 恢复也读取当前主题；列数值媒体按页面根 prefix 与 Col prefix 的首份 profile 保留，Go 请求内及客户端页面内各自隔离，不跨用户请求缓存。失败挂载不得发布 profile 或断点通知，最后监听器清理与样式清理均由组件生命周期负责。Row context 穿过普通包装，嵌套 Row 替换外层 gutter/wrap；Portal 中的 Col 和 Region 沿运行时登记的逻辑祖先校验实际 Row，物理容器不替换声明来源。协议 LayoutContext.grid 独立于 Compact，Region 发送目标实际当前 point 并逐目标恢复，非法 union/owner/point/CSS 在相应入场阶段拒绝。Row 与 Col 子内容只执行一次，共用指纹化 internal/schema/grid 规则。Row 和 Col 的 hash 随主题与 CSSVar 前缀同步。Descriptions 的响应式列沿用首次订阅的断点，显式重挂后读取新断点。


Layout 的 New/Header/Footer/Content/Sider 返回真实语义节点；只有 New 消费 Provider.Layout 的 Class/Style，局部非 nil LayoutConfig 整体替换父对象。Header、Content 和 Footer 的 RootClass 合并到根节点 class，自定义 PrefixCls 也使用对应的布局样式。New 的 SSR 只识别直接 variadic Sider，不执行不透明 children 探测；Go/templ 调用方以 HasSider 明确 SSR 提示，客户端注册最近 Layout，内层 Layout 重置侧栏所有权。Sider body 始终单次渲染，Collapse 受控值优先于 DefaultCollapsed；bool Bind 独立于 Form 字段所有权。Sider 固定 max-width 七档断点与 Grid token 独立，XXXL 的上限为 1919.98px，先 OnBreakpoint 再按需 OnCollapse；修改 breakpoint 重订阅，清空保留当前 below/collapsed。

Sider 的有限自定义 Go trigger 若 SSR 隐藏但未来可响应显示，必须显式 PrepareTrigger。预备一次声明 ID、模型和依赖，组件/共享 CSS 与数值 profile 不提前发布；首次实际挂载使用当前主题的 Grid 结构输入。客户端克隆先按片段规则与活文档 ID 检查，再通过唯一运行时和 Region 协调器同步挂载。普通隐藏后显示重新从模板初值创建，同身份 Region 恢复使用共享平面快照；不把 HTTP 懒生成、无界新内容或任意 Go 闭包伪装为本地可执行内容。owned 子树嵌套事务使用 Models 通知 savepoint，严格后进先出；失败恢复原模型/DOM/焦点/样式/Region 代际并关闭全部事务层，提交前产生的回调不得漏发。


## Tag 与原生内容根

Tag / CheckableTag / Group 共用 Tag 主题域。Color 用 option.Value[string] 保留省略、null 与空字符串；Variant 优先，inverse / bordered=false 为开发弃用诊断。CloseAttrs 明确扩展关闭根的安全属性；固定上游 closable 对象只转发 ARIA，不转发其 data，且不采用对象的 disabled。关闭保留原节点并加 hidden；同步取消由 CancelClose / CancelCloseWhen / CloseEvents 提供，Go 端只接收 DOM 快照。Href 在执行子内容前经既有原生 URL 门禁验证。

Checkable 绝对受控，没有 DefaultChecked；Space 提出变化，Enter 不切换，OnChange 先于 OnClick。Group[T] 的单选值为 *T，可空且再次选择回到 nil；MultipleGroup[T] 为 []T。T 支持 string / number 或 value.Value 的异构字符串/数值，不转换身份。多选追加/过滤保持未知项、顺序及其他重复值；组是唯一值所有者，成员沿统一 Runtime 注册与释放。命名 Form 的可空标量新增同一 control/codec 入口，不另建字段 store；模型、Form、显式值互斥，受控值优先于默认值。

Provider.Tag 整体替换。Tag 读取完整语义；Checkable 仅读普通 Class/Style，Group 读取 root/item 语义并给成员合并 item 与 option Style。Tag resolver 的 color/variant/disabled 已归一化；Group resolver 读取原始 caller Props，不注入内部 mergedValue。样式按 Provider 语义→Provider Style→本地语义→本地 Style，成员 option Style 最后覆盖；selector 仅选择本组件拥有的语义部位。

Icon/CloseRenderer 使用显式 element.Renderer 转发属性至单个真实 Element 根，Tag 允许 SVG，Flex 仍要求 HTML。content.Definition 恰好提供 Content 或 Root 一个；Root 为可信 Go renderer，不能靠反射证明函数体或 DOM 等价。注册表 Roots capability 与 Names 同源计算摘要，旧 Content-only 摘要不变；Go 恢复及 TS 预校验拒绝普通引用伪装 Root。RenderRoot 克隆属性并清除 templ children，只调用被选择的 renderer 一次。普通 content.Use(rootRef) 使用空属性渲染同一根；版本号仍由使用者维护。Opaque 内容不经 HTML 解析克隆；Content / HasContent 与 HasAnchorChild 提供相应的存在性及链接 Wave 声明。


## Alert

Alert 的 Title / Message / Description / Icon / Action 与关闭内容用 content.Node，保留 null / bool / 0 / 空串 / opaque 元素身份；Title 采用 title ?? message，Description / Action 用逻辑 renderable，不检查最终 HTML。Alert 只有具名槽，不渲染 templ children。Provider.Alert 非 nil 配置整体替换，Variant 默认 outlined；banner 默认 warning 且省略 ShowIcon 时为 true。语义 resolver 仅归一 PrefixCls / Variant / Type / ShowIcon / Closable；未设 ShowIcon 的普通提示仍保留省略，Message 不预写回 Title。普通 Style 在所有 root 语义之后。

Close 对象与 Closable option 互斥，局部 Closable=null 沿原生 nullish 规则继承；局部对象始终开启按钮，truthy CloseText 先于 false，独立 CloseIcon=0 / 空串也开启。对象 Icon 仅 truthy 时优先，随后 CloseText、旧 CloseIcon、Provider.Close.Icon、Provider.CloseIcon；true / undefined 输出默认 CloseOutlined，null / false 留空按钮。Close.Disabled / 回调仅局部对象有效，Provider 对象仅 Icon 与 aria/data。关闭不检查 defaultPrevented、不停止冒泡；OnClose 提供 DOM 快照。motion=false 即刻移除且不发 AfterClose，reduce 不自动改变固定原生动画；普通动画完成事务后发布 AfterClose。Go 异步业务回调不获得同步 DOM 操作能力。

真实 Alert div 接收公开 ID / Ref / Class / Style / Role / Attrs，内部 display:contents 控制节点以 `<ID>-controller` 参与同一 ID 门禁、状态与生命周期；这是额外 DOM 的 Go 映射，不声明结构完全相同。关闭完成销毁子控件并移除真实根，保留不可见控制节点的 closed 快照。Region 同身份在后代 mount 前投影关闭内容，reset 不复用该快照；先前已销毁后再次插入从初值开始。Runtime 在任何字段/model reconcile 之前投影新增树；异步资源或 Go 主题等待后可再次预览同一响应，Alert 暂存该未提交树的原始节点并按最新快照恢复/重新投影，mount 即释放，不把它当第二份 closed 状态。离场启动、完成清理与失败恢复沿 Models batch / Events publication / owned-tree / Region checkpoint / 焦点及 styleOrder 协调，不另建状态 manager。Alert 结构规则在 internal/schema/alertstyles/rules.json 单一维护，按真实 prefix / iconPrefix 复用现有 shared-style 引用计数。保持原生同前缀后代穿透与固定状态规则次序，异前缀及 Tag 不被误命中；普通语义样式后置。离场 class 使用 Themes.componentClass 与 caller 元数据，清理不夺取调用者或 CSSVar namespace 的同名类。

ErrorBoundary 接收显式 Go Error / Stack 状态，nil 时透明输出 children；错误态复用 Alert 与 pre，保留自定义标题/描述存在性。它不捕获 Go render error / panic / event error，不模拟 React CSR componentDidCatch；应用正常错误链继续生效。完整共享 CSS-in-JS / hashed / zeroRuntime、复杂组合及最终用户验收仍由 coverage 与现有任务记录承接。

Input 的 AutoFocus 继续由其原生 HTML 属性声明，Mount 将该属性交给现有 AutoFocus publication 路径；动态插入与 reset 不依赖浏览器首屏 autofocus 队列，失败事务仍不发布焦点。

## Result

Result.Status 省略时为 info，合法状态包含 success / error / info / warning / 403 / 404 / 500。Icon / Title / SubTitle / Extra / Body 使用 content.Node 的逻辑 Renderable；0、true、opaque 组件和空片段保留包装，null / false / 空字符串省略普通内容槽。普通状态 Icon 的空字符串或省略选择默认 glyph，null / false 隐藏；异常状态始终选择固定原生 SVG，忽略自定义 Icon 渲染但仍检查长文本诊断。Go children 非 nil 切片保留 body 存在性；templ slot 在正文位置单次渲染后按非空输出判断，HasBody 显式覆盖时不渲染关闭的 body。仅归一默认 Status 后向 Provider/局部 resolver 传独立 Props 快照，nil 与空 map 保留；Provider.Result 非 nil 整体替换，普通 Style 在 root 语义后。ID / Ref / Events 是明确的平台扩展，根不默认 role。

结构规则唯一来源为 internal/schema/resultstyles/rules.json，按组件前缀、hash、CSS 变量命名空间和图标前缀共享，保留同前缀后代作用和 success/error/info/warning 固定规则顺序。ZeroRuntime 可通过 result.Styles() 显式引入默认静态样式。浏览器共享 structuralRules 用一次 callback 替换占位，插入前缀中的 $ 和占位字符串按字面保留，与 Go NewReplacer 一致。默认状态/关闭 SVG 由 internal/icons/builtin.templ 单一维护，Alert / Result / Tag / Form 复用且保留各自包装与标记。三张 PresentedImage SVG 是固定上游源资源，没有动态 id / defs / 主题着色。Result 为静态 owned 生命周期，Region 使用既有子控件快照与回滚，不增加状态仓库。

公开 FontMapToken 的 Heading1..5 为 number|string；由于默认值推断只能看到 number，internal/schema/theme/token-types.json 声明这五个原生 union，Go embed 与浏览器 import 共用准入信息，不改保护生成器。Result 四个组件 token 均接受 number|string，字体 alias 的 CSS 字符串进入 prepare 后保留 calc 分支。没有默认值的组件弃用输入别名由 components.json.aliases 声明，Go AliasKinds 与浏览器 validateToken 共用准入；它们不加入默认键集，不削弱 resolved 完整性检测。其他 token 仍按现有类型与安全校验，不用 fallback 掩盖非法合同。


## Radio

Radio.New / Button 共用 label → holder span → input 的原生结构，圆点由 holder 的伪元素绘制。Ref.ID/InputID 为 input，NativeElementID 为 holder，WrapperID 为 label；普通 Attrs 传给 input，Events 绑定 wrapper。非受控原始 Checked 保留省略，wrapper checked class 不随本地 input 状态变化；内层与 input 沿 rc-checkbox 自持状态。受控 Checked=null 映射 false。Go/templ 标签内容在标签位置单次执行，HasLabel 描述 opaque 空内容的存在性，保留原有组上下文并清除字段所有权上下文。

Group[T] 沿 internal/control 复用可空 *T 模型或 Form 字段，T 为 string/number/bool/value.Value 标量；普通 bool 单项仍绑定 bool。缺失选择与显式 null 分开，value.Value 可保留 undefined/null 选项；JSON 字符串拼写先解码再按 JS 标量严格相等比较，不用 JSON 字节或 DeepEqual 代替对象身份。Options 非空覆盖 children，空切片保留；显式子项 Disabled=false 用 nullish 规则覆盖 Group，Options.disabled 使用逻辑或，不能解除 Group 禁用。Group optionType 优先于 Button 上下文，未指定 name 自动生成，显式空/null 保留。Group 自身的语义参数沿固定上游忽略，Provider.Radio 仅作用成员且非 nil 整体替换。

Provider/局部 resolver 各收独立的原始 Props 快照，map/slice 的 nil、显式空及内层 nil 保留；仅合并后的 Checked/Disabled 与 Button 的原生 PrefixCls 注入参与有限状态。公共 root/icon/label 与结构样式走既有 nonce 生命周期。规则唯一来源 internal/schema/radiostyles/rules.json，semanticOwnerWeight=6 通过唯一共享 OwnedCSSPriority/semanticCSS 生成器压过 Radio.Button 的复杂原生选择器，其他调用默认权重1。结构 CSS 同时按 Radio prefix 与 Ant prefix 单次字面替换；不增加第二样式管理器。

浏览器 synthetic change 沿点击时的受管 checked tracker 判断，不把每次原生 input/change 当成组件变化；label 转发通过固定 RAF bubble lock 去重。取消点击仍可发出 checked 提议；原生 reset 后重新点击相同 tracker 值不重复发组件回调。同 name/form/tree 的受管输入通过生命周期 registry 读取各自现有 owner 状态以恢复 DOM，并在全部 peer 恢复后刷新原生 checked tracker；tracker 是拦截 JS checked setter 的事件元数据，浏览器 reset/cancel 不刷新，不保存第二份业务值或写其他模型。销毁注销 accessor 和属性拦截；混入不受管同名 input 明确报错。Group Region 身份包含 item codec，快照恢复再次校验类型，跨类型不会复用旧选择。单独成员跨 Region 已通过目标上下文恢复；对象引用身份与复杂 portal 组合仍是显式缺口。

Radio 16个准备 token 来自固定 style/index.ts，radioSize / dotSize 保持 unitless，结构 CSS 用 calc(var * 1px)；显式零值不补默认尺寸。Wave 复用公共 Radio quick 效果，只有 Checkbox 保留未选中跳过规则。完整共享 hashed/zeroRuntime/CSS-in-JS、复杂组合与最终用户视觉验收仍按 coverage 推进。


命名 Form 的 Radio.Group 在字段缺失或值为 undefined 时可显示 DefaultValue，但不向表单补写初值。显式 null 不回退。重置和区域替换沿字段的实际存在性恢复。Checkbox.Group 可用 value.Value 保留字符串、数字和布尔值的类型及注册次序。

Group 的静态 Value 显式包含逻辑 undefined 时按固定 hook 视为省略，再取 DefaultValue；Bind/Form 排他所有权保留。Group 快照携带 controlled，受控释放为非受控时同步 undefined，不能重用默认值或旧受控选择。Form 可空动态值字段的 SSR 先从原模型/路径保留存在性，缺失不能仅由 Go nil 推成 null。

RadioContext 是内部 Group 上下文的唯一可传输描述，GroupConfig.context 保存 item/value/name/disabled/optionType/block/inForm/owner，Radio 成员携带本次渲染使用的父声明。internal/radiocontext 维护唯一标量存储与有限安全数值准入，普通 value codec 的 NaN/Infinity/大数能力不被全局削弱。Go Region 的 LayoutContext.radio 经请求准入再按目标恢复，空 capsule 显式清除旧 owner；闭包、DOM 和组件实例不序列化。浏览器 getter registry 仅引用既有 Group.current，收集请求时读取最新值，不增加值仓库。

Region 提交前 Runtime.validate 的 parentOf 把 detached fragment 根边映射到真实目标，成员沿这一计划祖先链确认最近的 Group；不使用 document ID 猜测 owner。成员父声明的静态字段与真实 Group 比较，value 允许在请求期间改变并由当前 controller 决定。插入新成员之前，存活 Group 的 prepareChange 按最终模型预览/当前本地值归一待插入 input 的 checked/defaultChecked，避免旧 SSR checked 属性经浏览器同 name 互斥取消存活成员；失败按原先属性/checked/defaultChecked恢复新增调用者节点，再由外层事务在所有逻辑与模型通知结束后批次恢复原生 DOM 与独立 tracker；不把原生 reset 后的 DOM/事件元数据差异同步成一个值，重复 mount 跳过已注册成员。组值、Form 模型、成员注册、样式和焦点仍沿既有原子事务及回滚。复杂 Form 的 undefined store 与单独 defaultValue 显示分支尚未映射到 Go 的显式单 owner API，须如实保留，不静默建立第二值来源。


Radio 的原生 checked/checked 属性与 tracker 通过 Mounted.native 独立快照，允许与逻辑值在 HTML form.reset 后分歧。Runtime.checkpointNative 是唯一事务级入口：在 Region、mount/destroy、声明式动作和 owned 转换开始前捕获原 DOM，失败时完成所有节点逻辑恢复、模型通知、owned 回滚和焦点恢复后，最后批次还原原生状态。不能逐节点逻辑更新后立刻回放原生值，否则后续同 name 成员或 Bind 订阅会再次互斥覆盖。成功替换不重放旧 DOM，继续按当前 owner；不增加业务值仓库或使用私有 DOM 身份猜测。

Form 字段 reset 的新 DOM 克隆移除 data-antgo-wave 临时效果后代，再走正常 mount；原 owner 销毁仍负责活动效果/timer/nonce 样式清理。不能把正在播放的 Wave span 作为子内容克隆回来，也不把放宽等待时间当作孤儿效果修复。原 DOM 与回滚原节点不做该克隆裁剪。

## Spin

Spin 通过既有模型驱动显示，延迟与自动百分比只存显示状态，不建立业务 store。SSR 对非零 delay 先隐藏，客户端等待可取消；自动进度沿固定200ms阶梯，native圆环SSR不输出、CSR非零后创建并在后续0保留。普通children持续挂载；有限indicator只准备一次，进入可见态才由owned生命周期挂载，隐藏销毁；事务失败恢复原始DOM/控件状态、回调发布、焦点和原生快照。公开/owned mount另以事务内DOM checkpoint还调用方原Node引用、结构、文本、属性、普通输入IDL值/选择/选区与滚动；业务模型仍由原store负责，registered Radio tracker仍在最终native批次恢复。FileList字节由上传控件持有，不在此读取。全屏不创建portal。

根/局部config.SpinConfig整体替换，注册native-root默认指示器保持请求隔离；三层选择与 App 默认按下述唯一实现约定处理。Go语义resolver只为spinning两态预求值，连续percent不伪造任意Go闭包重执行；声明样式与已注册/本地原生根用法见README。原生ARIA覆盖不作内部可见性的authority。共享NativeAttributes将ARIA/data布尔值编码为字符串，保留显式false，不使用HTML布尔属性省略语法。主题contentHeight保留上游token但不额外消费为高度限制。主题scope校验对全部已实现域独立比较原生准备器，另外保留历史六域fixture，不删新增actual域或改旧期待过检。


Spin 默认指示器由局部 Props、有效 Provider 对象、独立 App 默认按 nullish 顺序选择；非 nullish 标量截断低层并使用内置 Looper，合法空元素不生成加载点。Provider 的 IndicatorNode / EmptyIndicator 与原 Indicator Ref 互斥，由 configuration.SpinChoice 统一归一；原 Ref-only 字段保留源码与 wire 兼容至 Spin 完整 API 收敛，任何未来移除须另行提供公共版本迁移。App Options 的 SpinIndicator / EmptySpinIndicator 在 New 校验、不可变保存；Prepare 与 EventHandler 都无条件写当前 App 私有默认上下文（包括零值），不放入 ConfigSpec、客户端展示上下文或进程全局表。被选择的 Ref 再按当前 Contents 校验 Root 能力。原调用 Props.Indicator / EmptyIndicator 不被默认选择改写；内容、percent、样式和生命周期沿 Spin 唯一实现。Go 有限内容 SSR 预准备与原生隐藏时不调用 React 工厂仍是明确映射，真正 HTTP 懒生成和任意连续 Go 内容仍未实现。


## Badge / Ribbon

两种结构由 components/badge 的同一资源与运行时管理，Ribbon 复用 Badge token 域。Badge 的普通 Style 随独立 status 分支移动至 root，否则进入 indicator；自定义 Count 的原生根仅合并 offset、Provider/局部普通样式与 CountStyle，保留原元素最后覆盖，不强加 sup 语义。Ribbon 普通 Style / Class 作用于 indicator；包装层 Ref、ID / Attrs / Events 为 Go 明确扩展。组件前缀与根 Ant 前缀分别保留，Ribbon 与 ScrollNumber 的原生别名前缀样式失配沿固定源码保留，不擅自改为全别名样式。

Count / Text 的 Binding 只接受 scalar / nullable / optional 模型并保留存在性，继续使用共享模型 store。有限 Dot / ShowZero 语义状态在 SSR 枚举；连续 scalar 绑定与 Go resolver 互斥。数字右侧位置身份、离场前 count/title/dot 缓存和剩余计时仅为展示状态，需随 Region/回滚恢复，正文控件不因计数变化替换。Count 的 Go 内容使用单原生根入口或明确空 Fragment；非空 opaque View / 普通 Ref 在 Go 报错，不能 SSR 成功而 boot 失败。任意 React 多根、连续 Go 内容和真正 HTTP 懒生成仍是未完成范围。


## 浮层所有权与 Tooltip

Tooltip、Dropdown、Menu 和日期控件在捕获阶段监听滚动，按当前物理祖先判断是否重新定位。触发器挂载后才出现的滚动容器也能生效。嵌套菜单的标题可能仍在模板内，按已挂载的菜单根节点选择文档及 ShadowRoot。时间列自身滚动不触发弹层对齐。实际定位时仍读取裁剪祖先，临时测量盒使用独立类名和带 nonce 的样式。

浮层的 DOM 容器和逻辑归属分开：默认 body portal 使用专属 holder，运行时登记 holder 到原组件控制根的逻辑父链；这些关系由同一 Runtime 管理，不能用任意 HTML 属性冒充。Region 捕获、销毁、事件请求归属与 Radio 上下文沿该父链，浮层内不另建 Runtime 或模型 store。定位样式使用带 nonce 的受管 stylesheet，不写 inline style。

Tooltip 的触发器通过 RenderTrigger 显式转发属性到一个原生根；不透明 Go/templ 子内容使用 span 包装，不解析 HTML 猜测 React 克隆语义。Go View / PrepareTitle 在 SSR 准备一次，打开时挂载有限内容；连续字符串由 BindTitle 表达。关闭缓存、离场销毁、延迟和 Escape/IME 栈属于组件生命周期，失败事务恢复状态、节点、样式、子控件、焦点与全局事件所有权。UniqueProvider 通过同一 Tooltip 资源中的惰性 template 标记拥有共享浮层的逻辑寿命；成员控制器只提出请求，交接保留一份物理容器。真正 HTTP 懒生成与连续任意内容工厂不能用该有限准备路径冒充。

Tooltip 保留原始打开状态，空标题只遮罩非受控显示；空标题期间的交互可以清除打开意图。Unique 组的展示状态与成员模型独立：外层入场期间只保存最后一次请求的成员与标题快照，入场结束后交接，隐藏清除待显示项；内部内容 fade 不推进外层队列。组内共用可取消的展示延迟。ConfigProvider 只有本层显式 Tooltip.Unique=true 才建立新组；主题变化、空 Tooltip 默认对象与 Unique=false 沿用外层逻辑组。显式 UniqueProvider.Disabled 是 Go 扩展，清除该内容树的共享组。

协议 v49 的 Region 展示上下文分别携带逻辑 Tooltip 组及 Provider 位置的有限 theme/grid/layout/sider/radio 上下文，不从 themeID 或任意 HTML 属性推断。标题在 Provider 上下文准备并保持当前 Unique origin，继续清除 Compact/FormItem status。popup 的配置描述、语义、CSS 命名空间和有限定位/动画参数属于打开请求快照；成员的绑定、交互与回调仍使用实际控制器。已注册的捕获主题 surface 可以晚于变量表退出；Themes 按组件前缀与实际 CSSvar 命名空间登记活成员。最后一个成员退出时，受管 surface 停止匹配同一 CSS authority 的组件变量规则，Provider 全局变量继续自然级联；整个命名空间退出时清除失效变量，不保留旧 scope 或借根主题补值。默认 z-index 来自组件变量，显式 z-index 才属于请求值。

运行时只向被移除实例调用 prepareRemoval，让当前展示和待显示参数在普通销毁前由存活 Provider 持有；零成员不等于 Provider 退出。原有 prepareChange 仍只通知幸存实例。队列与最后一次打开 getter 按实例身份归属；同 ID/key 成员在一次 Region 替换中保留身份，退出后另次重加则建立新实例，关闭的新实例不接管旧请求。几何 selector、popup 语义与展示样式使用实例私有所有者，物理 portal 交接时一起重绑；退出触发器的原样式正常卸载。Provider 同身份替换沿 flat owned map 恢复子实例，reset 清除旧展示。交接提交前失败时按实例恢复节点、队列、草稿和样式；publication undo 全部完成后恢复样式顺序。旧展示的最终清理随 publication 成功后执行，清理错误全尝试后显式报告。

Unique popup 不安装普通 Tooltip 的 hover enter/leave 续显事件。退出成员保留最后的 raw open getter；Escape 仍通过存活 Provider 的既有事件事务调用原回调，Bind 继续写入同一 Models store，但不重新渲染退出成员或关闭旧展示。Models 不按 Region 成员退出删除值；不为该路径另建保活 store。Provider 退出时沿原生命周期清理展示和请求。

Region 请求同时声明父/子目标时可能带入父片段将重建的旧主题；configuration 仅允许替换恢复的、归当前实际渲染 Region 链所有的 scope，保留同一 style ID 预留；本响应已创建或其他归属的 scope 仍拒绝重名。

浮层测量沿固定 useAlign / isVisible 的 HTML 目标门禁：有 offsetParent 或非零 bounding rect 才更新定位；不可见/已退出目标保留既有几何声明，坐标目标继续测量。Unique 交接随同物理 portal 传递并重绑定既有几何 selector，避免待显示成员退出后把共享位置重置为初始值；不另存一份 lastRect。

## Progress 几何、内容与主题

Progress 的布局、百分比/ARIA、分段和圆环路径只在 `internal/schema/theme/source/components/progress.ts` 维护，通过已有主题程序生成给 Go interpreter 与浏览器共用。Go 输入归一和严格 CSP 渲染不另写几何公式；颜色 stop 以有序 Gradient 保留圆形插入顺序，线条单独排序。StringNumericLiteral 和 gradient parseFloat 沿 themeengine 的明确 ECMAScript 算子，不用 ParseFloat 近似 Number。

Progress.Format / Rounding / 语义 Go callback 仅在实际 Go SSR 或 Region 渲染执行；本地 Bind / Success.Bind 与这些回调组合明确拒绝，不能以初值输出冒充动态同步函数。本地 FormatTemplate 和 RoundingMode 是显式声明规则，数值模型仍只有 Models 一个来源。ShowInfo=false 不执行 Format，children 不渲染。Provider.Progress 整体替换，ComponentSize 不参与尺寸。ARIA 读取未 clamp 的原始百分比；绘制和 Format 参数分别 clamp 总量/成功量。

小圆环使用既有 Tooltip 和 UniqueProvider；indicator 是独立语义样式 owner，按实际 title context 记录 theme，避免 Progress 卸载后租用提示丢失样式。它不参与 Progress token hook。默认 Tooltip 首次打开准备受管子内容，关闭保留，实例销毁释放；Unique 租约沿 Tooltip 权威生命周期。Circle 同身份恢复仅在形状路径数量、kind 和 gradient topology 相容时携带旧 paint，不能把 Line / steps 几何套给新圆环。


## Popover 双槽与共享弹层

Popover 通过 internal/popupfamily 的封闭适配复用 Tooltip 唯一控制器和 renderer，不新增开关、浮层或请求状态仓库；共享准入成功后才执行自身语义与 Go 内容函数。Provider.Popover 为独立整体对象，不读取 Provider.Tooltip 专属默认，仍继承全局 prefix / direction / popup container。语义归一补 placement=top、trigger、delays 与 overlayStyle 空对象，不把解析后的 open 写入原始 Props。root 合并顺序为 Provider semantic → Provider Style → local semantic → OverlayStyle，CSS 属性槽位保留覆盖前的位置，不能重排 shorthand/longhand。

Title / Content 使用 content.Node 的逻辑 Renderable：true、0、空片段和 opaque View 保留包装；null、false、空字符串省略。显式或 defaultOpen 打开的空卡片保留空容器，内容为空时 inner Tooltip 的关闭建议不写回外层模型、不发 onOpenChange。RenderTitle / RenderContent 仅在真实 Go 渲染执行；本地双字符串绑定用 Models 单一来源，Go/TS 一致拒绝 missing/null/nullable codec。仅改变一个字符串槽时保持另一静态受管槽的 DOM 身份。本地槽绑定与任意 Go semantic callback 互斥；同槽内容 owner 互斥，不同槽可组合静态 Go 内容函数与本地字符串绑定。

普通 Popover 默认不加入 UniqueProvider，显式 Unique 才借用其现有请求/租约生命周期与 Provider title context。普通卡片内容用实际调用位置 context 并清除 Form/Compact 状态；Tooltip/Popover 的 inert title source 在 Scope.DeferStyles 中准备，Go内容仍执行一次、ID/model/resource仍校验并声明，实例样式、首用数值profile和token诊断只在实际激活时发布；debug Panel 独立路径仅消费主题与局部 container/title/content semantic，普通 Style 同时落 root/container，始终保留 arrow，不以它替代公开交互入口。Popover geometry 使用全局 sizePopupArrow / borderRadius / marginXXS，组件 LG token 仅用于对应样式预设；两者不混用。结构/箭头样式分别只有一个权威来源。

## Avatar / Group

Avatar 尺寸派生只在 `internal/schema/theme/source/components/avatar.ts` 维护；十二个 token、数值/响应式样式由同一生成规则服务 Go 与浏览器。Group 的 size / shape 保存在有限 AvatarContext，并随 Region / UniqueProvider origin 恢复，不读取任意 DOM 属性推测上下文。Avatar 普通 span 不强加方向，Group 只附加 RTL 类；Provider.Avatar 仅 Class / Style 且整体覆盖。

Group 按显式逻辑项计数；Go variadic 子项计一项，templ 的 New / Child / Value / Fragment 在 collector 中登记后实际渲染一次。Fragment 参数与 templ slot 先清除继承 children 再分别消费，不能把同一 slot 传给每个参数。隐藏成员复用 Popover inert source 的 DeferStyles 与受管内容生命周期；溢出 Avatar 原生 span 直接承接触发属性，样式通过既有 motion-avatar owner 避开 Popover trigger owner，不能另造触发 wrapper 或可见性仓库。

图片 Src 使用共享 lexical image profile，Avatar 显式允许 SVG data，其他消费者默认 raster 合同不变。空 Alt / CrossOrigin / SrcSet 保留 presence。失败分支的 finite Go 内容预备一次，实际挂载时才发布样式与 prop 诊断；Scope.DeferStyles 下仍返回完整 warning descriptor，Go collector 不提前发布该隐藏分支；本地切换复用 Models batch、Events publication、owned-tree/native/focus/style 回滚。OnError 只通知，严格返回 false 的原生行为通过 PreserveImageOnError / PreserveImageWhen 声明；Bind 字符串必须 present 且 non-null，禁止用空串 fallback 掩盖错误 codec。文字只用自己的 ResizeObserver，保留 gap/源变化与 Region 同身份恢复的原生 scale 规则。Avatar 与 Group 的 snapshot 显式区分 kind，同 ID 跨 kind 切换建立新变体状态，不把 Group 的快照交给 Avatar 缩放恢复。静态 icon / 非 URL image 类不在模型或 ResizeObserver 重绘时重复写入，避免覆盖 Popover 临时 openClass；实际 URL 失败/恢复仍由 Avatar 更新 image 类。

## Card / Grid / Meta

Card 的十三个组件 token 在 `internal/schema/theme/source/components/card.ts` 唯一维护，header 字体与高度四项保留 number|string。结构规则同源于 `internal/schema/cardstyles/rules.json`；复合根选择器仅中和第一个组件锚点，后续条件类保留 specificity，避免 small + contain-tabs 的后置覆盖被 div 类型选择器反压；只有 Card 根安装 hook，独立 Grid / Meta 不自行安装 Card 样式或变量域，后代沿固定上游 class 选择器呈现。Actions 不过滤 null / bool 槽位，按原切片长度均分；nonce 语义样式管理每个 li 的宽度。客户端先校验本 Card 直接拥有的操作容器、li 数量、连续索引与 owner，再按实际节点建立部位；不以描述中的 actionCount 驱动分配，也不引入任意业务数量上限。

Card 按逻辑项决定 body 与 contain-grid；显式 Fragment 展平，Grid 直接声明才构成网格，opaque 包装后的 Grid 不穿透。templ 用 New / Grid / Meta / Child / Value / Fragment 声明结构，不解析 HTML 或二次执行业务内容。loading 先保留逻辑网格身份，再只以真正 Skeleton(active/title=false/paragraph=4)替换正文；隐藏正文不执行，header / cover / actions 正常执行。

Card 与 CardMeta Provider 对象独立且整体替换。Card callback 收到原始 Props 加有效 size/variant，Meta callback 保留 raw Props；Provider 与局部函数各取独立快照。HeadStyle / BodyStyle 低于对应语义样式，普通 Style 最后覆盖 root；有序属性合并复用 OrderedStyle。Card 与 Input 共用显式 Variant → Bordered=false → 最近 Form 的原始 Variant → 对应组件默认 Variant → 全局 Variant → outlined 链路。Bordered=true 不阻止继承；Card 显式与 Card Provider 仅接受 outlined/borderless，Form/global 的四种有效值进入 Card callback，除 borderless 外均保留边框。size 沿既有 Go ComponentSize 的 middle 默认归一，原生省略 undefined 不作等价声明。

Card 的六项标签 API 组合公开 Tabs，不持有第二份标签状态。TabList 的 nil 不渲染、非 nil 空切片保留头但无 contain-tabs；TabItem.Label 非零值优先于旧 Tab，HasLabel 显式保留零 Node 的 undefined presence。Card 显式 ActiveTabKey 覆盖 TabProps 的静态或绑定 activeKey，否则保留该受控入口，并以 Card 默认值回落子默认值；Card default 的 null 沿 nullish 规则回落。TabList、导航 Class 与 TabBarExtraContent 最后覆盖子参数，额外内容缺省也覆盖。切换时先调用 TabProps.OnChange，再调用 Card.OnTabChange，二者收到相同的实际 key；其他 Tabs 参数透传，size 默认 Card small→small、其他→large，子显式 size 优先。TabBarExtraContent 只接受 content.Node / tabs.Extra。内层 ID 与 Ref 均未指定时由 Card 实际 ID 加 -tabs，Region 沿同一 Runtime 保留身份。嵌套 TabProps 克隆复用 tabs.Props.Clone 的唯一实现；loading 只替 Card 正文，导航保持挂载。

Tabs 通过唯一 Runtime 管理 key 切换、有限预备面板、访问缓存与 More portal；ActiveKey / DefaultActiveKey 区分受控与初始化，BindActiveKey 使用既有字符串 Models。受控展示与内部初值/当前值分开保存；协议保留 default/first 的 initialKey 和 initialPresent，初次受控挂载也不能以展示值覆盖初值。点击始终更新内部值，受控属性变化按实际值同步，解除控制恢复内部值。缺 key 的回退仅随可见 key、原生 joined item keys 或索引依赖变化执行，不因同值重绘抹掉提议；内部值、索引与 effect 依赖纳入同一 project/snapshot/restore 和事务回滚，不属于第二份 Card 状态。键盘导航与选择分开，可编辑项只通知业务更新 Items。触摸拖动导航后按释放速度继续滚动，再次触摸时立即停止。切换标签时，面板在离场动画结束后才按 DestroyOnHidden 卸载。ForceRender 保留隐藏面板，全局显式 false 的 DestroyOnHidden 覆盖单项 true。Go 内容一次有限预备不等于远程懒执行；受管理 Label 的 More 内容声明独立 MenuLabel 身份。IndicatorScale 是显式浏览器长度规则，RenderTabBar 是 SSR/Region 包装，不能把任意 Go 函数当持续浏览器回调。Provider.Tabs 默认对象整体替换，图标使用有限标量或注册内容引用；结构 CSS 与 26 token 以 schema 为唯一源，动态几何复用 nonce、既有 portal/主题捕获与事务。Card 复用此实现；后续组合也不建立第二份标签状态。

## 有序声明与数值精度

Affix、Divider、Button（含 Search 标准/克隆按钮）、TextArea 与 Grid 的普通/语义样式共享已验证的有序规则计划。原始字符串和 order 是恢复、去重与所有权核对的来源；不能根据 CSSOM 序列化文本相同判定数值相同。SSR 保留原始有效声明，CSR 在自己的 nonce stylesheet 中按顺序 setProperty，保留空值清除和实际数值精度；不序列化 cssText 后重新解析。

样式节点 textContent 保留源描述，实际 CSSOM 可因空值清除而不同。静态挂载与 TextArea 可变写入都从同一计划安装；可变写入比较原始计划，修改前使旧安装签名失效，失败恢复必须重装旧计划。已有节点的 ID/owner/head/nonce 在写入前核验，句柄绑定实际节点，不能跨卸载重用同 ID 后写入新 owner；安装失败清理本次样式并抛错。恢复 head 顺序只移动位置确有差异的节点；移动有序样式后由其当前原始计划重建 CSSOM，保留有意的空规则表，销毁同步解除计划归属。普通文本 CSS、共享结构规则与 motion 几何继续使用各自既有路径。

## Affix 与滚动目标

`container.Ref` 为不可变可序列化声明，零值继承，Window 显式覆盖父容器，Element 每次按 ID 查找当前 HTMLElement，None 是原生 null。ID 沿既有原生 ID 约束；元素缺失可返回 null，不回落 window，现存非 HTMLElement 明确报错。TargetContainer 与局部 Affix.Target 共用编码和双端校验；候选预校验只检查描述，不在尚未提交时误读旧 DOM 目标。全局 ShadowRoot 等其它容器能力仍按完整配置范围推进。

Affix 的 outer 为文档占位根，Class/Provider.Affix.Class 与按 Provider→local 合并的普通 Style 在此；fixed inner 只在固定时拥有 RootClass/prefix/hash/CSSVar 类，并插入 aria-hidden 占位节点。Offset 按固定上游的 rect Math.round 比较、保留原 offset 小数，top 优先；null/全零矩形保持旧几何和 lastAffix。事件只绑定实际 target，强制与lazy测量各用独立RAF，RO/Ref触发强制；卸载释放监听、RO、RAF、计时器及所属样式，测量后的布局状态与 passive cleanup 分开提交，各代 forced/lazy RAF 保留创建时的渲染状态，cleanup 取消前代任务并重新绑定监听，保留原生首次滚动可能重复 true 的通知；pending paint、effect 代际、MessageChannel 任务与 RAF 顺序一同快照/恢复并在销毁时取消，回调仍沿事务成功发布。UpdatePosition 是类型化本地命令，不向 Go 暴露 DOM 对象。

单边固定且未声明 Class、RootClass 或 Style 时，Affix 在 SSR 保留一层滚动容器内的定位节点。窗口或最近的纵向滚动容器支持原生 sticky 时，浏览器在滚动帧内完成贴边和释放，外层始终留在原位供测量。偏移从目标边框外缘计算，容器内边距与边框宽度只在转换 sticky 坐标时扣除。固定状态、OnChange、UpdatePosition 和 Region 快照仍使用原测量流程。双边偏移、负偏移、自定义布局、横向溢出或中间存在其他滚动容器时，沿用原 fixed 定位。

Affix 公共结构只重置 fontFamily/fontSize/boxSizing，不重置 margin/padding/color/lineHeight。普通 descendants 避开全局 box reset，内部组件继续使用自己的 reset；同 prefix 后代由结构规则重置。全局变量预存在时，以仅在 active fixed inner 声明的命名空间内部 font/z-index aliases 模拟原生 CSSVar 绑定边界，aliases 继续通过 var 延迟读取真实 token，不能缓存 computed 值或在 outer 放置 fallback。Affix 与 Divider 的结构模板由同一个 Go/TS 展开入口处理，原 Divider ID/字节合同保留；zeroRuntime 的结构资源显式加载，初次模式随实例快照保持，动态几何不依赖结构 hook。

Button 的派生颜色/variant 变量及 shared Compact 规则源中的引用使用固定上游的 `--ant-btn-*` 别名（随既有命名空间转换），尺寸与单图标字号直接引用对应 token，不另暴露替代 `--btn-*`。Checkbox wrapper 以原生 static 定位和零宽 NBSP 伪元素参与 baseline；方向通过组件元数据对应的 CSS 设置，不用额外 dir 属性引入 unicode-bidi 隔离。

## 候选浮层与裁剪区域

`config.Props.PopupOverflow` 支持 `viewport` 和 `scroll`。Select、AutoComplete、TreeSelect、Cascader 的内置定位继承该值，显式定位规则优先。AutoComplete 与 Mentions 的 `PopupRender` 接收带 Owner 的真实候选列表，返回值可以包含一次 `Origin` 或完全替换列表。包装后的列表继续处理键盘和选择，替换内容自行负责交互。弹层内容不占用外部命名字段。

## Select 展示与标签收纳

Cascader 通过私有 BaseSelect 父接口复用实际 Select 输入、标签收纳、焦点和浮层；路径状态、级联、搜索及键盘规则由同一固定源程序提供给 Go SSR 与浏览器。父接口传展示值和原始空结果存在性，非受控 open 仍由真实 BaseSelect 持有，不能另建值模型或浮层控制器。Form 仅由父组件认领一次路径，子 Select 不再认领字段；独立 Panel 不创建 Select 输入。富内容按物理角色预备，连续变化的 Go 渲染使用显式版本 Renderer。失败回滚恢复原 DOM、行映射、owned 子实例、Region 和焦点；正确位置的行保持连接。主题允许同一实际节点分别登记 Select 与 Cascader 变量域，清理只释放自身登记。

TreeSelect 沿同一 BaseSelect 接口接入真实 Tree，值、搜索、勾选和 OptionList 状态共用固定源规则；Tree 的展开、虚拟窗口及滚动仍由实际 Tree 持有。搜索过滤的源节点保留有限 Go 内容，只有实际可见行执行渲染规则；空态恢复同时维护 Tree 根及其相邻源模板。Region 在 BaseSelect 重建浮层后恢复整个浮层内的子实例。Renderer 内部状态已有无损 JSON 标记，按该 JSON 表示传输并由原 readState 校验，不能重复套业务 ComputedValue 编码。

TreeSelect.PopupContainer 通过 BaseSelect 指定实例浮层容器，未指定时沿用共享配置。TreeSelect 的 Renderer 查询可以与浮层内的输入回调并行。替换 Region 前，先等待目标逻辑子树中已经发出的业务变更请求结束，包括挂在 portal 中的控件。等待期间新查询仍可取消旧查询，提交前重新核对请求和 Region 版本。其他区域的请求不阻塞本次替换。

Tree 通过 Region 替换根节点时，保留已展开和选中的业务状态。新实例应使用返回的子节点，不能恢复旧实例的加载标记或空分支动画。仅当前实例的事务回滚可以恢复这两项临时状态。

Tree 私有 parent 使用明确的来源身份：原 TreeSelect 帧必须携带实际 Source 与 State 并核对 treeRoot/baseRoot；Table 筛选帧使用 kind=table-filter，不携带 TreeSelect Source/State，SemanticOwner 指向实际 Tree 根。Table 只提供原 FilterDropdown 的 Tree props、过滤匹配与事件，Tree 自己管理展开、键盘与虚拟状态，并保留 Tree 的 token、结构样式和消费者身份。实际 popup 子控件挂载前先登记这些父能力，销毁和回滚沿 owned 生命周期清理。

`TokenSeparators` 接受原有 `[]string` 或 Value scope 的同步 `expr.Expression`，例如 `expr.Call("split", expr.Value(), expr.Literal(","))`。Go 只校验并编码表达式，不在 SSR 调用输入规则；浏览器沿现有表达式求值器同步执行，不发 HTTP。函数模式遵循固定 rc-select 的非数组、空数组、仅原输入一项不分词规则，完整求值后先按 MaxCount 截断，再走既有选项过滤与去重；不自动 trim 或删除空字符串。IME 与满 MaxCount 在求值前短路，粘贴保留 CR/LF，表达式错误沿现有 Select 事务回滚。数组项须为字符串；该入口沿现有 DSL 能力，不接受任意 Go 回调或 JavaScript 代码。旧数组配置继续使用，读取 Props 字段的代码按其实际类型断言。

Select 的图标、前后内容、空结果和静态收纳内容使用 `content.Node` 保留未指定、null、布尔、数字和元素存在性。固定槽位沿既有 prepared owned-tree 准备和挂载，不把 Go 函数序列化；重复位置使用不含 ID 的内容，重复活跃身份明确报错。默认空结果使用当前配置下的 Empty.Simple。选项 `Style` 的 nil 与非 nil 空 map 保持区别：空 map 也生成原生单选 value 包装。普通选项样式覆盖语义部位样式；portal 内语义部位用同一实例的受管样式明确定位，不依赖已脱离的 DOM 祖先。

`MaxTagCount` 的数字切片及 `Responsive` 测量沿锁定 rc-overflow；响应式 SSR 尚无容器宽度时保留原生初始结构，挂载后按真实宽度测量，不预先挂载所有标签。`MaxTagTextLength` 使用 UTF-16 长度和切片；SSR 经 UTF-8 传输时孤立代理项编码为替代字符，客户端恢复 JS 切片结果。`PopupMatchSelectWidth` 接受 bool 或数字，只有 false 关闭虚拟行为，数字零仍保留虚拟行为。有限内容策略不能代替远程/新虚拟窗口 Go 内容、持续 render 回调或 Select 全部组合的完整验收。

Select 的值声明区分实际存储 codec 与消费方 OnChange codec。Bind/Form 从原始模型路径读取值及存在性，显式 null 不替换成默认项；`value.Value` 通过共享逻辑值/存储值转换保留 undefined、null、负零和数组形状。普通 Go 可空单值、labelled DTO、切片及其指针按各自 codec 校验，不能以 fallback 吞掉类型错误。

`NewRenderer` 使用稳定 Ref、不可变来源 Version 与显式注册的 HTTP handler，支持 Option、Label、Tag、Popup 和 MaxTagPlaceholder Go 回调。初始关闭时不执行窗口/Popup 回调，初始展示仅渲染实际需要的选中与收纳位置；后续窗口、搜索、选择或 Refresh 通过统一 Events 请求所需来源。window/selection/popup 的私有 Region bank 只管理已有运行时中的投影与归属，资源、模型、主题、取消、版本和发布仍由原事务维护。离场期间保留实际菜单及其展平来源查询，窗口请求使用该查询，完全隐藏后取消窗口任务；selection 查询始终为空。等待新输入时旧 Go 树停放在其隐藏来源，不能当作新内容显示；失败不自动重试，显式 Refresh 重新请求。

`Placeholder` 在入口严格接受 nil、原字符串或 content.Node，统一进入 presentation/prepared 内容管线；字符串调用保持兼容，不再另存 data 属性文本来源。占位内容按实际位置发布样式，Go 内容每个 SSR 来源渲染一次，普通占位插槽不受选项 PrepareContent 的非虚拟限制。single 搜索只隐藏并保留子实例；值替代占位或 multiple 搜索移除占位时卸载子实例，再出现从预备来源重新挂载，非受控草稿不能从旧 DOM 复活。持久状态沿外层 Bind。首次挂载保留 SSR 已输出的默认下箭头；没有 active source 且没有子节点的私有插槽不进入旧内容销毁事务，已有 source 即使物理为空也沿原生命周期清理。OptionRenderInfo.GroupOption 只标记可信来源中的直接分组叶项，Index 仍包含组标题位置；group header 不调用 Option renderer，synthetic tag 为 false，原始 Option 业务字段保持原样。

默认 popup motion 沿锁定 CSSMotion 的 appear/enter/leave 与两 RAF 步进，实际节点的 animationend/transitionend 结束活动状态，不增加 deadline。逻辑关闭与离场存在性分别保留；完全隐藏后的 Ref 滚动不启动新任务。普通对齐在 motion 期间暂停，prepare 与实际结束使用未缩放的表面测量；目标宽度仅在 prepare 与真实尺寸通知时更新；observer 沿原生 floor(BCR) 与 offset 尺寸去重，逻辑关闭停止观察并保留缓存和 frontier。延迟回调与 frontier 随同一实例快照和失败回滚恢复。定位、arrow 与实际翻转 placement 由同一展示快照保留，motion 步进不改回配置方向；逻辑关闭立即清除 flip cache，离场坐标仍保留。motion 名称读取 ConfigProvider 的根 prefix，独立于 Select 的组件 prefix，结构规则与样式身份使用同一来源。keyframe 标识保留原生名称，并仅在实际启用 hash 时附加该 hash 前缀；Go 与浏览器沿同一可信模板单次展开。稳定 Region 快照保留上述定位、motion 阶段、实际动画时钟、待完成滚动及仍存在的 placeholder 原生滚动位置；新受控声明与模型优先。失败恢复先还原 DOM 和展示 CSS，再恢复时钟，owner 销毁取消帧与监听器。

Select 根 width 的同身份 Region 投影在首次测量前恢复原生端点、时钟和反向缩短系数，再释放临时声明，使当前输入与实际 CSS 决定下一过渡。声明端点与插值模型分别保存；同页私有 KeyframeEffect 是模型权威，JSON 不替代原生模型。width 的 px、百分比及 calc/min/clamp 候选须经浏览器原生等值验证，不能用布局像素或序列化近似替换；无法精确恢复时明确拒绝。width change 仅在本次操作内保留操作前的作者候选，仍逐项执行原生验证，不积累历史。读取声明的临时 target 边界仅作样式查询，不触发布局或改变滚动位置。同步 width retarget 在实际样式 flush 内临时隔离旧过渡的 timeline，并在 finally 还原；该边界仅用于 width，不改变既有 scalar transition 路径。Themes 在实际 CSS/class 写入前进入存活实例的 native.change。同 Node 的 native 保存点仅保存实际 width 过渡；无过渡时由原 DOM/CSS 恢复静态声明，不重复证明静态端点。native 保存点绑定实际 Node，不按 ID 或 JSON 副本迁移；Region 换树继续使用完整展示快照。失败恢复先完成模型、DOM、publication undo、样式顺序及焦点重放，再同步恢复 native 状态；清理失败全部尝试并聚合报告。

普通 Select 在同身份 Region 换根时保留草稿与输入状态，已逻辑关闭的旧浮层随旧根释放。原根回滚以及 Pagination、Table 等父组件托管的 Select 沿既有快照恢复闭态列表与展示缓存。

Popup 的 Origin 表示同一个菜单，只可输出一次，也可省略。真实 Origin 的主题/layout 元数据传给窗口 bank，Go 子控件继承实际 Provider；投影与回滚抑制同步 focusout 引发的半完成重绘。同菜单重新挂接时保存其实际原生滚动状态，恢复产生的事件不冒充用户滚动。稳定父 Region 的 Go 子实例沿原快照与 Key 恢复；尚未返回的 owned child 焦点使用短期 identity/selection 书签，实际挂载并恢复后沿共享 focus 规则处理。新的 focus/pointer/key 意图优先，目标缺失或所有者销毁时终止，不维护第二份模型状态。

`RenderLabel.Kind()` 沿 content.Node 分类，`Value()` 提供精确 JS 标量/数组；Go 元素不能伪装成可序列化值。`Content()` 保留可信 Go 内容能力，孤立 UTF-16 项经带 owner 的临时文本载体传输，客户端挂载、测量前恢复原 Text node 并移除载体。SSR 的 Goja 输入只解析 JSON 数据，以原生 JS 容器和 UTF-16 字符串构建对象，保留 own __proto__、重复键和数值语义，不执行调用方 JavaScript。

Select 的命名 focus/blur/inputKeyDown 与根 DOMEvents 按各自真实原生边界取完整快照；键盘输入阶段先于 BaseSelect 根阶段，停止传播后在 SDK 的最后边界收尾。 独立 Go 子 Select 的内部键盘处理以原事件路径的最近 Select 所有者为界；公开根 DOMEvents 仍观察实际冒泡。框架恢复焦点的通知过滤只由组件在绑定处选择，通用 DOMEvents 保留 Input 等组件的真实成功恢复事件。Active 的 effect 通知等待同一原生事件冒泡结束，同任务键盘操作按原生批次合并。Clear 在 click 清空，mousedown 的原生标志仍可被根观察；点击目标保留至冒泡完成后卸载，坐标由浏览器读取。PopupScroll 使用实际 holder 的事件、位置与尺寸。

Select 的标准 Provider 默认对象整体继承或替换，组件的显式 false/null 图标保留各自存在性；Provider suffix 只替代关闭态的默认 Down 分支，不覆盖加载/搜索分支。语义 callback 只解析 variant/status/disabled/size，其余保留原始 Go Props；有限状态样式由同一计划提供给 SSR 和浏览器。Form 反馈沿既有状态入口，后缀替换通过同一 prepared owned-tree 保留反馈节点；空反馈停放在根下预备位置，显示前移回后缀，箭头替换不卸载或移动反馈；Compact 尺寸在组件与全局尺寸之间解析。Ref 只登记当前实例方法；命令在 commit 查找真实输入所有者并使用原生命周期快照恢复，不新增值或滚动状态仓库。其它完整 API 与组合仍按覆盖表接续，已接入的动态 Go 策略不代替完整组件验收。

Select 的 `ShowSearch` 接受 bool、旧 `option.Value[bool]` 或 `SearchConfig`；空对象也启用搜索。Provider 的 showSearch 先按整对象选择，再由对象中已指定的六个搜索字段逐项覆盖旧顶层声明；`OptionFilterProp` 的 nil/空切片区分继承与显式清空。SearchIcon 的局部→Provider fallback 独立于搜索对象选择，局部 bool 不阻止 Provider 图标。`FilterOption` 接受 bool 或 `expr.Expression`，`FilterSort` 使用表达式；Value 参数分别为 `{inputValue, option}` 和 `{optionA, optionB, searchValue}`。过滤结果按 Boolean 转换，排序必须返回数值，NaN 和 ±0 沿原生稳定相等语义；表达式不执行 HTTP。选项搜索、tags 补项和 SSR 选择准备由共享 TypeScript 数据链统一实现；可信程序生成到 Goja，不运行 Node，也不执行用户脚本。规则失败复用原 Select savepoint 恢复 DOM/值/资源/焦点并丢弃通知；Provider 的搜索事件在实际渲染上下文编码，配置恢复保留同一验证后的绑定描述。

Select 的 `FieldNames` 映射 label/value/options/groupLabel，省略 groupLabel 跟随映射后的 label。`Option.Data` 接受 JSON object 或可序列化 DTO，New 时保存独立 JSON 快照；typed 非默认字段只补缺失属性，重复声明明确报错。有 Data 的未指定 mapped value 保持缺失，不补 null；非 nil 的空 Options 保留分组。标签可为递归 JSON 标量数组；Go 内容通过 typed Label 与独立路径元数据登记，普通对象不能凭 content 字段冒充内容。Go 内容仅登记原生一层分组的实际显示来源；更深 typed Go Label 明确报错，深层原始 JSON 保留为业务数据。原始 content/styleKey/props 和其它业务字段完整保留在事件数据中，私有标识通过独立 sidecar 与缓存能力快照恢复。选项 Style 及 Data.style 使用相同的 CSS kebab-case 属性名和字符串值；显式 null 表示无样式，空 map 保留单选包装，空字符串按原生赋值清除对应声明。普通选项属性沿固定 pickAttrs/字段省略规则输出，框架实际使用的 data-antgo-* 不能被覆盖；JSON 字段不执行事件程序。字段映射贯穿过滤、展平、选择、缓存与事件，同时保留固定 rc 源码读取 literal value/options 的特定路径，不能全局替换字段名。选项选择标记和 ARIA 分别保留固定源码的 memo 依赖边界（ARIA 额外依赖搜索）；原集合随快照保存，不能统一替换为当前值集合。

Select 的多选输入宽度沿固定 rc Input 的 `[syncWidth, value]` 依赖测量；不在无关重绘重测，缓存随 snapshot/restore 保留。临时 width 规则使用既有受管 inline 等价权重，保留旧宽度变量且不提高为 important。同一原生任务内 compositionend 与末 input 保留真实输入文本及旧搜索/选择比较基线，配对 input 或微任务结束后恢复受控值；瞬时批次在失败、恢复和销毁时失效，不额外维护持久值模型。初始关闭的单选沿原生 rawOpen effect 清理搜索通知；稳定 Region 的 effect 完成标记随原实例恢复。


## Descriptions

`descriptions.New(Props)` 使用 `Items` 承载标签与内容，`content.Node` 支持普通值与真实 Go/templ 组件。`Column` 接受有限数值或七个断点的数值映射；每项 `Span` 还支持 `Filled`。SSR 使用空屏幕集合，浏览器按实际媒体查询切换布局并移动已有内容节点，不重复执行内容或创建镜像输入。

`Layout` 支持横向与纵向，可组合边框、尺寸和冒号。未显式声明的尺寸保持上游默认；Provider 的 Descriptions 配置沿用六个语义部位 root/header/title/extra/label/content。旧 LabelStyle/ContentStyle 与每项局部样式按原生优先级合并。结构 CSS 来自固定上游；zeroRuntime 需要的静态样式通过 `descriptions.Styles()` 显式引入，普通消费者无需 Node。


## Watermark

`watermark.New(Props, children...)` 使用原生 Canvas 规则生成文字或图片水印，真实 Go/templ 子内容只渲染一次。文字支持逐项字体和多种 paint 描述，图片失败按固定上游回退；Provider 的 Watermark 仅支持普通 Class/Style。浏览器通过受管 nonce 样式表显示并保护水印，普通消费者无需 Node。

## FloatButton

`floatbutton.New` 复用 Button 的控制器和事件，提供圆形/方形、文字、图标、Tooltip 和 Badge。Group 使用 ClickTrigger/HoverTrigger 打开菜单；Open 为受控声明，Bind 复用已有 bool 模型，两者互斥。Group 普通 DOMEvents 绑定实际触发按钮，OnOpenChange 直接发送 bool；八个语义部位沿 Provider 配置继承。

`floatbutton.BackTop` 接受 window/element/null 声明目标、显示阈值、滚动时长和进度。Region 更新后按新目标与阈值重新计算状态，销毁时清理滚动监听与动画。Group 上下文随 Region 保留并隔离；zeroRuntime 使用 `floatbutton.Styles()` 引入结构样式。

BackTop 与 Anchor 的滚动计算共用 `internal/browser/shared/scroll.ts`；每次动画独立持有目标、时钟和清理函数。并发或替换策略由组件决定，不能由共享工具统一取消其它动画。

## QRCode

`qrcode.New(Props)` 接受字符串或字符串分段，支持 Canvas/SVG、纠错等级、图标、颜色、留白和状态。空字符串不输出二维码，空切片仍编码空内容；BoostLevel 可关闭自动提升纠错等级。SSR 和浏览器使用同一固定编码器，普通 Go 消费者无需 Node。

Provider 的 QRCode 配置支持 root/cover 语义部位。StatusRender 在非 active 状态下执行，返回真实 Go/templ 内容；OnRefresh 发送空对象。自定义状态可用 `StatusRenderInfo.RefreshButton` 接入现有 Button，原生 templ/element.HTML 目标使用 RefreshAttrs。刷新和其它服务端内容更新沿 Region；zeroRuntime 使用 `qrcode.Styles()`。

## BorderBeam

`borderbeam.New(Props, child)` 给唯一的真实 HTML 子根增加边框光束，业务内容只渲染一次，不增加布局包装。子根自行提供定位上下文；文本、SVG 和多个根保留原内容并跳过光束。Color 接受颜色字符串或 Gradient，Count/Duration 控制数量与秒数，LineWidth/Size/Outset 接受数值或 CSS 长度。Items 非 nil 时按切片长度决定数量，空切片不渲染光束，每项可覆盖 Color、Size、LineWidth、Outset。

Provider 的 BorderBeam 仅支持普通 Class/Style。浏览器首次按宿主边框计算偏移，同身份 Region 在光束数量不变时恢复测量和动画，数量变化时按新相位开始；新宿主重新测量，销毁清理实际光束与 portal。动画沿用原生 CSS 和 reduced-motion 媒体规则；zeroRuntime 使用 `borderbeam.Styles()`。

## Collapse

`collapse.New(Props)` 接受现代 Items，或 Panel/Fragment 子项；显式空 Items 覆盖旧子项。ActiveKey/DefaultActiveKey 接受字符串、数值或键数组，nil 表示未声明，显式 Null 表示受控空值。BindActiveKey 复用字符串数组模型，与 ActiveKey 互斥；OnChange 直接发送键数组。Accordion 只按首个活动键选择，不自动展开首项。

内容在服务端单次准备，浏览器按 ForceRender/DestroyOnHidden 挂载、保留或销毁真实节点。Enter 沿原生标题/图标区域触发展开，空格不代替 Enter。Provider 支持 root/header/title/body/icon 五个语义部位；Go 语义回调配合受控值和 Region 使用。ExpandIcon 为有限两态的真实 Go 内容，Provider 注册 root renderer 可通过 ExpandInfo 获取状态。

展开收起复用共享 CSSMotion 队列与真实 height/opacity 过渡，按原生 height end 和 500ms deadline 收口；复杂暂停、反向及自定义 auto 端点仍按 coverage 验收。zeroRuntime 使用 `collapse.Styles()`，普通消费者无需 Node。

## Statistic

`statistic.New(Props)` 接受数值或字符串；`Precision` 按原生规则补齐或截断小数，前后缀和标题使用真实 `content.Node`。加载时使用 Skeleton，Formatter 的实际内容在值节点渲染时执行；ValueRender 可包装该节点，业务内容保持单次渲染。七个语义部位为 root/content/value/title/header/prefix/suffix，旧 ValueStyle 在内容语义样式之前合并。

`statistic.Timer` 支持 countdown/countup 与 `time.Time`、毫秒时间戳和日期字符串，SSR 显示占位符，浏览器使用真实时钟更新。OnChange 发送带符号的原始时间差，显示结果按原生钳制；无效或未指定日期的 NaN 可用互斥的 OnChangeValue 接收。Countdown 保留旧入口，Timer 的格式化由内置计时规则负责。任意 Go Formatter/ValueRender 通过普通服务端渲染及 Region 更新；zeroRuntime 使用 `statistic.Styles()`。

## Timeline

`timeline.New(Props)` 用 `Items` 展示时间与内容，支持 start/end/alternate、横向布局、颜色、自定义图标、加载节点和倒序。`TitleSpan` 接受列数或 CSS 百分比；别名 Label/Children/Dot/Position 和旧 Pending/PendingDot 继续支持。旧项使用 `timeline.Child` 与 `timeline.Fragment` 声明；显式空 Items 覆盖旧 children。

Timeline 复用 Steps 的结构与生命周期，输出 ol/li；标题、内容和图标按原生 nullish 与 truthiness 规则选择。Provider 支持九个根语义部位，Go 语义回调在服务端渲染时执行；横向声明在窄屏可由 Steps 切为纵向。zeroRuntime 使用 `timeline.Styles()` 同时引入两者的结构样式。

## Steps

`steps.New(Props)` 支持 default/dot/inline/navigation/panel、横纵布局、响应式、百分比与折叠步骤。`Current` 是外部状态，点击只发送 `OnChange`；`Bind` 通过现有模型更新当前步骤，两者互斥。每项点击先通知自身，再通知根；Enter 和空格触发同一路径。单独声明步骤项点击时触发该项回调，内部可聚焦控件自行处理 Enter 和空格。

标题、副标题和内容按 nullish 判断，false、空字符串和 0 保留容器。布局算法由同一 TypeScript 源生成 SSR 程序，浏览器移动原有 Go 内容节点；折叠缓存不参与实际首尾项样式判断。图标及语义 Go 回调配合 `Current` 和 Region 使用，不能与本地 `Bind` 组合。Provider 支持十个语义部位；结构样式使用固定上游规则，zeroRuntime 通过 `steps.Styles()` 引入静态资源。

## Segmented

`segmented.New(Props[T])` 支持字符串和数值选项；`Values(...)` 创建简单选项，`Option` 可声明标签、图标、禁用状态、原生 title 和 Tooltip。`OnChange` 直接发送所选标量。`Value`、`DefaultValue`、`Bind` 互斥；未指定值时选择首项，当前值不在选项中时不自动重选。未指定 Name 时生成组件独有的原生单选组名，显式空名与 Null 保留各自含义。

Disabled 只取本组件声明和条件，不继承 Provider/Form 的禁用配置；Size 继承 Provider，Orientation 优先于 Vertical。样式函数保留声明的 Size，语义部位为 root/icon/label/item。横纵布局、圆形和撑满容器可组合；Tooltip 使用真实选项 label，状态更新保留其打开样式。

结构样式来自固定上游；`zeroRuntime` 使用 `segmented.Styles()` 引入静态资源，普通 Go 消费者无需 Node。键盘呈现按原生事件批次提交 checked 与跟踪状态，保留浏览器实际产生的回调；滑块使用真实 CSS transition，几何样式写入所属 nonce 样式表。

## Menu

`menu.New(Props)` 使用 `Items` 或 `Child` / `Fragment` 声明条目、子菜单、分组和分隔线，显式空 Items 覆盖旧子项。SelectedKeys/OpenKeys 与各自 Bind 互斥；默认键只初始化非受控状态。OnClick、OnSelect、OnDeselect 保留从叶到父的 KeyPath 和原始 ItemData，OnOpenChange 直接发送键数组。Disabled 只取组件声明和条件，不继承全局禁用。

内嵌模式与 Sider 共享折叠来源；水平溢出移动同一真实条目，不复制 Go 子控件。标题提示复用 Tooltip 控制器，通过父菜单的实际折叠条件控制显示；无关 Region 挂载不重置提示状态。`ContentRole` 区分 label、tooltip 等实际内容位置，包含显式 ID 的 Go 内容应据此分配身份。内容沿有限状态在服务端准备，动态 Go 图标函数配合受控 Region 使用。

Provider 的 Menu 支持十二个语义部位与注册的 ExpandIcon。结构 CSS 来自固定上游；height motion 与 overflow 算法在共享目录保持唯一实现。zeroRuntime 使用 `menu.Styles()` 引入静态资源。

Menu 的方向沿原生 DOM 继承与 RTL class，不额外强加 dir 属性；需要声明 DOM 方向时可通过 Attrs.dir 透传。

## 交互内容与局部更新

Rate 的交互式 CharacterFunc、CharacterRender 用 rate.NewRenderer 注册查询端点，稳定 Ref 标记根。查询只传版本、显示评分、焦点和禁用状态，回到原状态或卸载时取消过期响应。具名 Form.Item 的交互式评分保留字段所有权、标签和必填状态。表单重置重新登记字符渲染区域的版本，失败时恢复原区域和字段。静态内容及只读回调仍可直接使用 rate.New。

Typography 的 BlockProps.Shimmer 接受 bool 或 ShimmerConfig。Duration 为单个数值时指定动画秒数，默认等待 1 秒，使用 [2]float64 可分别设置动画和等待秒数。

Typography 的复制提示按原始、已复制两种状态各准备一次，文字和模板复用 Tooltip 的父控件接口。图标的 class 只转发至支持声明式属性的根。Input 选择范围随相同值和兼容身份恢复，失焦时不主动取得焦点。

AutoComplete 的旧 DataSource 由统一 Select 路径转换，显式 Options 优先。WrapInput 包装真实 Input 或 TextArea，必须使用一次该控件。TreeSelect 和 Cascader 的折叠项保留原键类型，渲染回调区分单项与汇总标签。Mentions 使用 Input 的计数和超限规则。

## 响应式结构样式

BackTop、Calendar、Form、List、Modal 和 Pagination 的宽度查询由 internal/schema/screenstyles/rules.json 映射到全局断点 token。SSR 和浏览器共享原始规则及映射，在插入自定义前缀前分离宽度查询。基础样式按结构身份共享，媒体规则按主题作用域注册并释放，嵌套主题互不覆盖。显式静态样式使用构建时的默认断点。

## BackTop

`backtop.New(Props)` 保留旧版 BackTop 的阈值、滚动时长、目标和点击事件；新应用可使用 FloatButton.BackTop。未指定 Target 时使用组件的 ownerDocument，同一帧的滚动通知保留首次事件目标；点击可以启动独立滚动任务，销毁清理监听器和动画。

外层 div 常驻，真实子内容单次准备后按可见性移动。`backtop.Child(renderer, ChildProps)` 将 motion class 交给显式转发属性的真实元素；普通 Go 内容不自动克隆。原生样式未声明额外 fade 规则，本库沿用该行为；zeroRuntime 使用 `backtop.Styles()`。

同源框架文档由 container.FrameDocument 指向 iframe 的 ID，仅用于 BackTop 和 FloatButton.BackTop。文档更新后移除旧监听并重新计算显示状态，不向父文档回退。

## Dropdown

`dropdown.New(Props)` 使用已有 Menu 展示操作项，支持悬停、点击和右键、箭头、定位、受控 Open 与布尔 Bind。PopupRender 接收惰性的菜单来源，采用时只渲染一次；Go 内容沿原有挂载、保留和销毁机制移动，不复制输入框。RenderTrigger 完整转发属性给一个真实 HTML 根；ButtonTrigger 复用 Button，Dropdown.Button 复用两个 Button 和 Space.Compact。

Provider 支持 root/item/itemTitle/itemIcon/itemContent 五个语义部位。内部 Menu 上下文只作用于当前菜单，保留 Menu 的变量和 token consumer，结构样式由 Dropdown 提供；子菜单浮层同时保留两者变量。尺寸观察复用 `internal/browser/shared/target-resize.ts`，菜单点击通知沿原事件事务接入。zeroRuntime 使用 `dropdown.Styles()`。

触发器点击先处理 Dropdown，再通知真实子按钮；Button 的禁用、加载和 Search 条件使用同一个接受谓词。菜单回调保留事件发生时的 instance、Region 和 Provider，由仍存活的 Dropdown 管理请求生命周期；浮层销毁不会取消已发生的菜单回调。来源 Region 已消失时，原响应过期保护仍阻止回包修改页面。

## Breadcrumb

`breadcrumb.New(Props)` 使用 Items 与 ItemType 展示路径；Href 保留真实链接，Path 逐级累积，Params 和可选 ParamOrder 沿固定 JavaScript 规则替换路由与标题。Title 与 ItemRender 支持真实 Go 内容，业务内容只渲染一次。Menu 使用已有 Dropdown/Menu，DropdownProps 控制触发方式。

Provider 的 BreadcrumbConfig 支持 Separator、DropdownIcon 和 root/item/separator 三个语义部位；注册内容与语义引用在业务渲染前验证。Routes、Item、Separator 与 Fragment 保留旧声明。局部 PrefixCls 不改变固定上游 Separator 使用全局 prefix 的行为；zeroRuntime 使用 `breadcrumb.Styles()`。

Breadcrumb 将固定上游 Shared 链接规则与结构规则组合。`internal/schema/sharedlinkstyles` 是链接七种状态、hash 作用域和动态 token 的单一来源，SSR、客户端及静态资源共用；维护者使用已锁定的 Stylis 读取原生样式，不增加浏览器运行时依赖。

## Popconfirm

`popconfirm.New` 复用 Popover/Tooltip 的单一开关、定位、内容与生命周期。Title、Description、Icon 和文案使用 content.Node；RenderTitle/RenderDescription 在当前 SSR 或 Region 渲染中各执行一次。Provider 支持 root/container/arrow/title/content/icon，Popover 与 Tooltip 的默认配置仍沿原层次合并。

Provider 的 Trigger 区分省略与显式空数组，空数组关闭自动触发。实际 Popover 浮层保留自身变量，并承接 Popconfirm 及 Tooltip 的变量；公共 reset 不进入其原生内容边界，Popover 的根伪元素保留原生默认 box-sizing。

OnConfirm 的本地动作同步关闭，HTTP endpoint 作为异步确认，在现有响应事务成功后关闭；失败清除内建加载并保留浮层。临时加载复用真实 Button controller、语义和图标来源；只有内部 TransientLoading 声明的按钮预备该状态。OkButtonLoading 指针优先于 OkButtonProps 的非零 Loading，再优先于内建异步加载，显式 Active=false 可覆盖内建加载。自定义 Button.OnClick 与确认、取消动作同时生效，先触发对应动作。

Disabled 只限制触发器提出的开关变化，不限制外部受控值或确认/取消关闭。每个真实确认按钮的异步请求使用独立短生命周期通道，事件名称与父浮层所有权保持；浮层 owner 销毁取消请求。zeroRuntime 使用 `popconfirm.Styles()`。

Popconfirm 原生对照按真实 Button/浮层 owner 映射 SDK 内容类和内部浮层 ID。Native 已结束 Wave 的私有传输框仅在声明的按钮归属、原生属性/类、零尺寸外框、空内容、透明且无活动动画全部成立时映射；完整原始 DOM、CSS 与几何仍写入证据。活动效果、业务节点、公开属性与几何保持严格比较。

## Splitter

`splitter.New` 使用 `Items` 或 `Panel`/`Fragment` 声明面板；非 nil 的 Items 优先，显式空数组输出空分隔器。真实 Go 内容按面板、手柄、折叠方向的 ContentRole 在一次 SSR 中各执行一次。默认折叠保留实际节点，DestroyOnHidden 在尺寸为零时销毁内容，重开从有限来源重新挂载。

像素、百分比及原生数字字符串沿共享 `logic.ts` 计算；Go SSR 通过现有 Goja 执行生成的同一程序，未测量容器时保留声明尺寸。Bind 使用长度等于面板数的数值数组，与显式 Panel.Size 互斥。拖动沿原生 mouse/touch，分隔手柄保留 ARIA 且不增加键盘缩放；折叠按钮支持 Enter/Space。双击只发索引，恢复尺寸由调用方操作模型。

Provider 和局部语义支持 root、panel、dragger.default、dragger.active，类的 dragger 字符串简写归一到 default。固定原生仅应用 dragger.default 样式，active 类随活动手柄叠加。四个组件 token 均使用尺寸单位，实际根承接变量；公共 reset 不进入原生内容边界。zeroRuntime 使用 `splitter.Styles()`。

## Drawer

`drawer.New` 使用受控 Open 或 Bind；OnClose 提供关闭按钮、遮罩或 Escape 的真实事件，调用方更新打开状态。尺寸接受数值、CSS 字符串和 default / large；Resizable 的三个回调均遵循固定 rc-drawer 实际数值参数。标题、正文、页脚和 DrawerRender 的有限 Go 来源按角色执行一次；DrawerRender 可采用 Origin 一次。

实际 portal 根独立承接结构、主题变量、语义和原生重置边界。GetContainer=false 在声明位置渲染，selector 或 container.Element 使用指定容器，未指定时继承 Provider。嵌套 push、焦点锁、滚动锁和层级沿逻辑 portal 所有权管理；共享记录随真实节点清理，不能以相同 ID 替代旧实例。CSP 下布局、滚动条测量及锁定规则均使用 nonce 样式。

Provider 支持 Mask、Closable、CloseIcon、Focusable 及十二个原生语义部位，布尔 false 与空对象保留各自含义；废弃 content 部位遵循固定上游的实际行为。ForceRender 提前挂载，DestroyOnHidden 在关闭动画后销毁，否则保留实际内容节点；Loading 复用 Skeleton。zeroRuntime 使用 `drawer.Styles()`。

## Pagination

分页窗口、跳页与尺寸调整沿 `components/pagination/logic.js` 同源执行；SSR 使用现有 Goja，浏览器使用同一程序。Current / PageSize 与各自默认值保留省略、null、0；Bind / PageSizeBind 分别接入现有 Models。声明尺寸区分省略与默认 middle，Responsive 按原生断点选择紧凑显示。

每页条数复用真实 Select。父组件在真实节点上登记只读 value 与同步 change 能力，Select 保持唯一控制器，父组件不保存另一份选中值或投影模型。父尺寸回调、父分页回调、用户 Select 回调依次执行；失败沿原事务恢复。CloneProps 只委托现有 Select 克隆实现，保留事件与内容来源。

`pagination.Components.SizeChanger` 可替换默认 Select。原生 input 或 select 转发 `SizeChangerInfo.Attributes`，自定义按钮通过 `OnChange(size)` 触发原分页动作，`ValueText()` 跟随实际值。Table 分页共用该入口，页码修正、禁用守卫与回调顺序由原分页控制器处理。

普通分页与 Bind 本地更新保留实际节点。ItemRender / ShowTotal 的 Go 动态内容须显式注册 NewRenderer，使用现有 Query / Region 重新渲染；HTTP 边界保留逻辑身份、草稿和选区，DOM 节点随 Region 替换。有限内容只执行一次，模板和 render.Group 组合保留 Native 原本的文字与空白。Provider 当前只支持 ShowSizeChanger 布尔默认值；其余具名缺口仍以组件 README 和 coverage 为准。

## App

`components/app.New` 组合现有 Message、Notification 与 Modal Holder；`Ref.Instance()` 和 `Current(ctx)` 引用同一组服务，不建立额外队列。最近 App 上下文随真实 HTTP、Region 与逻辑 portal 恢复。`Component=false` 通过顶层元素标记保留上下文，业务内容只渲染一次，不增加展示容器。Provider.App 仅有 Class / Style；两个服务配置按原生逐字段浅合并，显式空字典整体替换，Undefined 保留清除继承值的语义。

有限反馈内容的自动 ID 使用 `render.WithIDNamespace`，与周围内容的渲染顺序隔离；该命名空间不创建 Region，也不改变模型、主题或 fragment 的所有权。跨 Region 恢复采用当前 SSR 的有限来源，子组件状态沿既有快照恢复。zeroRuntime 使用 `app.Styles()` 显式引入结构样式。

## Upload

`upload.New` 与 `NewDragger` 通过真实 XHR / FormData 向标准 `net/http` multipart 端点传文件。`File` 是保留字段存在性的不可变元数据，响应可解码到业务 Go 类型；浏览器 File 和 XMLHttpRequest 能力不进入模型或 JSON 事件。文件列表沿 `internal/control` 使用唯一的非受控值、Bind 或 Form 字段，列表截断与回调抑制分别遵循固定源规则。

目录与粘贴复用原 rc-upload 的输入规则。`AcceptConfig.Filter` 读取 UID 分配前的文件元数据，目录拖入时相对路径在筛选后补写；`Native` 与 `Filter` 互斥。Provider 保留字符串 `Accept` 并提供互斥的 `AcceptConfig`，两端使用同一编码入口。`Pastable` 独立控制 document 监听，原规则不因 Disabled 或焦点位置停止粘贴上传；监听随组件卸载清理。`ActionResolve`、`DataResolve` 交给原 processFile，依次在 BeforeUpload 后读取原始文件，返回字符串与附加字段对象。

触发区域的 Go 子内容只渲染一次；列表 Renderer 每次响应中的各角色内容也只渲染一次。新增文件行使用 SSR 准备的真实 Button、Tooltip 和 Progress 原型，按 UID 派生内部身份；Progress 百分比通过私有 getter 读取 Upload 当前值，不增加模型。公开 ID 用于原生文件输入框；原规则在禁用或无触发子内容时省略输入框 ID，控制根始终为公开 ID 加 `-root`。挂载只处理新增控件，模型通知按实际展示数据判断是否重绘。

SSR 的 `initialStyles` 随协议传输，客户端按同一份声明接管唯一受管样式，再应用状态样式。列表高度运动和 Progress fade 复用共享 CSSMotion，并保留各自原生的 2000ms 截止及剩余时间恢复；其它高度运动仍默认 500ms。zeroRuntime 使用 `upload.Styles()`。当前能力与未完成分支见组件 README 和 coverage。

图片系列沿原 `UploadList` 的布局、缩略图与动作节点绘制；卡片和圆形的触发器位于列表末尾，并使用原 `animate-inline`，不写高度折叠值。本地缩略图复用原 `previewImage` / effect，只有实际 File 能力保留在私有表中，`thumbUrl` 始终写回现有文件列表所有者。它是可编码的 URL 元数据，可包含原算法产生的 data URL，因此相应 Go 回调也可接收该预览字符串；缩略图完成本身不触发额外 OnChange。临时 canvas 通过 nonce 样式表隐藏，Image、FileReader、Object URL 与样式随完成或卸载清理；PNG 等原生 Blob URL 解码需要消费页面 CSP 的 img-src 允许 blob:。

列表 scalar 内容和三个 showIcon 表达式使用原生计划直接更新；逐文件 Go 内容显式通过 `upload.NewRenderer` 的 HTTP 来源生成，版本、请求代际与当前文件列表共同校验后发布。槽位按公开 ID、文件 UID 的哈希和角色派生稳定物理身份，Go 子组件与模型沿共享 owned-content 生命周期管理；Renderer 不保存第二份文件列表，也不接管 File/XHR。`ItemRenderInfo.Origin` 是可采用一次的真实默认条目，未采用时不挂载其后代；独立嵌套 Upload 的 Origin 标记按 owner 隔离。动态动作图标通过 Button 的私有父槽位移动真实节点，只有非 loading 的 Upload 删除/下载按钮使用该能力。点击沿原规则先调用默认动作，再调用图标回调；删除的列表更新保留 Promise 微任务顺序。

初始 SSR 内容模板保留到旧声明退出回滚范围，动态替换和 controller 清理不删除这些模板；Region 可先重挂旧声明，再恢复动态来源与草稿。条目只挂载实际新增的控件树。高度运动的受管声明使用真实 ID 选择器覆盖 Upload 结构样式，使临时 transition 与 opacity 恢复具备原生内联声明的优先级。

异步上传/删除决策通过 `NewProcessor` 显式 Query 接入，与对应同步规则互斥，可与列表 Renderer 共用。回包匹配 owner、版本、请求、文件 UID 和角色，事务提交后才兑现等待中的 Promise；并行文件使用独立通道，通道及等待资源随结束或卸载释放。BeforeUpload 拒绝按原 processFile 保留条目且不上传，OnRemove 拒绝保留文件并报告错误。原 uploadFiles 链逐项分配 UID 并立即调用 before，再等待全批结果；因此 `BeforeInput.FileList` 使用 `[]value.Value` 保留后续成员尚无 UID 的元数据，不补造身份。文件字节仍只走 multipart，Processor 不保存文件列表或文件能力。

`Processor.Action/Data` 按原 processFile 在 before 之后依次读取原始 File，分别返回 URL 和附加字段；与对应静态值及表达式互斥。Action 的空字符串保留，Data 的 Go map 编成对象，嵌套 `value.Value` 仅编码一次。任一步拒绝使本批不发布列表或上传请求并报告错误；合法 owner 卸载产生的 AbortError 只在该 owner 已退出时停止，不掩盖存活组件的请求错误。

`Processor.Transform` 在 upload 决策后返回显式转换来源；nil 明确跳过。浏览器向该来源 POST multipart：`file` 为原 File，`metadata` 为含原文件和批次元数据的 JSON；响应为真实二进制。无 File 描述时保留 Blob，由原 processFile 使用原名称/类型构造 File；显式描述则交原 File 构造器处理名称、类型和 LastModified（包括 null/特殊数值转换），UID 仍由原 processFile赋予。Action/Data 始终读取原 File。转换/二进制失败遵循 before Promise 拒绝→Keep；卸载中止 fetch。原 change effect 中真实 originFileObj 更新缩略图能力表，元信息与 ThumbURL 继续属于唯一文件列表。

`Processor.CustomRequest` 在原 post 阶段读取 parsed File 和已解析请求选项，明确选择 Default 或 Stream，不能把缺失计划当默认上传。局部 CustomRequest 优先于 Provider.Upload.CustomRequest；Provider 保存不可变 Query 能力，恢复不重建 Go 回调。Default 交原 defaultRequest，保持真实 XHR、上传进度及 abort；Stream 向明确来源 POST multipart（file 与 metadata），逐帧 NDJSON调用原 progress/success/error。Stream 进度是 Go 业务进度，成功不带 XHR；HTTP200/EOF 不自动触发成功，首个结果之后仍按到达顺序处理显式帧。原 post/abort 共用唯一请求记录，Ref 可取消计划查询/默认XHR/读流；owner 退出清理全部资源。网络或坏帧按适配契约调用 onError，callback 自身异常另行报告。

`Props.PreviewFile` 为显式 HTTP 来源，直接以 multipart 发送当前真实 origin File/Blob 和元数据，响应 JSON 字符串交原缩略图 effect；只在 picture 系列、存在文件能力且 ThumbURL 未指定时调用。空字符串保持空缩略图，错误显式报告，不转用默认算法。预览完成只更新现有列表的 ThumbURL，不额外触发 OnChange；移除、来源替换或 owner 卸载清理对应请求，Ref.Abort 仍只取消上传。`IsImageURL` 同步表达式读取当前文件元数据，由原 icon 与 img 分支分别调用，不缓存另一个判定状态，也不拦截预览生成；私有控件原型不求值用户表达式。

Upload Ref 的 FileRef/XHRRef 仅保存 owner 与 UID，执行时解析当前实例实际持有的能力；预置文件元数据不构造 File，流结果不构造 XHR。四个状态回调复用原 nativeBatch/Progress/Success/Error 与现有列表、Bind/Form 归一化及 OnChange；BatchStart 不发传输请求。Capture 在命令准备期间使用同批短寿命投影，后续读取和模型命令能看到先前更新，提交与回滚仍沿共享事务；投影不订阅或保存长期业务状态。GetNativeElement 返回实际包装节点的类型化描述，RootID 指向同一节点；真实 DOM、File 和 XHR 均不进入模型或 HTTP。

Upload.Progress 的数据转换、clone、参数、格式与语义求值复用 Progress 权威桥，静态配置由实际 Progress 子组件绘制。主百分比不接受独立 Bind；Success.Bind 保留原模型订阅。Named format/rounding 沿客户端规则，Go Format/Rounding/semantic（含 Provider resolver）要求显式 Upload Renderer，按真实参数请求；prototype 不执行业务回调，不克隆 Go 交互内容。动态结果更新同一 Progress controller 与既有 owned-content。默认请求 DefaultOptions 仅覆盖声明的六项 transport 选项，保 null/空/false 与省略的差别；Data/Headers 整体替换，File/callback/abort 继续由真实原请求持有，Stream 不接受此覆盖。

Table Summary 回调读取真实 pageRows，排序/筛选/分页与树展开仍沿原 Table 状态链；汇总不保存另一份记录集合。Summary/Row/Cell 元数据交原 Footer、FixedHolder 与 Cell 计划，fixed=true 归 bottom，固定门禁使用实际 fixed header/sticky 条件；Scroll.Y 与 Sticky 组合沿原门禁；虚拟非空正文只挂固定 Summary，普通 Summary 与普通 StickyScrollBar 不进入 Grid。合并单元格与固定位置使用最终 leafColumns（含选择/展开列）和原 scrollbar 修正；横滚接既有 scroll controller 的真实 summary target。Go 内容沿现 Source/Renderer 与 ContentRole 稳定身份，实际显示的 footer 内容只渲染一次。

Table Sticky 的偏移与容器使用固定 useSticky/FixedHolder；真实底部滚动条的可见性、宽度、拖动与RTL使用原 StickyScrollBar 计划，经现有 nonce 样式与生命周期接入。表头分离门禁为 fixHeader 或 isSticky，固定表头类及纵向约束仍只由 Scroll.Y 决定。容器解析保持 container.Ref 原意，只有原 useSticky 明确规定的空返回才落到 window；不创建镜像横滚状态。

Table 普通 Header/Body 与 Summary 共用固定源 Cell。结构状态校验不执行当前页呈现回调；Go 行/单元格属性按真实当前行准备，动态更新使用显式 Renderer；只有匹配 frame 才提交完整呈现，不用空属性掩盖缺少来源。Column 直接跨度只作用表头矩阵，正文跨度来自 OnCell；隐藏和 0 跨度单元格不执行正文 Render 或注册其事件模型。原函数身份对应 selection/expand/placeholder 等合成列，Header/Cell 不以 React 生成 key 猜测库内身份。事件在同一原生链保留单元格→展开→行、排序→头单元格的顺序，DOMEvents 的同步选项继续由共享事件入口执行。

Typography 的异步复制文本通过 `CopyConfig.Text` 声明 `CopyTextSource`。每次点击才向来源发送无正文 POST，按 Headers / WithCredentials 请求并严格读取 JSON string；SSR 不取文本，也不传递 Go 函数或 DOM。取得文本后复用原复制规则，空字符串回退 children，底层复制返回 false 仍显示 copied 并通知 OnCopy；来源失败清理 loading 并报告，不发布成功。每次点击保持独立 Promise，卸载取消请求且不再写剪贴板或通知，原复制完成后的 3000ms 提示计时沿既有控制器恢复。

Table radio 选择复用独立 Radio 的真实父 getter/change 能力，选择状态仍归原 useSelection；非严格树选择导入现有 Tree 的 conduct 与实体转换。菜单使用真实 Dropdown/Menu，并通过同一个 Table controller 调用原 selection 动作。Checkbox 的 OnSelect 原生快照来自同次 click capture，Radio 沿实际 click 回调；不使用后续 change 事件或手造事件代替。Ref scrollTo 使用原 Table 实例函数与当前 pageRows，NativeElement 读取沿类型化 Query/Capture 和共享命令事务。

Table Virtual 复用固定 VirtualTable/BodyGrid/BodyLine/VirtualCell 与共享 virtual-list，正文为实际 div/flex 窗口，不裁剪完整 tbody。无 Scroll.Y 且无 Sticky 或空数据时保原普通表格分支。原 Grid 列宽、rowSpan extraRender、真实行高测量与 Ref 代理同源，extra 不进入高度缓存。纯 DataIndex 本地换窗；Go Render/OnCell/OnRow/展开通过显式 Renderer 按窗口准备，SSR Goja 的私有属性 resolver 只响应原函数实际读取，浏览器不持有 Go callback。内容仅为 contentRequired 的物理单元格准备，normal/extra 使用各自 PhysicalOwner；选择只准备窗口和一个真实私有控件原型，不生成全量隐藏行。窗口/测量是 UI 几何信息，排序、筛选、选择和记录仍由同一 Table 状态拥有。新 Go source 输出按真实模板版本消费，防止排序后同名来源留旧内容。

Table 自定义选择内容由 RowSelection[T,K] 嵌入原 Selection[K] 接入，record 回调保留 T，clone 保留具体类型；不兼容的 T 明确拒绝。RenderCell 读取原 Cell 实际 factory 调用的 checked、renderIndex 与 Checkbox/Radio，不从全页控件计划重造。普通 0 span 保留 factory 调用，但不渲染或挂载返回组件；virtual 隐藏格不调用 factory，extra 才生成真实内容。Origin 采用一次，未采用时不挂控件。RenderColumnTitle 的 Origin 仅为原 Checkbox，radio 为 undefined；静态 falsey 使用默认标题，函数 falsey 保留结果，showHeader=false 仅执行 factory。新 Go render 回调要求显式 Renderer；selectedKeys 沿原 mergedSelectedKeys 与现 codec 保留 presence、null 和类型，排序、分页、选择仍使用同一状态。

Table 自有业务回调立即并行发布，全部 settle 后才发自有 Renderer Query，防止替换 owner 取消尚未完成的响应。等待期在记录、索引与窗口属性帧一致时更新原行呈现并保留 Go 内容。

Table 的 Column.ShouldCellUpdate 使用同步表达式比较 record 与上次渲染的 prevRecord。行与列按键匹配，排序和局部更新共享展示记录，不在服务器缓存上一帧业务值。

Table 的 PaginationConfig.Placement 按顶部和底部分别选取首个匹配位置。两个分页器共享同一分页状态，空数组和仅含 none 的数组隐藏控件并保留分页。未显式提供数组时沿用 Position。

Table 的 Expandable.ForceRender 在首次展开前挂载可展开行的详情，折叠时隐藏。虚拟表格仅为当前窗口内已挂载的行保留详情。Table 的展开列在启用 ExpandRowByClick 时保留原生图标包装并阻止包装内的点击冒泡，树形缩进仍沿对应行计划。表格结构使用 Table 样式和宿主盒模型，嵌入的组件应用自己的样式。裸 Input 保持原生类名顺序，外观和校验状态直接使用主题 token。

Table 自有 Renderer 与 Message 同 key 的 Go Renderer 更新复用共享生命周期。浏览器支持 `Element.moveBefore` 时，仍归同一内容 owner 且 SSR 声明完全一致的独立文本 Input 保留实际节点、控制器和输入状态。Table 子 Input 可在同一物理 Region 内跨连续的自有 Renderer revision 提交空确认，或为发出请求时已存在的模型执行 `model.set`。原请求序号和模型版本继续校验，片段、实例命令和资源响应按严格 revision 准入。普通 Region 更新、声明变化及窗口卸载执行原销毁与恢复流程。


Table 筛选 UI 从完整固定 FilterDropdown/FilterSearch/FilterWrapper 投影，真实 Menu/Tree/Input/Checkbox/Radio/Button/Empty 按该计划装配，不另写搜索、勾选或确认算法。Menu/Empty 的有限来源各执行一次 Go，再用惰性模板保存未显示的原型；搜索不逐键请求 Go。Filters 与 Children 的 nil/显式空数组分别保持省略与空菜单语义。menu 搜索函数接 trim 后的小写输入，tree 函数接原输入；两者的 record 形状沿固定源。 筛选浮层及子菜单的真实 portal frame 按 Table 元数据登记组件变量，使用实际前缀与主题，随 owner 释放；不能用硬编码背景替代变量作用域。

FilterRef 的选项、confirm、clear 和 close 都交给同一原筛选状态，数字键不强制变为字符串。Confirm 默认关闭，Clear 默认不确认也不关闭；不确认的clear按FilterResetToDefaultFilteredValue还原默认草稿，clear(confirm=true)先应用空结果，保持打开时草稿随后沿原effect与新应用值同步。custom Close只关闭。原 triggerOpen 回调按调用位置发布 bool，再由现有模型/事件通道处理 Bind 和 Go 回调。自定义 Go 面板/图标的动态函数使用显式 Renderer 与实际角色，静态 View/ref 用有限槽位标记传给源计划，不能把它们与布尔 true 混同或序列化 Go 组件。


## 异步候选、内容与 Form.List

用 `selectbox.NewOptionsSource` 注册查询处理器，并将来源交给 Select 或 AutoComplete。每个实例使用独立查询来源。查询返回文本标签、字符串或有限数值和禁用状态。最新搜索覆盖候选，已选标签与表单值由原 Select 控制器保留。关闭或卸载取消等待中的请求，重新打开或调用 Ref.Refresh 可重试。需要 Go 自定义选项节点时使用现有 Renderer。

`form.CustomControl` 支持 `input`、`textarea` 和 `select`。原生 `select` 默认监听 change，使用 `Options` 声明选项。多选使用 `Multiple` 和 `[]string` 字段，事件映射可读取 `values`。Form.List 通过显式 Renderer 更新。若原字段路径、身份和声明一致，支持 `moveBefore` 的浏览器继续使用原文本输入节点，保留焦点、选区和正在进行的组字。

通过 `content.NewAsyncSource` 注册一次业务查询，为 Tabs.Item.BodySource、Tooltip.ContentSource 或 Popover.ContentSource 提供各自的 Region。仅在真实面板或浮层激活后执行加载。按当前区域元素记录成功加载的内容，空响应同样有效。加载失败可以在下次激活时重试，销毁后新建的空面板重新加载。区域版本用于拒绝过期响应。Tabs.More.PopupRender 可用一次真实 listbox，也可提供自定义浮层。PopupRenderWithInfo 与 PopupRender、Overlay 互斥，Origin 和 RestTabs 共用一个 listbox，至多使用一次。RestTabs 预备标签，只挂载实际溢出项。Count 统计筛选前的溢出项，Search、Empty 和 OnClose 分别提供筛选、空态与关闭操作。Menu.IconFunc 通过有限状态内容切换响应选择和展开绑定。

## 图片预览与漫游步骤

图片分组的 `GroupPreview.BindCurrent` 与 Go 语义函数同时使用时，须提供非空的 `Items`，以便按索引准备样式。仅绑定当前位置时可沿用子图片注册。

多个连续步骤需要复用同一子树时，以 `tour.Shared` 创建一次内容，并在各步相同的 Title、Description 或 Cover 位置传入该内容。切换期间保留节点和焦点，离开该位置后卸载。ContentRole 对应首次声明。

## 表格列、分页与加载

Table 记录构建当前表格时读取的模型版本及主题。无关模型刷新不重绘表格。表格自身写入绑定值时，先用新值同步受控状态，再记录本次绘制使用的版本，避免旧筛选条件覆盖重置操作。筛选弹层按所属表格的 ID 连接控件。浏览器测量后的表格、单元格、虚拟行和滚动条样式使用转义后的根 ID 限定范围，嵌套表格的布局节点仍需匹配各自的所有者。

`SortDirections` 先读取当前列，再读取公共列，最后读取表格根配置。显式空切片保留为空。`Column.NoDefaults` 只跳过公共列，表格根的排序顺序仍然生效。

`table.Props.Column` 递归补充列的零值字段，列 Key 和 Children 由当前声明提供。需要使用整列自己的零值时设置 `Column.NoDefaults`。`LoadingConfig` 使用表格自身的 Spin，可声明进度、延迟、Tip 和绑定。`config.PaginationConfig.SizeChanger` 提供分页 Select 的弹层、搜索和虚拟列表默认值，本地分页配置可直接覆盖。

`Column.SortIcon` 对可见表头的 `NoSort`、`Ascend`、`Descend` 分别准备 Go 内容，浏览器按排序状态选择对应图标。提示、键盘和无障碍状态由原表头维护。

## 日期与时间显示

DatePicker 和 TimePicker 的单值与范围面板共用时间列。入场缩放结束时，程序滚动引起的小数偏移在同一帧内重置，朝目标方向取整，避免距离增大触发上游的中断判断。可选目标的最后 1 像素使用实际单元格偏移。用户滚到其他位置时保留小数，避免两行中间的取整改变最近可选行。关闭时取消本次打开的滚动定时器和帧回调，立即重开也不能沿用上次的待选值。

DatePicker 与 TimePicker 的 RangeRef.WithInputIDs 按起止端分别设置输入 ID，空参数沿用后缀 -start 或 -end。组件根 ID 不随输入 ID 变化。两端通过同一个 Scope 校验冲突，SSR、描述符和 Ref 使用同一组 ID。

DatePicker 的 `ShowWeek` 独立于选择单位。单值、多选和范围使用同一表头图标声明，DatePicker 与 TimePicker 用 `PreviewValue: option.Some(false)` 关闭悬停输入预览。Calendar、DatePicker 和 TimePicker 共用 `date.ClockPolicy`。省略时钟且未给 Now 时沿用 UTC，显式 Now 默认保持快照。`ClockBrowser` 在接管后使用浏览器当地时间，`ClockZone` 要求显式 IANA Zone。时钟仅提供当前时间，不转换已选业务值。

已选业务值可用 date.Zoned 指定 IANA 时区。DatePicker 与 TimePicker 空值首次选择可用 ValueKind 和 ValueZone 指定同一策略。服务端按 time.LoadLocation 读取偏移，浏览器使用 Intl。两端共享本地时间与瞬时的换算算法，重复小时优先原偏移，整分钟以外的偏移不参与运算。

## 轮播和富内容截断

Carousel 的 `Rows` 和 `SlidesPerRow` 定义每张幻灯片的行列数，索引与回调以分组为单位。`Breakpoint.Unslick` 在对应断点展示原始内容并停止计时，离开断点后恢复轮播。`PrevArrow` 和 `NextArrow` 接受内容或转发按钮属性的 `element.Renderer`。原片与克隆各自持有组件实例。`CustomPaging` 的索引从零开始，指示器向实际可点击的元素转交属性。`AppendDots` 把属性转交给单个根元素，全部指示器在同一父节点下各渲染一次。

Carousel 的 `Responsive` 以 `MaxWidth` 像素为上界，优先使用最小的匹配断点。`VariableWidth` 使用各 `Slide.Width` 的像素值。`LazyLoad` 控制已准备内容的实际挂载，`AsNavFor` 接收另一实例的 Ref。Typography 的 `EllipsisConfig.Measurement` 可为每个富内容子节点声明等尺寸探针，省略时浏览器使用原准备内容的惰性副本。截断保留完整 Go 子节点，Tooltip 使用独立内容角色显示全文。
