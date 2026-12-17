# Upload

`upload.New` 渲染文件选择器与文件列表，`ListType` 支持 `Text`、`Picture`、`PictureCard` 和 `PictureCircle`。`upload.NewDragger` 使用相同的 `Props`，通过可选的 `Height` 设置拖放区域高度。子内容直接使用真实 Go/templ 组件，不提供浏览器 HTML 渲染回调。

```go
files := state.New("attachments", []upload.File{})
upload.New(upload.Props{
    ID: "attachments", Action: "/upload", Name: option.Some("attachment"),
    Bind: state.Bind(files), Accept: ".txt",
    Multiple: option.Some(true), MaxCount: option.Some(2.0),
}, button.New(button.Props{}, antgo.Text("选择文件")))
```

为 `Action` 注册普通 `net/http` handler。浏览器以 `multipart/form-data` 发送原始文件；`event.Endpoint` 接收 JSON 组件回调，不接收文件二进制。省略 `Name` 时使用 `file`，`option.Some("")` 保留显式空名称。`Method`、`Headers`、`Data` 和 `WithCredentials` 配置上传请求。文档演示的 handler 限制请求大小，读取真实字节并返回 SHA-256。服务端应校验文件大小、内容和存储位置，不直接把上传文件名作为存储路径。

`FileList`、`DefaultFileList`、`Bind` 与 Form 字段分别声明文件列表的状态归属。Bind 和 Form 的值类型是 `[]upload.File`。浏览器 `File`、`Blob` 和正在执行的 XMLHttpRequest 能力留在控制器中，原始文件通过 multipart 上传。Go 值保留原 source 的文件元信息字段，其中 `ThumbURL` 可以包含预览内容的 data URL 字符串。`File.Info()` 读取已知字段的类型化值，`File.Value()` 保留全部原始元信息属性。`FileInfo.Response` 和 `Error` 使用 `value.Value`，区分对象、字符串、null 和字段缺失。初始记录通过 `NewFile(FileInfo{UID: ..., Name: ...})` 创建，并处理返回的错误。

列表变化、上传进度和请求完成时，`OnChange` 接收 `Change{File, FileList, Event}`；进度回调包含 `Event`。`OnDrop` 接收可序列化的 DOM 事件快照，不包含文件字节。`OnPreview` 和 `OnDownload` 接收 `FileEvent`。

图片列表可用 `FileInfo.URL` 指定原图或下载目标，用 `ThumbURL` 指定缩略图。`ThumbURL` 是 URL 元数据，也可以是原算法生成的 data URL；GIF 的原始 FileReader 路径同样如此，该字符串会随模型和 Go 回调保留。本地选择的真实 File/Blob 在 `ThumbURL` 未指定时使用固定上游默认算法生成缩略图；显式空字符串或 null 不触发生成，普通元信息记录也不会凭空生成本地图片。非图片文件保留文件图标。默认算法处理 PNG 等图片时会临时使用 blob URL，严格 CSP 需要允许 `img-src blob:`。

`ShowUploadListConfig: &upload.ListConfig{...}` 配置 `ShowRemoveIcon`、`ShowPreviewIcon`、`ShowDownloadIcon`，三项均使用 `option.Value[bool]`。它与 `ShowUploadList` 互斥，包括显式 false/null。缺省预览开启、下载关闭，删除随 disabled 决定。PictureCard/PictureCircle 的选择入口位于列表末尾，动作顺序为预览、下载、删除。

声明 `OnPreview` 时阻止链接默认行为并发送真实文件元信息；未声明时保留指向 `url` 或 `thumbUrl` 的 `_blank` 链接及 `noopener noreferrer`。声明 `OnDownload` 时由 Go 回调处理；未声明时仅在 `file.url` 存在时使用 `window.open(file.url, "_blank", "noopener")`，不会把 `thumbUrl` 当成下载 URL。下载图标只在 done 状态且显式开启时显示。禁用文件选择不会禁用图片预览。

