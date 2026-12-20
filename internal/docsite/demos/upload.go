package demos

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/icons"
	"image"
	"image/color"
	"image/png"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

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

func uploadColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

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

func UploadContentScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	makeFile := func(uid, name, media, url, thumb string) (upload.File, error) {
		return upload.NewFile(upload.FileInfo{UID: uid, Name: name, Type: option.Some(media), URL: option.Some(url), ThumbURL: option.Some(thumb), Status: option.Some(upload.Done)})
	}
	photo, err := makeFile("content-photo", "photo.svg", "image/svg+xml", "/upload-samples/scenery.svg", "/upload-samples/scenery.png")
	if err != nil {
		return nil, err
	}
	locked, err := makeFile("content-locked", "locked.txt", "text/plain", "/upload-samples/notes.txt", "")
	if err != nil {
		return nil, err
	}
	noDownload, err := makeFile("content-no-download", "no-download.txt", "text/plain", "/upload-samples/notes.txt", "")
	if err != nil {
		return nil, err
	}
	feedback := state.New("upload-content-feedback", "点击动作后显示 Go 收到的完整文件元信息")
	iconFeedback := state.New("upload-content-icon-feedback", "自定义图标点击后显示实际 Button 事件")
	callback := func(kind string) (event.Binding[upload.FileEvent], error) {
		endpoint, err := event.NewEndpoint[upload.FileEvent]("/events/upload-content/"+kind, func(_ context.Context, data upload.FileEvent) (event.Result, error) {
			raw, err := data.File.Value().JSON()
			if err != nil {
				return event.Result{}, err
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, kind+"\n"+string(raw)))}}, nil
		})
		if err != nil {
			return event.Binding[upload.FileEvent]{}, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	preview, err := callback("preview")
	if err != nil {
		return nil, err
	}
	download, err := callback("download")
	if err != nil {
		return nil, err
	}
	iconClick := func(kind string) (event.Binding[upload.IconClick], error) {
		endpoint, err := event.NewEndpoint[upload.IconClick]("/events/upload-content/"+kind+"-icon", func(_ context.Context, data upload.IconClick) (event.Result, error) {
			raw, err := json.Marshal(data)
			if err != nil {
				return event.Result{}, err
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(iconFeedback, kind+"\n"+string(raw)))}}, nil
		})
		if err != nil {
			return event.Binding[upload.IconClick]{}, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	removeClick, err := iconClick("remove")
	if err != nil {
		return nil, err
	}
	downloadClick, err := iconClick("download")
	if err != nil {
		return nil, err
	}
	resultField := func(id string, model state.Ref[string], label string) templ.Component {
		return input.TextArea(input.TextAreaProps{ID: id, Bind: state.Bind(model), ReadOnly: true, Rows: option.Some(4), Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "100%"}})
	}
	name := expr.Get(expr.Value(), expr.Literal("name"))
	scalar := uploadProps("upload-content-scalar-control", registerUploadMultipart(mux, "content/scalar"), "content-scalar")
	scalar.ListType, scalar.Multiple = upload.PictureCard, option.Some(true)
	scalar.DefaultFileList = option.Some([]upload.File{photo, locked, noDownload})
	scalar.OnPreview, scalar.OnDownload = preview, download
	scalar.ShowUploadListConfig = &upload.ListConfig{
		Extra:                   content.Text("本地计算"),
		ShowPreviewIconResolve:  expr.Call("includes", name, expr.Literal("photo")),
		ShowRemoveIconResolve:   expr.Call("not", expr.Call("equal", name, expr.Literal("locked.txt"))),
		ShowDownloadIconResolve: expr.Call("not", expr.Call("equal", name, expr.Literal("no-download.txt"))),
	}
	slots := uploadProps("upload-content-slots-control", registerUploadMultipart(mux, "content/slots"), "content-slots")
	slots.ListType, slots.Multiple, slots.DefaultFileList = upload.PictureCard, option.Some(true), option.Some([]upload.File{photo})
	slots.OnPreview, slots.OnDownload = preview, download
	slots.ShowUploadListConfig = &upload.ListConfig{
		ShowDownloadIcon: option.Some(true),
		ExtraRender: func(ctx context.Context, file upload.File) (content.Node, error) {
			role, ok := upload.ContentRole(ctx)
			if !ok {
				return content.Node{}, fmt.Errorf("upload content demo: missing extra role")
			}
			info, err := file.Info()
			if err != nil {
				return content.Node{}, err
			}
			status, _ := info.Status.Get()
			return content.View(element.New("span", element.Props{ID: role.PhysicalOwner + "-status", Attrs: templ.Attributes{"data-upload-content-status": string(status)}}, antgo.Text("Go："+string(status)))), nil
		},
		PreviewIconRender: func(ctx context.Context, _ upload.File) (content.Node, error) {
			return uploadContentGlyph(ctx, icons.EyeOutlined())
		},
		RemoveIconRender: func(ctx context.Context, _ upload.File) (upload.ActionIcon, error) {
			node, err := uploadContentGlyph(ctx, icons.DeleteOutlined())
			return upload.ActionIcon{Node: node, OnClick: removeClick}, err
		},
		DownloadIconRender: func(ctx context.Context, _ upload.File) (upload.ActionIcon, error) {
			node, err := uploadContentGlyph(ctx, icons.DownloadOutlined())
			return upload.ActionIcon{Node: node, OnClick: downloadClick}, err
		},
	}
	slots.IconRender = func(ctx context.Context, data upload.IconRenderInfo) (content.Node, error) {
		return uploadContentGlyph(ctx, icons.FileOutlined())
	}
	slotsRenderer, err := upload.NewRenderer("/queries/upload-content/slots", slots, upload.RendererConfig{Version: "upload-content-slots-v2"})
	if err != nil {
		return nil, err
	}
	mux.Handle(slotsRenderer.Path(), server.EventHandler(slotsRenderer))
	item := uploadProps("upload-content-item-control", registerUploadMultipart(mux, "content/item"), "content-item")
	item.Key, item.Multiple = key.String("upload-content-item-control"), option.Some(true)
	item.Bind = state.Bind(state.New("upload-content-item-files", []upload.File{locked}))
	item.OnPreview, item.OnDownload = preview, download
	item.ShowUploadListConfig = &upload.ListConfig{ShowDownloadIcon: option.Some(true)}
	item.ItemRender = func(ctx context.Context, data upload.ItemRenderInfo) (content.Node, error) {
		role, ok := upload.ContentRole(ctx)
		if !ok {
			return content.Node{}, fmt.Errorf("upload content demo: missing item role")
		}
		info, err := data.File.Info()
		if err != nil {
			return content.Node{}, err
		}
		draft := state.New(role.PhysicalOwner+"-model", "待补充说明")
		actions := element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}},
			button.New(button.Props{ID: role.PhysicalOwner + "-preview", Size: button.Small, OnClick: event.Do[button.Click](data.Actions.Preview)}, antgo.Text("预览文件")),
			button.New(button.Props{ID: role.PhysicalOwner + "-download", Size: button.Small, OnClick: event.Do[button.Click](data.Actions.Download)}, antgo.Text("下载文件")),
			button.New(button.Props{ID: role.PhysicalOwner + "-remove", Size: button.Small, OnClick: event.Do[button.Click](data.Actions.Remove)}, antgo.Text("移除此项")))
		return content.View(element.New("div", element.Props{ID: role.PhysicalOwner + "-body", Attrs: templ.Attributes{"data-upload-content-item": info.UID}, Style: semantic.Style{"border": "1px solid #d9d9d9", "border-radius": "8px", "padding": "12px", "margin-block": "8px", "width": "100%", "box-sizing": "border-box"}},
			uploadColumn(data.Origin,
				input.New(input.Props{ID: role.PhysicalOwner + "-draft", Key: key.String("draft"), Bind: state.Bind(draft), Attrs: templ.Attributes{"aria-label": "文件备注 " + info.Name}, Style: semantic.Style{"width": "100%"}}), actions))), nil
	}
	itemRenderer, err := upload.NewRenderer("/queries/upload-content/item", item, upload.RendererConfig{Version: "upload-content-item-v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(itemRenderer.Path(), server.EventHandler(itemRenderer))
	itemBody := func(revision string) templ.Component {
		return uploadColumn(element.New("span", element.Props{ID: "upload-content-item-revision"}, antgo.Text("版本："+revision)), itemRenderer.Upload(button.New(button.Props{ID: item.ID + "-choose"}, antgo.Text("新增附件"))))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/upload-content/item/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("upload-content-item-region", itemBody("1"))}}, nil
	}, event.WithRegions("upload-content-item-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), server.EventHandler(refresh))
	unmount, err := event.NewEndpoint[button.Click]("/actions/upload-content/item/unmount", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("upload-content-item-region", element.New("span", element.Props{ID: "upload-content-item-removed"}, antgo.Text("列表及 Go 内容已卸载")))}}, nil
	}, event.WithRegions("upload-content-item-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(unmount.Path(), server.EventHandler(unmount))
	return []Scenario{
		{ID: "upload-content-scalar", Title: "Scalar 内容与逐文件显示规则", Description: "默认图标与附加说明直接在浏览器显示，不使用 Renderer。photo.svg 显示预览；locked.txt 隐藏删除；no-download.txt 隐藏下载。三个规则读取当前文件元信息。", Content: uploadColumn(uploadPicker(scalar, "选择文件"), resultField("upload-content-scalar-result", feedback, "Scalar 文件动作结果"))},
		{ID: "upload-content-slots", Title: "Go 槽位、上传状态与图标点击", Description: "Extra、文件图标和三个动作图标由显式 Renderer 生成真实 Go 内容。新增文件和状态变化触发内容更新；自定义下载、删除图标的点击回调保留完整文件记录与实际 Button 事件。", Content: uploadColumn(slotsRenderer.Upload(button.New(button.Props{ID: slots.ID + "-choose"}, antgo.Text("新增文件"))), resultField("upload-content-slots-result", feedback, "Go 槽位文件动作结果"), resultField("upload-content-slots-icon-result", iconFeedback, "Go 图标点击结果"))},
		{ID: "upload-content-item", Title: "ItemRender、真实备注与 Region", Description: "每项保留一次原始 Origin，包括默认列表动作和 Tooltip；下方 Input 与三个按钮是真实 Go 组件。新增文件与同身份 Region 刷新保留绑定备注，卸载时清理内容与上传能力。", Content: uploadColumn(antgo.Region("upload-content-item-region", itemBody("0")), button.New(button.Props{ID: "upload-content-item-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份区域")), button.New(button.Props{ID: "upload-content-item-unmount", OnClick: unmount.Binding()}, antgo.Text("卸载列表")), resultField("upload-content-item-result", feedback, "条目文件动作结果"))},
	}, nil
}

