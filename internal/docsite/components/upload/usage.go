package uploaddemo

const UploadExample = `// Binary files use a normal net/http multipart endpoint.
mux.HandleFunc("/upload", func(w http.ResponseWriter, r *http.Request) {
    r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
    if err := r.ParseMultipartForm(1 << 20); err != nil {
        http.Error(w, "invalid upload", http.StatusBadRequest); return
    }
    defer r.MultipartForm.RemoveAll()
    file, header, err := r.FormFile("attachment")
    if err != nil { http.Error(w, "file required", 400); return }
    defer file.Close()
    // Validate and store file here. header.Filename is untrusted input.
    _ = header
    w.Header().Set("Content-Type", "application/json")
    io.WriteString(w, "{\"ok\":true}")
})
upload.New(upload.Props{
    ID: "project-upload", Action: "/upload", Name: option.Some("attachment"),
    Accept: ".txt", Multiple: option.Some(true),
    MaxCount: option.Some(2.0),
}, button.New(button.Props{}, antgo.Text("选择文件")))`

const UploadInputExample = `name := expr.Get(expr.Value(), expr.Literal("name"))
upload.New(upload.Props{
    ID: "routed-upload", Name: option.Some("attachment"),
    Multiple: option.Some(true),
    ActionResolve: expr.If(expr.Call("includes", name, expr.Literal("report-")),
        expr.Literal("/upload/report"), expr.Literal("/upload/other")),
    DataResolve: expr.Object(map[string]expr.Expression{
        "originalName": name,
        "bytes": expr.Get(expr.Value(), expr.Literal("size")),
    }),
}, button.New(button.Props{}, antgo.Text("按文件上传")))
// Directory/Pastable 使用 option.Some(true)。
// AcceptConfig.Filter 在 uid 分配前读取 File 元信息；Action/Data 读取原始文件。`

const UploadPictureExample = `photo, err := upload.NewFile(upload.FileInfo{
    UID: "photo", Name: "photo.svg", Status: option.Some(upload.Done),
    Type: option.Some("image/svg+xml"),
    URL: option.Some("/upload-samples/scenery.svg"),
    ThumbURL: option.Some("/upload-samples/scenery.png"),
})
if err != nil { return err }
upload.New(upload.Props{
    ID: "photos", Action: "/upload", ListType: upload.PictureCard,
    DefaultFileList: option.Some([]upload.File{photo}),
    ShowUploadListConfig: &upload.ListConfig{ShowDownloadIcon: option.Some(true)},
}, button.New(button.Props{}, antgo.Text("选择图片")))
// 不声明 OnPreview 时，预览保持原生 _blank 链接。
// 不声明 OnDownload 时，仅使用 file.url 打开下载目标。`

const UploadContentExample = `renderer, err := upload.NewRenderer("/queries/attachments/render", upload.Props{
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
// ItemRender 可采用 info.Origin 一次，并用 info.Actions 创建真实动作按钮。
// Renderer 只更新 Go 列表内容，文件列表、File 与 XHR 仍由原 Upload 控制器管理。`

const UploadAsyncExample = `processor, err := upload.NewProcessor("/queries/attachments/decide", upload.ProcessorConfig{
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
// Processor 只接收元信息。原始文件仍通过 Action 的 multipart handler 上传。
// BeforeInput.FileList 为 []value.Value；逐项保留元信息，后续成员可以尚无 UID。`

const UploadRequestExample = `processor, err := upload.NewProcessor("/queries/attachments/request", upload.ProcessorConfig{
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
        bytes, ok := info.Size.Get()
        if !ok { return nil, fmt.Errorf("missing file size") }
        return map[string]any{"originalName": info.Name, "bytes": bytes, "uid": info.UID}, nil
    },
})
if err != nil { return err }
mux.Handle(processor.Path(), app.EventHandler(processor))
upload.New(upload.Props{
    ID: "attachments", Name: option.Some("attachment"),
    Multiple: option.Some(true), Processor: processor,
}, button.New(button.Props{}, antgo.Text("选择附件")))
// Action/Data 按原生顺序读取同一个原始文件的元信息，不接收文件字节。
// Action 或 Data 返回错误时，本批次不发送 multipart。`