三个显示开关也可分别使用 `ShowRemoveIconResolve`、`ShowPreviewIconResolve`、`ShowDownloadIconResolve` 同步表达式，直接读取当前文件元信息；每个表达式与对应的 `option.Value[bool]` 开关互斥。`ListConfig.Extra`、`PreviewIcon` 和 `RemoveIcon.Node`、`DownloadIcon.Node` 接受 `content.Node`，保留文本、数字、bool、null 与未指定值。纯 scalar 配置由浏览器直接更新。

持续或逐文件的 Go 内容使用显式 `NewRenderer`。`ExtraRender`、`PreviewIconRender` 返回 `content.Node`；`RemoveIconRender`、`DownloadIconRender` 返回 `ActionIcon`；`Props.IconRender` 接收文件与 ListType，`Props.ItemRender` 接收文件、当前列表、原始 Origin 和三个动作。普通 `New` 不执行这些持续回调，也不接纳需要持续挂载的 Go 列表内容，会明确要求 Renderer。

```go
renderer, err := upload.NewRenderer("/queries/attachments/render", upload.Props{
    ID: "attachments", Action: "/upload", Name: option.Some("attachment"),
    ShowUploadListConfig: &upload.ListConfig{
        ExtraRender: func(ctx context.Context, file upload.File) (content.Node, error) {
            role, ok := upload.ContentRole(ctx)
            if !ok { return content.Node{}, fmt.Errorf("missing Upload content role") }
            return content.View(input.New(input.Props{
                ID: role.PhysicalOwner + "-note", Key: key.String("note"),
                Bind: state.Bind(state.New(role.PhysicalOwner + "-model", "文件备注")),
            })), nil
        },
    },
}, upload.RendererConfig{Version: "attachments-v1"})
if err != nil { return err }
mux.Handle(renderer.Path(), app.EventHandler(renderer))
renderer.Upload(button.New(button.Props{}, antgo.Text("选择文件")))
```

Renderer 的稳定 ID 与非空 Version 标识服务端声明；`.Upload(children...)` 和 `.Dragger(height, children...)` 使用相同的文件控制器。新增文件、状态变化和列表变化按实际槽位请求 Go 内容，Query 不接管文件列表或原生 File/XHR。内容回调与返回组件渲染时均可读取 `ContentRole(ctx)`：`Owner` 是公开 Upload ID，`PhysicalOwner` 是当前文件与槽位的稳定身份，`Part` 标识槽位，`File` 保留完整元信息。交互组件的 ID 和模型名可据 PhysicalOwner 派生，保持同文件更新及 Region 恢复时的绑定身份。

`ItemRenderInfo.Origin` 是默认真实条目，可采用一次，包含默认动作和 Tooltip；不采用时由业务自行组织完整条目。`Actions.Preview`、`Download`、`Remove` 是原 Upload 的 `event.Action`，可用 `event.Do[button.Click]` 接到 Go Button。`ActionIcon.OnClick` 要求 Node 渲染为单个真实元素根节点；该点击先执行 Upload 动作，再发出图标回调，回调收到完整 `File` 和实际动作 Button 的 DOM 事件快照。scalar/null 图标不能挂载该回调。

`BeforeUpload` 使用同步 `BeforeRule`：`Upload` 发送请求，`Keep` 只加入列表，`Ignore` 既不加入列表也不发送请求。`Resolve` 以 `{file, fileList}` 元信息为输入计算 `expr.Expression`。`OnRemove` 使用 `RemoveRule`，以单个文件元信息为输入，只有返回 `false` 才会否决删除。这些规则在对应的浏览器动作之前执行，不是 HTTP 回调。`MaxCount=1` 用新文件替换旧条目；更大的上限裁剪可见列表，但不会阻止每个选中文件的上传请求。

