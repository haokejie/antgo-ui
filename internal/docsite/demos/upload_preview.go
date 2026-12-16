package demos

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync/atomic"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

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

func UploadPreviewScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	var previewRevision atomic.Uint64
	assets := map[string]string{
		"document": `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64" viewBox="0 0 96 64"><rect width="96" height="64" rx="6" fill="#f0e5ff"/><rect x="31" y="10" width="34" height="44" rx="3" fill="#9254de"/><path d="M38 24h20M38 32h20M38 40h14" stroke="white" stroke-width="3"/></svg>`,
		"photo":    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64" viewBox="0 0 96 64"><rect width="96" height="64" rx="6" fill="#e6fffb"/><circle cx="66" cy="19" r="9" fill="#ffc53d"/><path d="M0 55 30 27 50 44 68 31 96 55v9H0" fill="#13a89e"/></svg>`,
	}
	for name, data := range assets {
		mux.HandleFunc("/upload-preview-samples/"+name+".svg", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "image/svg+xml")
			_, _ = io.WriteString(w, data)
		})
	}
	previewSource := func(profile, control string) *upload.PreviewFileSource {
		return &upload.PreviewFileSource{URL: "/upload-preview-file/" + profile, Headers: map[string]string{"X-Preview-Demo": profile, "X-Preview-Control": control}}
	}
	for _, profile := range []string{"source", "lifecycle"} {
		mux.HandleFunc("/upload-preview-file/"+profile, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost {
				w.Header().Set("Allow", http.MethodPost)
				http.Error(w, "POST required", http.StatusMethodNotAllowed)
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
			if err := r.ParseMultipartForm(1 << 20); err != nil {
				http.Error(w, "invalid preview multipart", http.StatusBadRequest)
				return
			}
			defer r.MultipartForm.RemoveAll()
			file, header, err := r.FormFile("file")
			if err != nil {
				http.Error(w, "preview file required", http.StatusBadRequest)
				return
			}
			defer file.Close()
			var metadata struct {
				File upload.File `json:"file"`
			}
			if err := json.Unmarshal([]byte(r.FormValue("metadata")), &metadata); err != nil {
				http.Error(w, "invalid preview metadata", http.StatusBadRequest)
				return
			}
			info, err := metadata.File.Info()
			if err != nil || r.Header.Get("X-Preview-Demo") != profile {
				http.Error(w, "invalid preview context", http.StatusBadRequest)
				return
			}
			digest := sha256.New()
			size, err := io.Copy(digest, file)
			if err != nil {
				http.Error(w, "cannot read preview file", http.StatusBadRequest)
				return
			}
			expected, ok := info.Size.Get()
			if !ok || expected != float64(size) || header.Filename != info.Name {
				http.Error(w, "preview metadata mismatch", http.StatusBadRequest)
				return
			}
			w.Header().Set("X-Preview-Source-SHA256", hex.EncodeToString(digest.Sum(nil)))
			w.Header().Set("X-Preview-Source-Bytes", strconv.FormatInt(size, 10))
			w.Header().Set("X-Preview-Source-UID", info.UID)
			w.Header().Set("X-Preview-Source-Name", url.PathEscape(info.Name))
			w.Header().Set("X-Preview-Control", r.Header.Get("X-Preview-Control"))
			imageURL := "/upload-preview-samples/document.svg"
			if strings.HasPrefix(info.Type.Or(""), "image/") {
				imageURL = "/upload-preview-samples/photo.svg"
			}
			version := strconv.FormatUint(previewRevision.Add(1), 10)
			imageURL += "?revision=" + version
			w.Header().Set("X-Preview-Revision", version)
			w.Header().Set("Content-Type", "application/json")
			if profile == "lifecycle" && strings.HasPrefix(info.Name, "pending") {
				// A non-empty first chunk exposes the pending response to both engines.
				// JSON whitespace keeps the preview unresolved until the owner cancels.
				if _, err := w.Write([]byte(" ")); err != nil {
					return
				}
				if err := http.NewResponseController(w).Flush(); err != nil {
					return
				}
				<-r.Context().Done()
				return
			}
			_ = json.NewEncoder(w).Encode(imageURL)
		})
	}
	feedback := state.New("upload-preview-feedback", "选择文件后显示 Go 收到的文件列表；预览更新不另发 OnChange")
	changed, err := event.NewEndpoint[upload.Change]("/events/upload-preview/change", func(_ context.Context, data upload.Change) (event.Result, error) {
		names := []string{}
		for _, file := range data.FileList {
			info, err := file.Info()
			if err != nil {
				return event.Result{}, err
			}
			names = append(names, info.Name)
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, strings.Join(names, "\n")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	result := func(id string) templ.Component {
		return input.TextArea(input.TextAreaProps{ID: id, Bind: state.Bind(feedback), ReadOnly: true, Rows: option.Some(3), Attrs: templ.Attributes{"aria-label": "预览文件列表 " + id}, Style: semantic.Style{"width": "100%"}})
	}
	uploadPath := registerUploadMultipart(mux, "preview/source")
	keep := uploadProps("upload-preview-keep-control", uploadPath, "preview-source")
	keep.ListType, keep.Multiple, keep.BeforeUpload = upload.Picture, option.Some(true), upload.BeforeRule{Decision: upload.Keep}
	keep.PreviewFile, keep.OnChange = previewSource("source", "keep"), changed.Binding()
	posted := uploadProps("upload-preview-upload-control", uploadPath, "preview-source")
	posted.ListType, posted.PreviewFile, posted.OnChange = upload.Picture, previewSource("source", "upload"), changed.Binding()
	seed := func(uid, name, media, thumb string) (upload.File, error) {
		return upload.NewFile(upload.FileInfo{UID: uid, Name: name, Type: option.Some(media), ThumbURL: option.Some(thumb), Status: option.Some(upload.Done)})
	}
	forcedImage, err := seed("as-image-doc", "as-image.txt", "text/plain", "/upload-preview-samples/document.svg")
	if err != nil {
		return nil, err
	}
	forcedIcon, err := seed("as-image-empty", "as-image-empty.txt", "text/plain", "")
	if err != nil {
		return nil, err
	}
	forcedFile, err := seed("hide-image", "hide-image.png", "image/png", "/upload-samples/scenery.png")
	if err != nil {
		return nil, err
	}
	predicate := func(id string, files []upload.File) templ.Component {
		p := uploadProps(id, uploadPath, "preview-source")
		p.ListType, p.DefaultFileList, p.PreviewFile = upload.Picture, option.Some(files), previewSource("source", "preset")
		p.IsImageURL = expr.Call("includes", expr.Get(expr.Value(), expr.Literal("name")), expr.Literal("as-image"))
		return upload.New(p)
	}
	lifecycle := uploadProps("upload-preview-lifecycle-control", registerUploadMultipart(mux, "preview/lifecycle"), "preview-lifecycle")
	lifecycle.ListType, lifecycle.BeforeUpload, lifecycle.Key = upload.Picture, upload.BeforeRule{Decision: upload.Keep}, key.String("upload-preview-lifecycle")
	lifecycle.PreviewFile, lifecycle.OnChange = previewSource("lifecycle", "lifecycle"), changed.Binding()
	body := func(revision string) templ.Component {
		return uploadColumn(element.New("span", element.Props{ID: "upload-preview-lifecycle-revision"}, antgo.Text("内容版本："+revision)), uploadPicker(lifecycle, "选择预览文件"))
	}
	actions := []templ.Component{}
	for _, name := range []string{"close", "restore"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/upload-preview/lifecycle/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "close" {
				view = element.New("span", element.Props{ID: "upload-preview-lifecycle-closed"}, antgo.Text("预览区域已关闭"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("upload-preview-lifecycle-region", view)}}, nil
		}, event.WithRegions("upload-preview-lifecycle-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		label := "恢复预览区域"
		if name == "close" {
			label = "关闭预览区域"
		}
		actions = append(actions, button.New(button.Props{ID: "upload-preview-lifecycle-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	actions = append(actions, result("upload-preview-lifecycle-result"))
	return []Scenario{
		{ID: "upload-preview-source", Title: "服务端生成自定义缩略图", Description: "上方选择文字或 PNG，只保留文件并请求自定义预览；下方实际上传文件。Go 读取真实预览文件后返回图片地址，预览更新不另发 OnChange；上传完成后的新文件记录仍会按原规则计算预览。", Content: uploadColumn(uploadPicker(keep, "选择文字与图片预览"), uploadPicker(posted, "上传并计算预览"), result("upload-preview-source-result"))},
		{ID: "upload-preview-predicate", Title: "按文件元信息判断图片与图标", Description: "IsImageURL 根据文件名是否包含 as-image 决定原图片分支：文字文件可以显示图片或图片图标，真实 PNG 也可明确显示文件图标。预置文件没有真实 File，不发送自定义预览请求，显式空 ThumbURL 同样保留。", Content: uploadColumn(predicate("upload-preview-true-control", []upload.File{forcedImage, forcedIcon}), predicate("upload-preview-false-control", []upload.File{forcedFile}))},
		{ID: "upload-preview-lifecycle", Title: "预览取消与区域恢复", Description: "此处只保留文件并生成预览，不发送上传请求。关闭区域会取消未完成预览，恢复后从新的空列表选择文件，旧结果不会写入新实例。", Content: uploadColumn(append([]templ.Component{antgo.Region("upload-preview-lifecycle-region", body("0"))}, actions...)...)},
	}, nil
}