func uploadContentGlyph(ctx context.Context, glyph templ.Component) (content.Node, error) {
	role, ok := upload.ContentRole(ctx)
	if !ok {
		return content.Node{}, fmt.Errorf("upload content demo: missing icon role")
	}
	return content.View(element.New("span", element.Props{ID: role.PhysicalOwner + "-glyph", Attrs: templ.Attributes{"data-upload-content-glyph": role.Part}}, glyph)), nil
}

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

func UploadInputScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	directoryPath := registerUploadMultipart(mux, "inputs/directory")
	pastePath := registerUploadMultipart(mux, "inputs/paste")
	nativePath := registerUploadMultipart(mux, "inputs/accept-native")
	filterPath := registerUploadMultipart(mux, "inputs/accept-filter")
	clearPath := registerUploadMultipart(mux, "inputs/accept-clear")
	reportPath := registerUploadMultipart(mux, "inputs/dynamic/report")
	otherPath := registerUploadMultipart(mux, "inputs/dynamic/other")
	paths := state.New("upload-input-directory-paths", "选择目录后显示真实相对路径")
	changed, err := event.NewEndpoint[upload.Change]("/events/upload-inputs/directory/change", func(_ context.Context, change upload.Change) (event.Result, error) {
		list := []string{}
		for _, file := range change.FileList {
			info, err := file.Info()
			if err != nil {
				return event.Result{}, err
			}
			path, exists, err := info.OriginFile.Lookup("webkitRelativePath")
			if err != nil {
				return event.Result{}, err
			}
			if !exists || path.Kind() != "string" {
				return event.Result{}, fmt.Errorf("upload directory: original relative path missing")
			}
			var text string
			if err := path.Decode(&text); err != nil {
				return event.Result{}, err
			}
			list = append(list, text)
		}
		sort.Strings(list)
		return event.Result{Commands: []event.Command{event.Send(state.Set(paths, strings.Join(list, "\n")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	directory := uploadProps("upload-input-directory", directoryPath, "inputs-directory")
	directory.Directory, directory.Multiple, directory.Accept, directory.OnChange = option.Some(true), option.Some(true), ".txt", changed.Binding()
	paste := uploadProps("upload-input-paste", pastePath, "inputs-paste")
	paste.Pastable, paste.Disabled = option.Some(true), option.Some(true)
	pasteNode := func() templ.Component {
		return upload.New(paste, button.New(button.Props{ID: "upload-input-paste-choose", Disabled: option.Some(true)}, antgo.Text("仅接收粘贴文件")))
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/upload-inputs/paste/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("upload-input-paste-region", element.New("span", element.Props{ID: "upload-input-paste-removed"}, antgo.Text("粘贴监听已卸载")))}}, nil
	}, event.WithRegions("upload-input-paste-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(remove.Path(), server.EventHandler(remove))
	restore, err := event.NewEndpoint[button.Click]("/actions/upload-inputs/paste/restore", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("upload-input-paste-region", pasteNode())}}, nil
	}, event.WithRegions("upload-input-paste-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(restore.Path(), server.EventHandler(restore))
	directoryDemo := uploadColumn(uploadPicker(directory, "选择包含文本的目录"), input.TextArea(input.TextAreaProps{ID: "upload-input-directory-paths", Bind: state.Bind(paths), ReadOnly: true, Rows: option.Some(3), Attrs: templ.Attributes{"aria-label": "Upload directory paths"}, Style: semantic.Style{"width": "100%"}}),
		input.New(input.Props{ID: "upload-input-note", DefaultValue: option.Some("焦点在这里也能接收文件粘贴"), Attrs: templ.Attributes{"aria-label": "Upload input note"}, Style: semantic.Style{"width": "100%"}}), antgo.Region("upload-input-paste-region", pasteNode()),
		button.New(button.Props{ID: "upload-input-paste-remove", OnClick: remove.Binding()}, antgo.Text("关闭粘贴上传")), button.New(button.Props{ID: "upload-input-paste-restore", OnClick: restore.Binding()}, antgo.Text("启用粘贴上传")))
	fileName := expr.Get(expr.Value(), expr.Literal("name"))
	filter := expr.Call("and", expr.Call("equal", expr.Get(expr.Value(), expr.Literal("uid")), expr.Undefined()), expr.Call("and", expr.Call("includes", fileName, expr.Literal("allow")), expr.Call("less", expr.Get(expr.Value(), expr.Literal("size")), expr.Literal(64))))
	nativeAccept := uploadProps("upload-input-accept-native", nativePath, "inputs-accept-native")
	nativeAccept.Multiple, nativeAccept.Accept = option.Some(true), upload.AcceptConfig{Format: option.Some(".txt"), Native: true}
	inherited := uploadProps("upload-input-accept-filter", filterPath, "inputs-accept-filter")
	inherited.Multiple = option.Some(true)
	cleared := uploadProps("upload-input-accept-clear", clearPath, "inputs-accept-clear")
	cleared.Multiple, cleared.Accept = option.Some(true), option.Some("")
	acceptDemo := config.Provider(config.Props{ID: "upload-input-accept-provider", Upload: &config.UploadConfig{AcceptConfig: &config.UploadAcceptConfig{Format: option.Some(".txt"), Filter: filter}}}, uploadColumn(uploadPicker(nativeAccept, "格式提示交给浏览器"), antgo.Text("上方 Native 模式仅提供 .txt 选择提示，拖入文件不再做格式过滤。"), uploadPicker(inherited, "继承父级同步过滤"), antgo.Text("父级过滤只接收名称含 allow、少于 64 字节且过滤时尚未分配 uid 的文件。"), uploadPicker(cleared, "显式空 Accept 清除继承")))
	dynamic := uploadProps("upload-input-dynamic", "", "inputs-dynamic")
	dynamic.Multiple, dynamic.Data = option.Some(true), nil
	isReport := expr.Call("includes", fileName, expr.Literal("report-"))
	dynamic.ActionResolve = expr.If(isReport, expr.Literal(reportPath), expr.Literal(otherPath))
	dynamic.DataResolve = expr.Object(map[string]expr.Expression{"purpose": expr.Literal("inputs-dynamic"), "originalName": fileName, "bytes": expr.Get(expr.Value(), expr.Literal("size")), "category": expr.If(isReport, expr.Literal("report"), expr.Literal("other"))})
	return []Scenario{
		{ID: "upload-directory", Title: "真实目录选择与文件粘贴", Description: "目录选择保留原始相对路径，只上传 .txt 文件。本页只有一个 Pastable 实例：它监听整个文档，不受焦点或 disabled 控制；这里禁用文件选择，仍接收粘贴文件。独立开关直接卸载、恢复该监听。", Content: directoryDemo},
		{ID: "upload-accept", Title: "格式提示、父级过滤与显式覆盖", Description: "Accept 对象区分浏览器格式提示和同步过滤。第二个实例继承 Provider 的 Filter；第三个使用显式空 Accept 清除父级规则。过滤表达式读取分配 uid 之前的原始 File 元信息。", Content: acceptDemo},
		{ID: "upload-dynamic", Title: "按原始文件决定请求", Description: "同批选择 report- 开头和其他名称的文件，分别发送至 report、other 路由。Data 表达式同时发送原始文件名、字节数与类别；服务端仍读取真实文件并计算 SHA-256。", Content: uploadPicker(dynamic, "选择文件并按名称路由")},
	}, nil
}
func uploadProps(id, path, profile string) upload.Props {
	return upload.Props{ID: id, Action: path, Name: option.Some("attachment"), Method: upload.POST, ListType: upload.Text, Headers: map[string]*string{"X-Upload-Demo": &profile}, Data: map[string]any{"purpose": profile}}
}
func uploadPicker(p upload.Props, label string) templ.Component {
	return upload.New(p, button.New(button.Props{ID: p.ID + "-choose"}, antgo.Text(label)))
}
func uploadPolicy(p upload.Props) (upload.Props, error) {
	locked, err := upload.NewFile(upload.FileInfo{UID: "locked", Name: "locked.txt", Status: option.Some(upload.Done)})
	if err != nil {
		return p, err
	}
	name := expr.Get(expr.Get(expr.Value(), expr.Literal("file")), expr.Literal("name"))
	p.BeforeUpload = upload.BeforeRule{Resolve: expr.If(expr.Call("equal", name, expr.Literal("ignore.ignore.txt")), expr.Literal(string(upload.Ignore)), expr.If(expr.Call("equal", name, expr.Literal("keep.keep.txt")), expr.Literal(string(upload.Keep)), expr.Literal(string(upload.Upload))))}
	p.OnRemove = upload.RemoveRule{Resolve: expr.Call("not", expr.Call("equal", expr.Get(expr.Value(), expr.Literal("name")), expr.Literal("locked.txt")))}
	p.DefaultFileList, p.Multiple, p.Accept = option.Some([]upload.File{locked}), option.Some(true), ".txt"
	return p, nil
}

type uploadFormValues struct {
	Files []upload.File `json:"files"`
}

func uploadRegion(mux *http.ServeMux, server *antgo.App, profile, prefix, path string) (templ.Component, error) {
	regionID := prefix + "-region"
	var body func(string) templ.Component
	refresh, err := event.NewEndpoint[button.Click]("/actions/upload/"+profile+"/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(regionID, body("1"))}}, nil
	}, event.WithRegions(regionID))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), server.EventHandler(refresh))
	remove, err := event.NewEndpoint[button.Click]("/actions/upload/"+profile+"/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(regionID, element.New("span", element.Props{ID: prefix + "-removed"}, antgo.Text("上传区域已卸载")))}}, nil
	}, event.WithRegions(regionID))
	if err != nil {
		return nil, err
	}
	mux.Handle(remove.Path(), server.EventHandler(remove))
	clicked, err := event.NewEndpoint[event.DOMEvent]("/events/upload/"+profile+"/input-click", func(context.Context, event.DOMEvent) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(clicked.Path(), server.EventHandler(clicked))
	body = func(revision string) templ.Component {
		p := uploadProps(prefix, path, profile)
		p.Key = key.String(prefix)
		pending := uploadProps(prefix+"-pending", path+"?hold=1", profile)
		return uploadColumn(
			element.New("span", element.Props{ID: prefix + "-revision"}, antgo.Text(revision)),
			upload.New(p, uploadColumn(button.New(button.Props{ID: prefix + "-choose"}, antgo.Text("上传并保留备注")), input.New(input.Props{ID: prefix + "-draft", Key: key.String(prefix + "-draft"), DefaultValue: option.Some("Go 上传备注"), Attrs: templ.Attributes{"aria-label": "Upload Go draft"}, Events: event.DOMEvents{{Type: event.DOMType("click"), Binding: clicked.Binding(), StopPropagation: true}}, Style: semantic.Style{"width": "240px", "max-width": "100%"}}))),
			uploadPicker(pending, "选择等待卸载的文件"),
		)
	}
	return uploadColumn(antgo.Region(regionID, body("0")), button.New(button.Props{ID: prefix + "-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份区域")), button.New(button.Props{ID: prefix + "-remove", OnClick: remove.Binding()}, antgo.Text("卸载并取消请求"))), nil
}

func UploadScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	path := registerUploadMultipart(mux, "normal")
	result := state.New("upload-normal-result", "上传完成后显示服务器核对的文件名、字节数和 SHA-256")
	changed, err := event.NewEndpoint[upload.Change]("/events/upload/normal/change", func(_ context.Context, change upload.Change) (event.Result, error) {
		info, err := change.File.Info()
		if err != nil {
			return event.Result{}, err
		}
		if info.Status.Or("") != upload.Done {
			return event.Result{}, nil
		}
		var response struct {
			Files []struct {
				Name   string `json:"name"`
				Size   int64  `json:"size"`
				SHA256 string `json:"sha256"`
			} `json:"files"`
		}
		if err := info.Response.Decode(&response); err != nil {
			return event.Result{}, err
		}
		if len(response.Files) != 1 {
			return event.Result{}, fmt.Errorf("upload demo: one server file required")
		}
		file := response.Files[0]
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, fmt.Sprintf("%s · %d bytes · SHA-256 %s", file.Name, file.Size, file.SHA256)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	basic := uploadProps("upload-normal-basic", path, "normal")
	basic.Accept, basic.OnChange = ".txt", changed.Binding()
	drag := uploadProps("upload-normal-drag", path, "normal")
	drag.Multiple = option.Some(true)
	many := uploadProps("upload-normal-many", path, "normal")
	many.Multiple, many.MaxCount = option.Some(true), option.Some(2.0)
	replace := uploadProps("upload-normal-replace", path, "normal")
	replace.MaxCount = option.Some(1.0)
	policy, err := uploadPolicy(uploadProps("upload-normal-policy", path, "normal"))
	if err != nil {
		return nil, err
	}
	bound := state.New("upload-normal-bound", []upload.File{})
	boundProps := uploadProps("upload-normal-bound", path, "normal")
	boundProps.Bind = state.Bind(bound)
	finishResult := state.New("upload-normal-form-result", "尚未提交")
	finish, err := event.NewEndpoint[form.Submit[uploadFormValues]]("/events/upload/normal/finish", func(_ context.Context, submitted form.Submit[uploadFormValues]) (event.Result, error) {
		names := []string{}
		for _, file := range submitted.Values.Files {
			info, err := file.Info()
			if err != nil {
				return event.Result{}, err
			}
			names = append(names, info.Name)
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(finishResult, strings.Join(names, ", ")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), server.EventHandler(finish))
	formRef := form.NewRef("upload-normal-form", option.Some(uploadFormValues{Files: []upload.File{}}))
	formDemo := form.New(form.Props[uploadFormValues]{Ref: formRef, Layout: "vertical", OnFinish: finish.Binding()},
		form.Item(form.ItemProps{Name: form.Path("files"), Label: "项目附件"}, uploadPicker(uploadProps("upload-normal-field", path, "normal"), "上传表单附件")),
		button.New(button.Props{ID: "upload-normal-submit", HTMLType: button.Submit}, antgo.Text("提交文件元信息")),
		input.New(input.Props{ID: "upload-normal-form-result", Bind: state.Bind(finishResult), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "Upload form result"}}),
	)
	region, err := uploadRegion(mux, server, "normal", "upload-normal-content", path)
	if err != nil {
		return nil, err
	}
	return []Scenario{
		{ID: "upload-basic", Title: "真实 multipart 上传", Description: "选择 .txt 文件，通过标准 net/http 接口上传原始字节；下方结果由服务器计算，不从客户端文件名推算。", Content: uploadColumn(uploadPicker(basic, "选择文本文件"), input.New(input.Props{ID: "upload-normal-result", Bind: state.Bind(result), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "Upload response"}, Style: semantic.Style{"width": "100%"}}))},
		{ID: "upload-drag", Title: "点击或拖入文件", Description: "桌面可把文本文件拖入区域；触摸设备点击选择。多个文件分别发送 multipart 请求。", Content: templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			prefix, err := config.Prefix(ctx, "upload", drag.PrefixCls)
			if err != nil {
				return err
			}
			return upload.NewDragger(upload.DraggerProps{Props: drag, Height: option.Some(150.0)}, element.New("p", element.Props{Class: prefix + "-text"}, antgo.Text("点击或拖入文本文件")), element.New("p", element.Props{Class: prefix + "-hint"}, antgo.Text("每个文件通过独立 multipart 请求上传。"))).Render(ctx, w)
		})},
		{ID: "upload-limits", Title: "多文件与数量上限", Description: "第一个列表保留前两个文件；MaxCount=1 的列表用新文件替换旧文件。上传请求与可见列表数量分别处理。", Content: uploadColumn(uploadPicker(many, "最多保留两个文件"), uploadPicker(replace, "选择新文件替换旧文件"))},
		{ID: "upload-decisions", Title: "接受、保留与忽略", Description: "普通文件上传；keep.keep.txt 只进入列表；ignore.ignore.txt 不上传也不进入列表。locked.txt 的删除被同步规则否决。", Content: uploadPicker(policy, "选择接受、保留或忽略的文件")},
		{ID: "upload-model", Title: "Bind 与 Form 文件元信息", Description: "Bind 和 Form 保存 []upload.File 元信息，二进制仍属于浏览器 File。清空模型立即清空列表，表单提交由 Go 解码真实文件记录。", Content: uploadColumn(uploadPicker(boundProps, "上传到绑定模型"), button.New(button.Props{ID: "upload-normal-clear", OnClick: event.Do[button.Click](state.Set(bound, []upload.File{}))}, antgo.Text("清空绑定列表")), formDemo)},
		{ID: "upload-content", Title: "Go 子内容与 Region 生命周期", Description: "上传按钮和备注 Input 都是真实 Go 组件；编辑备注后刷新同身份 Region，核对文件记录与草稿。第二个上传用于观察卸载时取消正在进行的请求。", Content: region},
	}, nil
}