需要服务端判断时，使用显式 `NewProcessor`，将其 Query handler 注册到 `app.EventHandler`，再通过 `Props.Processor` 接入。`ProcessorConfig.BeforeUpload` 返回 `Upload`、`Keep` 或 `Ignore`；返回错误按原生拒绝处理，文件保留在列表且不上传。`OnRemove` 返回 false 否决删除，返回错误时保留文件并报告实际错误。两种回调可只配置一种，与对应的旧同步规则互斥；未由 Processor 提供的另一种规则仍可单独配置。

```go
processor, err := upload.NewProcessor("/queries/attachments/decide", upload.ProcessorConfig{
    Version: "attachments-policy-v1",
    BeforeUpload: func(ctx context.Context, data upload.BeforeInput) (upload.BeforeDecision, error) {
        info, err := data.File.Info()
        if err != nil { return "", err }
        if strings.HasSuffix(info.Name, ".ignore.txt") { return upload.Ignore, nil }
        if strings.HasSuffix(info.Name, ".keep.txt") { return upload.Keep, nil }
        return upload.Upload, nil
    },
})
if err != nil { return err }
mux.Handle(processor.Path(), app.EventHandler(processor))
upload.New(upload.Props{
    ID: "attachments", Action: "/upload", Name: option.Some("attachment"),
    Multiple: option.Some(true), Processor: processor,
}, button.New(button.Props{}, antgo.Text("选择文件")))
```

Processor 的非空 Version 标识捕获的 Go 声明，可由多个 Upload 实例共用。`BeforeInput.File` 是当前已分配 UID 的 `upload.File`；`FileList` 是 `[]value.Value`，逐成员保留原始元信息。固定原生实现逐个分配 UID 后立即调用 Before，因此首个回调中的后续成员可以尚无 UID，不能补造身份。同一批文件的判断并行进行，全部完成后按原选择顺序加入列表并开始允许的上传；Go 收不到 File、Blob 或 XHR 能力，也不转换上传字节。卸载实例取消其未完成判断，旧响应不会重新创建文件条目。Processor 与 Go 内容 Renderer 可同时使用，各自负责决策与内容更新。

`ProcessorConfig.Action func(context.Context, File) (string, error)` 和 `Data func(context.Context, File) (map[string]any, error)` 支持按文件异步计算上传 URL 与附加字段。原始文件依次经过 Before、Action、Data，多个文件仍并行准备；这些回调接收同一个原始 File 的元信息，不接收 Before 转换后的内容或文件字节。Action/Data 全部完成后才提交本批次。任一个 Action 或 Data 返回错误时，本批次不发送 multipart、不提前改变列表，并报告真实错误；后续可重新选择文件。

```go
processor, err := upload.NewProcessor("/queries/attachments/request", upload.ProcessorConfig{
    Version: "attachment-request-v1",
    Action: func(ctx context.Context, file upload.File) (string, error) {
        info, err := file.Info()
        if err != nil { return "", err }
        if strings.HasPrefix(info.Name, "report-") { return "/upload/reports", nil }
        return "/upload/attachments", nil
    },
    Data: func(ctx context.Context, file upload.File) (map[string]any, error) {
        info, err := file.Info()
        if err != nil { return nil, err }
        return map[string]any{"originalName": info.Name, "uid": info.UID}, nil
    },
})
if err != nil { return err }
mux.Handle(processor.Path(), app.EventHandler(processor))
upload.New(upload.Props{ID: "attachments", Name: option.Some("attachment"), Processor: processor},
    button.New(button.Props{}, antgo.Text("选择附件")))
```

同一 Processor 可配置 BeforeUpload、OnRemove、Action、Data 中的一项或多项。配置 Action 回调时，组件不能同时提供非空静态 `Action` 或 `ActionResolve`；配置 Data 回调时，不能同时提供非 nil 静态 `Data`（包括空 map）或 `DataResolve`。Action 返回空字符串时保留原值，Data 返回 nil map 时按空对象处理。附加字段由原生 FormData 规则发送，原始文件仍由标准 multipart handler 接收。关闭或替换 Upload 实例会取消未完成的配置请求，旧回包不影响恢复后的实例。