const UploadTransformExample = `processor, err := upload.NewProcessor("/queries/attachments/transform", upload.ProcessorConfig{
    Version: "attachment-transform-v1",
    Transform: func(ctx context.Context, data upload.BeforeInput) (*upload.FileTransform, error) {
        info, err := data.File.Info()
        if err != nil { return nil, err }
        return &upload.FileTransform{
            URL: "/transform-file", Headers: map[string]string{"X-Transform-App": "attachments"},
            File: &upload.TransformFileInfo{Name: "processed-" + info.Name, Type: "text/plain"},
        }, nil
    },
})
if err != nil { return err }
mux.Handle(processor.Path(), app.EventHandler(processor))
// /transform-file 是普通 net/http multipart handler：FormFile("file") 读取原文件，
// FormValue("metadata") 解码 {file: upload.File, fileList: []value.Value}，响应真实转换字节。
upload.New(upload.Props{ID: "attachments", Action: "/upload", Name: option.Some("attachment"), Processor: processor},
    button.New(button.Props{}, antgo.Text("选择文件")))
// 不声明 File 时使用响应 Blob；声明 File 时按 Name/Type/LastModified 创建真实 File。
// Action/Data 继续读取原始文件元信息，最终 multipart 发送转换后的文件。`

const UploadCustomRequestExample = `processor, err := upload.NewProcessor("/queries/attachments/request", upload.ProcessorConfig{
    Version: "attachment-request-v1",
    CustomRequest: func(ctx context.Context, data upload.RequestInput) (upload.RequestPlan, error) {
        return upload.RequestPlan{Mode: upload.StreamRequest, Source: &upload.RequestStreamSource{
            URL: "/attachment-stream", Headers: map[string]string{"X-Request-App": "attachments"},
        }}, nil
    },
})
if err != nil { return err }
mux.Handle(processor.Path(), app.EventHandler(processor))
mux.HandleFunc("/attachment-stream", func(w http.ResponseWriter, r *http.Request) {
    r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
    if err := r.ParseMultipartForm(1 << 20); err != nil { http.Error(w, "invalid multipart", 400); return }
    defer r.MultipartForm.RemoveAll()
    file, _, err := r.FormFile("file")
    if err != nil { http.Error(w, "file required", 400); return }
    defer file.Close()
    digest := sha256.New()
    size, err := io.Copy(digest, file)
    if err != nil { http.Error(w, "read failed", 400); return }
    writer := upload.NewRequestStreamWriter(w)
    if err := writer.Progress(option.Some(25.0)); err != nil { return }
    if err := writer.Success(map[string]any{"size": size, "sha256": hex.EncodeToString(digest.Sum(nil))}); err != nil { return }
})
// 这里的进度表示服务端业务处理进度。DefaultRequest 则交回真实原生 XHR 上传。
upload.New(upload.Props{ID: "attachments", Action: "/upload", Name: option.Some("attachment"), Processor: processor},
    button.New(button.Props{}, antgo.Text("选择文件")))`

const UploadPreviewExample = `upload.New(upload.Props{
    ID: "attachments", Action: "/upload", Name: option.Some("attachment"),
    ListType: upload.Picture,
    PreviewFile: &upload.PreviewFileSource{
        URL: "/preview-file", Headers: map[string]string{"X-Preview-App": "attachments"},
    },
    IsImageURL: expr.Call("includes", expr.Get(expr.Value(), expr.Literal("name")), expr.Literal("as-image")),
}, button.New(button.Props{}, antgo.Text("选择文件")))
// /preview-file 是普通 net/http multipart handler：file 是真实 originFileObj，
// metadata 是 JSON {file: ComputedValue}，可解码为 struct{File upload.File}。
// 读取文件后响应 JSON 字符串，例如 json.NewEncoder(w).Encode("/previews/file.svg")。
// PreviewFile 更新缩略图，不额外发出 OnChange；原生 effect 可能为新文件记录再次请求。`