// 原始上传文件由 multipart handler 读取。event.Endpoint 处理组件 JSON 回调，
// 文件元信息中的 ThumbURL 仍可包含默认算法生成的 data URL。
func registerUploadMultipart(mux *http.ServeMux, profile string) string {
	path := "/upload/" + profile
	mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			http.Error(w, "POST required", http.StatusMethodNotAllowed)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			http.Error(w, "invalid multipart upload", http.StatusBadRequest)
			return
		}
		defer r.MultipartForm.RemoveAll()
		var files []map[string]any
		for field, headers := range r.MultipartForm.File {
			for _, header := range headers {
				file, err := header.Open()
				if err != nil {
					http.Error(w, "cannot open uploaded file", http.StatusBadRequest)
					return
				}
				hash := sha256.New()
				size, copyErr := io.Copy(hash, file)
				closeErr := file.Close()
				if copyErr != nil || closeErr != nil {
					http.Error(w, "cannot read uploaded file", http.StatusBadRequest)
					return
				}
				files = append(files, map[string]any{"field": field, "name": header.Filename, "size": size, "sha256": hex.EncodeToString(hash.Sum(nil)), "type": header.Header.Get("Content-Type")})
			}
		}
		if len(files) != 1 {
			http.Error(w, "one file per upload request required", http.StatusBadRequest)
			return
		}
		if r.URL.Query().Get("hold") == "1" {
			<-r.Context().Done()
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "files": files, "fields": r.MultipartForm.Value, "demoHeader": r.Header.Get("X-Upload-Demo")})
	})
	return path
}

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