`ProcessorConfig.Transform func(context.Context, BeforeInput) (*FileTransform, error)` 声明真实文件转换。Go Query 仍只接收元信息，返回 `FileTransform{URL, Headers, WithCredentials, File}`；浏览器随后向 URL 发送独立的 POST FormData，其中 `file` 是真实原文件，`metadata` 是 JSON `{file: ComputedValue, fileList: []ComputedValue}`。普通 Go handler 通过 `FormFile("file")` 读取字节，元信息可解码到匿名结构体的 `File upload.File`、`FileList []value.Value`，响应体直接返回转换后的二进制。

```go
Transform: func(ctx context.Context, data upload.BeforeInput) (*upload.FileTransform, error) {
    info, err := data.File.Info()
    if err != nil { return nil, err }
    return &upload.FileTransform{
        URL: "/transform-file",
        Headers: map[string]string{"X-Transform-App": "attachments"},
        File: &upload.TransformFileInfo{Name: "processed-" + info.Name, Type: "text/plain"},
    }, nil
},
```

转换 handler 应使用 `MaxBytesReader` 限制整个请求，调用 `ParseMultipartForm`，并关闭文件及清理临时 multipart 数据。URL 接受 HTTP(S) 地址或同源绝对路径，自定义 Headers 和 WithCredentials 用于这个转换请求。它与最终 `Action` 指向的 multipart 上传是两次真实请求，文件字节不经过 JSON event 传输。

Transform 返回 nil 跳过转换；`File` 未指定时取响应 Blob，原 processFile 按原文件名和 type 创建上传文件；指定 `TransformFileInfo` 时按 Name、Type 与可选 LastModified 创建真实 File，空字符串和 LastModified 的存在性保留。Transform 可与同步 BeforeRule 或 Processor.BeforeUpload 组合，只有允许上传的文件继续转换，Keep/Ignore 不发转换请求；转换错误按原拒绝路径保留为未上传项。之后的 Action/Data 继续接收原始文件元信息，最终 multipart 发送实际转换结果，默认缩略图也使用实际解析后的 File。卸载会取消转换网络请求并释放本实例的文件能力，旧回包不能恢复已经关闭的实例。

自定义上传请求使用 `ProcessorConfig.CustomRequest func(context.Context, RequestInput) (RequestPlan, error)`。它在准备文件之后读取实际 parsed File，以及原请求的 Action、Filename、Method、Data、Headers 与 WithCredentials；Data/Headers 使用 `value.Value`，WithCredentials 使用 `option.Value[bool]` 保留省略、null、false 与 true。返回 `RequestPlan{Mode: upload.DefaultRequest}` 时交回真实原生 XHR，上传进度、请求头、附加字段和 XHR 回调值沿用原规则。

```go
CustomRequest: func(ctx context.Context, data upload.RequestInput) (upload.RequestPlan, error) {
    return upload.RequestPlan{
        Mode: upload.StreamRequest,
        Source: &upload.RequestStreamSource{
            URL: "/request-stream",
            Headers: map[string]string{"X-Request-App": "attachments"},
        },
    }, nil
},
```

`StreamRequest` 的 Source 指定流接口 URL、请求头与 WithCredentials。浏览器发送 POST FormData，`file` 是真实 parsedFile，`metadata` 是 JSON `{file: ComputedValue, options: ComputedValue}`；options 保留本次原生 post 的请求配置。普通 Go handler 应限制请求大小、解析 multipart、关闭文件并调用 `MultipartForm.RemoveAll()`。接收 metadata 时可使用 `struct{ File upload.File; Options value.Value }`，处理期间通过 `r.Context().Done()` 观察实际取消。