const UploadRefExample = `ref := upload.NewRef("attachments")
captured := state.New("attachment-snapshot", []upload.File{})
upload.New(upload.Props{Ref: ref, BeforeUpload: upload.BeforeRule{Decision: upload.Keep}},
    button.New(button.Props{}, antgo.Text("选择文件")))
// uid 来自当前实例的 OnChange；它只选择浏览器中仍存活的真实 File。
file := ref.File(uid)
button.New(button.Props{OnClick: event.Do[button.Click](
    ref.OnBatchStart([]upload.BatchStartFile{{File: file, ParsedFile: &file}}),
    ref.OnProgress(option.Some(40.0), file),
    upload.Capture(ref.GetFileList(), captured),
)}, antgo.Text("开始处理并捕获列表"))
// OnSuccess(body, file) 与 OnError(err, body, file) 调用原生列表更新，不发送上传请求。
// 完成真实默认上传后，才可传 ref.XHR(uid) 给 OnSuccess；元数据不能创建 XHR。
// ref.ID() 是隐藏文件输入框；ref.RootID() 是实际 nativeElement 的根 ID。`

const UploadProgressExample = `upload.New(upload.Props{
    ID: "attachments", Action: "/upload", Name: option.Some("attachment"),
    Progress: &progress.Props{
        ShowInfo: option.Some(true),
        Size: progress.SizePair{Width: 288.0, Height: option.Some(14.0)},
        StrokeLinecap: "butt",
        StrokeColor: progress.Gradient{{Position: "0%", Color: "#13c2c2"}, {Position: "100%", Color: "#722ed1"}},
        Success: &progress.SuccessOptions{Percent: option.Some(20.0), StrokeColor: "#52c41a"},
        Attrs: templ.Attributes{"aria-label": "附件处理进度"},
    },
}, button.New(button.Props{}, antgo.Text("选择文件")))
// Progress 使用原生 progressProps 的最终百分比，沿用真实 Progress 控件。
// FormatTemplate / RoundingMode 在浏览器同步运行；Go 回调需显式 Upload Renderer。
renderer, err := upload.NewRenderer("/queries/attachments/progress", upload.Props{
    ID: "formatted-attachments", Action: "/upload",
    Progress: &progress.Props{
        ShowInfo: option.Some(true), Steps: option.Some(7.0),
        Format: func(percent, success float64) content.Node {
            return content.Text(fmt.Sprintf("已处理 %.1f%%", percent))
        },
        Rounding: func(step float64) float64 { return math.Floor(step) + 1 },
    },
}, upload.RendererConfig{Version: "attachment-progress-v1"})
if err != nil { return err }
mux.Handle(renderer.Path(), app.EventHandler(renderer))
renderer.Upload(button.New(button.Props{}, antgo.Text("选择文件")))`

const UploadDefaultOptionsExample = `CustomRequest: func(ctx context.Context, data upload.RequestInput) (upload.RequestPlan, error) {
    return upload.RequestPlan{Mode: upload.DefaultRequest, DefaultOptions: &upload.DefaultRequestOptions{
        Action: option.Some("/upload/documents"), Filename: option.Some("document"), Method: option.Some("put"),
        Data: option.Some[any](map[string]any{"count": 0, "approved": false, "tags": []string{"alpha", "beta"}}),
        Headers: option.Some(map[string]*string{"X-Requested-With": nil}),
        WithCredentials: option.Some(false),
    }}, nil
},
// 不指定的选项继承原 post 配置；Data/Headers 显式空对象整体清空，不与原配置合并。
// 文件与回调仍交给真实默认 XHR，不能通过 DefaultOptions 替换浏览器文件能力。`