func registerUploadPictureSamples(mux *http.ServeMux) (string, string, string, error) {
	canvas := image.NewNRGBA(image.Rect(0, 0, 96, 64))
	for y := 0; y < 64; y++ {
		for x := 0; x < 96; x++ {
			pixel := color.NRGBA{R: 225, G: 243, B: 255, A: 255}
			if (x-71)*(x-71)+(y-18)*(y-18) < 81 {
				pixel = color.NRGBA{R: 255, G: 210, B: 90, A: 255}
			}
			if y > 49-x/3 || y > 21+x/3 {
				pixel = color.NRGBA{R: 70, G: 160, B: 145, A: 255}
			}
			canvas.SetNRGBA(x, y, pixel)
		}
	}
	var encoded bytes.Buffer
	if err := png.Encode(&encoded, canvas); err != nil {
		return "", "", "", err
	}
	const svgPath, pngPath, textPath = "/upload-samples/scenery.svg", "/upload-samples/scenery.png", "/upload-samples/notes.txt"
	for _, item := range []struct {
		path, media string
		data        []byte
	}{
		{svgPath, "image/svg+xml", []byte(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64" viewBox="0 0 96 64"><rect width="96" height="64" fill="#e1f3ff"/><circle cx="71" cy="18" r="9" fill="#ffd25a"/><path d="M0 49 48 27 96 53V64H0Z" fill="#46a091"/></svg>`)},
		{pngPath, "image/png", encoded.Bytes()},
		{textPath, "text/plain; charset=utf-8", []byte("Upload 本地非图片样例\n")},
	} {
		mux.HandleFunc(item.path, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", item.media)
			http.ServeContent(w, r, item.path, time.Time{}, bytes.NewReader(item.data))
		})
	}
	return svgPath, pngPath, textPath, nil
}

func UploadPictureScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	svgURL, pngURL, textURL, err := registerUploadPictureSamples(mux)
	if err != nil {
		return nil, err
	}
	makeFile := func(uid, name, media, url, thumb string) (upload.File, error) {
		p := upload.FileInfo{UID: uid, Name: name, Type: option.Some(media), URL: option.Some(url), Status: option.Some(upload.Done)}
		if thumb != "" {
			p.ThumbURL = option.Some(thumb)
		}
		return upload.NewFile(p)
	}
	photo, err := makeFile("picture-photo", "sample-photo.svg", "image/svg+xml", svgURL, pngURL)
	if err != nil {
		return nil, err
	}
	note, err := makeFile("picture-note", "notes.txt", "text/plain", textURL, "")
	if err != nil {
		return nil, err
	}
	feedback := state.New("upload-picture-feedback", "点击预览或下载后，显示 Go 收到的原文件元信息")
	callback := func(kind string) (event.Binding[upload.FileEvent], error) {
		endpoint, err := event.NewEndpoint[upload.FileEvent]("/events/upload-pictures/list/"+kind, func(_ context.Context, data upload.FileEvent) (event.Result, error) {
			raw, err := data.File.Value().JSON()
			if err != nil {
				return event.Result{}, err
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, kind+"\n"+string(raw)))}}, nil
		})
		if err != nil {
			return event.Binding[upload.FileEvent]{}, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	preview, err := callback("preview")
	if err != nil {
		return nil, err
	}
	download, err := callback("download")
	if err != nil {
		return nil, err
	}
	listPath := registerUploadMultipart(mux, "pictures/list")
	list := uploadProps("upload-picture-list-control", listPath, "pictures-list")
	list.ListType, list.Multiple, list.DefaultFileList = upload.Picture, option.Some(true), option.Some([]upload.File{photo, note})
	list.ShowUploadListConfig = &upload.ListConfig{ShowDownloadIcon: option.Some(true)}
	list.OnPreview, list.OnDownload = preview, download
	remove, err := event.NewEndpoint[button.Click]("/actions/upload-pictures/list/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("upload-picture-list-region", element.New("span", element.Props{ID: "upload-picture-list-removed"}, antgo.Text("图片列表已卸载")))}}, nil
	}, event.WithRegions("upload-picture-list-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(remove.Path(), server.EventHandler(remove))
	listDemo := uploadColumn(antgo.Region("upload-picture-list-region", uploadPicker(list, "选择图片或其他文件")), input.TextArea(input.TextAreaProps{ID: "upload-picture-feedback", Bind: state.Bind(feedback), ReadOnly: true, Rows: option.Some(4), Attrs: templ.Attributes{"aria-label": "Upload picture feedback"}, Style: semantic.Style{"width": "100%"}}), button.New(button.Props{ID: "upload-picture-list-unmount", OnClick: remove.Binding()}, antgo.Text("卸载图片列表")))
	cardPath := registerUploadMultipart(mux, "pictures/card")
	card := uploadProps("upload-picture-card-control", cardPath, "pictures-card")
	card.ListType, card.DefaultFileList = upload.PictureCard, option.Some([]upload.File{photo, note})
	card.ShowUploadListConfig = &upload.ListConfig{ShowDownloadIcon: option.Some(true)}
	circlePath := registerUploadMultipart(mux, "pictures/circle")
	circle := uploadProps("upload-picture-circle-control", circlePath, "pictures-circle")
	circle.ListType, circle.DefaultFileList = upload.PictureCircle, option.Some([]upload.File{photo})
	disabled := uploadProps("upload-picture-disabled", circlePath, "pictures-circle")
	disabled.ListType, disabled.DefaultFileList, disabled.Disabled = upload.PictureCircle, option.Some([]upload.File{photo}), option.Some(true)
	return []Scenario{
		{ID: "upload-picture-list", Title: "图片列表与默认缩略图", Description: "预置图片明确提供 URL 与 ThumbURL。选择真实 PNG 后按默认算法生成缩略图，非图片使用文件图标；预览和下载通过 typed Go 回调回显完整文件元信息，卸载时清理图片资源。", Content: listDemo},
		{ID: "upload-picture-card", Title: "卡片列表与默认预览、下载", Description: "上传入口位于原生列表末尾。没有 OnPreview 时，图片预览保留 _blank 与 noopener/noreferrer；没有 OnDownload 时，下载仅打开 file.url。预览、下载、删除按原顺序显示。", Content: uploadPicker(card, "选择图片")},
		{ID: "upload-picture-circle", Title: "圆形列表与禁用状态", Description: "上方为可选择与删除的圆形列表，下方禁用文件选择。默认删除动作随 disabled 隐藏；预览仍是实际图片链接，下载默认不显示。", Content: uploadColumn(uploadPicker(circle, "选择图片"), upload.New(disabled, button.New(button.Props{ID: "upload-picture-disabled-choose", Disabled: option.Some(true)}, antgo.Text("选择已禁用"))))},
	}, nil
}