`upload.NewRequestStreamWriter(w)` 逐帧写入并 Flush NDJSON。`Progress(option.Some(25.0))` 表示服务器业务处理进度；省略、null 与特殊数值使用 option 的原始存在性。`Success(body)` 直接把 body 交给原 onSuccess，`Error(err, body)` 直接交给原 onError；Go error 编码为 `{name: "Error", message: ...}`，其它值保留原类型。流成功不伪造 XMLHttpRequest，回调中的 xhr 保持未定义。writer 允许多帧，Success 也不会关闭 writer；后续进度继续按原回调规则更新状态。EOF 本身不产生成功事件，未发 Success 的条目保留处理中状态。

Provider 可声明 `config.UploadConfig{CustomRequest: processor}`。组件的 Processor 只有配置了 CustomRequest 才覆盖 Provider 的请求来源，其它 Processor 回调继续按各自角色执行。`Ref.Abort` 取消当前真实请求句柄，保持原文件列表语义；删除或卸载组件也会取消相应请求。默认 XHR 与流请求共用原文件状态，不建立另一份业务队列。

`RequestPlan{Mode: upload.DefaultRequest, DefaultOptions: ...}` 可在交回默认 XHR 前覆盖请求选项。`DefaultRequestOptions` 的 Action、Filename、Method、Data、Headers 与 WithCredentials 均使用 `option.Value`：省略继承原 post 选项，null、空字符串、空对象及 false 保留其原始存在性。Data 与 Headers 整体替换，空对象会清空原对象；Headers 中值为 nil 的条目明确抑制该请求头，例如 `X-Requested-With`。未抑制时，原默认 XHR 会自动发送 `X-Requested-With: XMLHttpRequest`。StreamRequest 不能同时声明 DefaultOptions。

```go
upload.RequestPlan{Mode: upload.DefaultRequest, DefaultOptions: &upload.DefaultRequestOptions{
    Action: option.Some("/upload/documents"), Filename: option.Some("document"),
    Method: option.Some("put"), WithCredentials: option.Some(false),
    Data: option.Some[any](map[string]any{"count": 0, "approved": false}),
    Headers: option.Some(map[string]*string{"X-Requested-With": nil}),
}}
```

覆盖后的请求继续使用实际 parsed File、原 progress/success/error 回调与 abort。组件 `Method` 接受 POST/PUT/PATCH 及对应小写值，不强制改写调用者声明。`FileInfo.Preview`、`AriaLabel`、`AriaLabelledBy` 保留可选字符串；`XHR` 和 `LastModifiedDate` 以 `value.Value` 提供存在性明确的元数据读写，它们不创建浏览器 XHR 或 Date 能力。

`Directory: option.Some(true)` 使用浏览器的目录文件选择器。相对路径保存在原始文件的 `webkitRelativePath` 中；Go 回调可通过 `File.Info().OriginFile.Lookup("webkitRelativePath")` 读取。手动上传时，`BeforeUpload` 返回 `Keep` 后发出的文件保留原始 `lastModified` 和 `webkitRelativePath`。默认 multipart 文件名仍是文件自身的 `name`，服务端需要相对路径时应通过 `DataResolve` 显式传递。

`Pastable: option.Some(true)` 按固定上游在整个文档监听文件粘贴，不以当前焦点、`disabled` 或事件已有的 `defaultPrevented` 为开关。同一文档的多个 Pastable 实例都会接收该事件；需要独立启停时，显式关闭 Pastable 或卸载该实例。文档演示只放一个粘贴实例，禁用文件选择按钮后仍可粘贴，并提供 Region 卸载/恢复开关。`Capture` 接受 bool 或字符串：true 输出空属性，false 省略属性，字符串保留原值。

`Accept` 还接受 `upload.AcceptConfig{Format, Native, Filter}`。`Format` 使用 `option.Value[string]`，只决定原生输入框的格式提示。`Native: true` 把格式选择交给浏览器，不额外过滤拖入或粘贴的文件。`Filter` 使用同步表达式，直接读取原始 File 元信息，此时尚未分配 `uid`，返回值按原生 truthiness 过滤；它与 `Native` 互斥。Provider 可声明 `Upload.AcceptConfig`，组件的 `Accept` 省略时继承，显式 `option.Some("")` 覆盖父级规则；Provider 的 `Accept` 与 `AcceptConfig` 互斥。

`ActionResolve` 和 `DataResolve` 分别计算请求 URL 与附加数据对象，与静态 `Action`、`Data` 互斥。两者直接读取原始 File 元信息，在 BeforeUpload 之后、解析上传内容之前依次执行，输入不是 `{file, fileList}`。同批文件可以选择不同路由和字段，上传字节仍通过标准 multipart handler 接收。

```go
name := expr.Get(expr.Value(), expr.Literal("name"))
upload.New(upload.Props{
    ID: "routed", Name: option.Some("attachment"), Multiple: option.Some(true),
    ActionResolve: expr.If(expr.Call("includes", name, expr.Literal("report-")),
        expr.Literal("/upload/report"), expr.Literal("/upload/other")),
    DataResolve: expr.Object(map[string]expr.Expression{
        "originalName": name,
        "bytes": expr.Get(expr.Value(), expr.Literal("size")),
    }),
}, button.New(button.Props{}, antgo.Text("按文件上传")))
```

显式 `Ref` 提供 `Abort(uid)` 和 `Abort()`，分别取消指定文件或全部正在执行的原生请求。删除文件和销毁组件也会取消相应请求。Upload 和子组件的稳定 Key 参与 Region 状态恢复；刷新后的服务端声明可以替换受控列表。如果 Input 等交互式 Go 子内容的点击只应操作自身，可为其 DOM `click` 监听器设置 `StopPropagation`，阻止点击继续触发文件选择器。

`Ref.ID()` 是原生文件输入框 ID，`RootID()` 是实际 Upload 包裹根 ID。`File(uid)` 与 `XHR(uid)` 只声明本实例的浏览器能力选择器，UID 可取自当前 OnChange；Go 不保存 File 或 XHR 对象，预置文件元数据也不能创建这些能力。`OnBatchStart([]BatchStartFile)`、`OnProgress(percent, file)`、`OnSuccess(body, file, xhr...)` 和 `OnError(err, body, file)` 调用原生列表更新并发出原 OnChange，本身不开始上传。BatchStart 的 ParsedFile 为 nil 时走保留分支，非 nil 时必须指向真实文件；OnSuccess 省略 xhr 保留 undefined，传入 XHRRef 则必须存在对应的真实请求。

`GetFileList()` 与 `GetNativeElement()` 是同步本地查询，通过 `upload.Capture(query, model)` 按命令顺序写入显式输出模型。前者返回 `[]upload.File`，后者返回 `NativeElementDescriptor{ID, Root, Component}`，只描述实际包裹根，不传递 DOM 对象。捕获的列表是读取结果，原 Upload 的非受控值、Bind 或 Form 仍是文件列表的唯一所有者。

```go
captured := state.New("attachment-snapshot", []upload.File{})
native := state.New("attachment-element", upload.NativeElementDescriptor{})
file := ref.File(uid) // 当前 OnChange 中的 UID，能力属于 ref 对应的存活实例
button.New(button.Props{OnClick: event.Do[button.Click](
    ref.OnProgress(option.Some(40.0), file),
    upload.Capture(ref.GetFileList(), captured),
    upload.Capture(ref.GetNativeElement(), native),
)}, antgo.Text("更新进度并捕获结果"))
input.New(input.Props{ReadOnly: true, Bind: state.Field[string](native, state.Path("id"))})
```

`PreviewFile: &upload.PreviewFileSource{URL, Headers, WithCredentials}` 使用自定义 HTTP 缩略图来源。浏览器发送 POST FormData：`file` 是当时真实的 `originFileObj` File/Blob，`metadata` 是 JSON `{file: ComputedValue}`，不包含 fileList。普通 `net/http` handler 限制请求大小、解析 multipart、关闭文件并清理临时数据后，响应 JSON 字符串，例如 `json.NewEncoder(w).Encode("/previews/document.svg")`；空字符串是有效结果。预览字节不经过 JSON，返回的 URL 字符串仍是可编码的 ThumbURL 元数据。

默认图片缩略图在解码失败时返回空结果，并清理临时画布和对象 URL。根据 URL 扩展名判断图片时忽略查询参数和片段。

自定义预览沿原 picture 系列 effect 执行：需要真实文件能力且 ThumbURL 未指定。预置元数据没有真实 File 时不请求；ThumbURL 已存在时（包括显式空字符串）也不请求。上传进度或完成会产生新文件记录，因此同一 UID 可以再次请求，不能假定只调用一次。结果只更新现有列表的 ThumbURL，不额外触发 OnChange。移除文件或卸载所属 Upload 会取消未完成预览；`Ref.Abort` 仍只取消上传请求。

`IsImageURL` 接收同步表达式，直接读取当前文件元数据，结果按 JavaScript truthiness 选择原图片和图标分支，SSR 预置列表也使用同一规则。它不控制 PreviewFile 是否请求。例如按名称决定文字文件显示图片、PNG 显示文件图标：

```go
IsImageURL: expr.Call("includes",
    expr.Get(expr.Value(), expr.Literal("name")), expr.Literal("as-image")),
```

`Props.Progress` 直接使用 `*progress.Props` 配置上传条目内的真实 Progress，保留尺寸类型、有序 Gradient、Success、分段、文字位置、ARIA 和五个语义部位。原 Upload 先提供文件 percent，再展开 Progress 配置，显式声明的 Percent 或 Type 因此仍有原生覆盖顺序。主 Bind 不允许另建百分比所有者；Success.Bind 可独立绑定已完成的成功部分。

```go
Progress: &progress.Props{
    ShowInfo: option.Some(true),
    Size: progress.SizePair{Width: "100%", Height: option.Some(14.0)},
    StrokeLinecap: "butt",
    StrokeColor: progress.Gradient{
        {Position: "0%", Color: "#13c2c2"},
        {Position: "100%", Color: "#722ed1"},
    },
    Success: &progress.SuccessOptions{Percent: option.Some(20.0), StrokeColor: "#52c41a"},
    Attrs: templ.Attributes{"aria-label": "文件处理进度"},
},
```

`FormatTemplate` 和 `RoundingMode` 继续使用 Progress 自己的浏览器规则，不为进度文字或分段取整发送 Go 请求。任意 Go `Format`、`Rounding` 或 `ResolveSemantic` 则通过显式 `upload.NewRenderer` 读取当前真实 Progress 输入并持续求值，不把 Go 函数编码成客户端函数，也不预先采样有限的百分比。响应更新已有 Progress 控件及其格式内容，文件列表和 File/XHR 仍由原 Upload 实例持有。格式内容中的真实 Go 组件使用当前内容角色派生稳定身份与模型。

当前覆盖文本与三种图片列表、默认与 HTTP 自定义缩略图、图片判定和预览/下载/删除动作，以及文件选择与拖放、multipart 请求、同步与 Go HTTP 元信息决策、数量限制、Bind/Form、Go 子内容、Region 取消请求、目录、粘贴、Accept 对象、按文件计算 Action/Data、真实二进制转换，以及 Go 请求计划、默认 XHR 代理与 NDJSON 结果流。显式 Renderer 提供 Go 列表槽位、图标和 ItemRender；完整 API 组合仍按 coverage 推进。浏览器的 `accept` 选择提示不能替代服务端校验。
