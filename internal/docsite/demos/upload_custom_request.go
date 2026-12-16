package demos

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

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

func UploadCustomRequestScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	feedback := state.New("upload-custom-request-feedback", "上传后显示当前文件的状态与业务处理进度")
	changed, err := event.NewEndpoint[upload.Change]("/events/upload-custom-request/change", func(_ context.Context, data upload.Change) (event.Result, error) {
		info, err := data.File.Info()
		if err != nil {
			return event.Result{}, err
		}
		line := info.Name + " · " + string(info.Status.Or(""))
		if percent, ok := info.Percent.Get(); ok {
			line += fmt.Sprintf(" · %.0f%%", percent)
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, line))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	result := func(id string) templ.Component {
		return input.TextArea(input.TextAreaProps{ID: id, Bind: state.Bind(feedback), ReadOnly: true, Rows: option.Some(3), Attrs: templ.Attributes{"aria-label": "自定义请求状态 " + id}, Style: semantic.Style{"width": "100%"}})
	}
	defaultProcessor := func(name string) (*upload.Processor, error) {
		processor, err := upload.NewProcessor("/queries/upload-custom-request/"+name, upload.ProcessorConfig{Version: "upload-custom-request-" + name + "-v1", CustomRequest: func(context.Context, upload.RequestInput) (upload.RequestPlan, error) {
			return upload.RequestPlan{Mode: upload.DefaultRequest}, nil
		}})
		if err != nil {
			return nil, err
		}
		mux.Handle(processor.Path(), server.EventHandler(processor))
		return processor, nil
	}
	provider, err := defaultProcessor("provider")
	if err != nil {
		return nil, err
	}
	local, err := defaultProcessor("local")
	if err != nil {
		return nil, err
	}
	defaultURL := registerUploadMultipart(mux, "custom-request/default")
	providerProps := uploadProps("upload-custom-request-provider-control", defaultURL, "custom-default")
	providerProps.OnChange = changed.Binding()
	localProps := uploadProps("upload-custom-request-local-control", defaultURL, "custom-default")
	localProps.Processor, localProps.OnChange = local, changed.Binding()
	streamSource := func(profile string) string {
		path := "/upload-request-stream/" + profile
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost {
				w.Header().Set("Allow", http.MethodPost)
				http.Error(w, "POST required", http.StatusMethodNotAllowed)
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
			if err := r.ParseMultipartForm(1 << 20); err != nil {
				http.Error(w, "invalid stream multipart", http.StatusBadRequest)
				return
			}
			defer r.MultipartForm.RemoveAll()
			file, header, err := r.FormFile("file")
			if err != nil {
				http.Error(w, "parsed file required", http.StatusBadRequest)
				return
			}
			defer file.Close()
			var metadata struct {
				File    upload.File `json:"file"`
				Options value.Value `json:"options"`
			}
			if err := json.Unmarshal([]byte(r.FormValue("metadata")), &metadata); err != nil || metadata.Options.Kind() != "object" {
				http.Error(w, "invalid request metadata", http.StatusBadRequest)
				return
			}
			info, err := metadata.File.Info()
			if err != nil || r.Header.Get("X-Request-Stream") != profile {
				http.Error(w, "invalid stream context", http.StatusBadRequest)
				return
			}
			digest := sha256.New()
			size, err := io.Copy(digest, file)
			if err != nil {
				http.Error(w, "cannot read parsed file", http.StatusBadRequest)
				return
			}
			sha := hex.EncodeToString(digest.Sum(nil))
			w.Header().Set("X-Request-Source-SHA256", sha)
			w.Header().Set("X-Request-Source-Bytes", strconv.FormatInt(size, 10))
			w.Header().Set("X-Request-Source-UID", info.UID)
			w.Header().Set("X-Request-Source-Name", header.Filename)
			w.Header().Set("X-Request-Header", r.Header.Get("X-Request-Stream"))
			receipt := map[string]any{"stored": true, "name": header.Filename, "size": size, "sha256": sha, "type": header.Header.Get("Content-Type"), "uid": info.UID}
			writer := upload.NewRequestStreamWriter(w)
			if err := writer.Progress(option.Some(25.0)); err != nil {
				return
			}
			if (profile == "lifecycle" || profile == "batch") && strings.HasPrefix(info.Name, "pending") {
				<-r.Context().Done()
				return
			}
			if info.Name == "failed.txt" {
				receipt["stored"] = false
				if err := writer.Error(map[string]any{"message": "文件处理被服务器拒绝", "code": "POLICY"}, receipt); err != nil {
					return
				}
				return
			}
			if err := writer.Progress(option.Some(75.0)); err != nil {
				return
			}
			if info.Name == "unfinished.txt" {
				return
			}
			if err := writer.Progress(option.Some(100.0)); err != nil {
				return
			}
			if err := writer.Success(receipt); err != nil {
				return
			}
		})
		return path
	}
	streamProps := func(id, profile string) (upload.Props, error) {
		url := streamSource(profile)
		process := upload.ProcessorConfig{Version: "upload-custom-request-" + profile + "-v1", CustomRequest: func(context.Context, upload.RequestInput) (upload.RequestPlan, error) {
			return upload.RequestPlan{Mode: upload.StreamRequest, Source: &upload.RequestStreamSource{URL: url, Headers: map[string]string{"X-Request-Stream": profile}}}, nil
		}}
		if profile == "batch" {
			process.Transform = func(context.Context, upload.BeforeInput) (*upload.FileTransform, error) {
				return &upload.FileTransform{URL: "/upload-transform/text", Headers: map[string]string{"X-Transform-Demo": "text"}}, nil
			}
		}
		processor, err := upload.NewProcessor("/queries/upload-custom-request/"+profile, process)
		if err != nil {
			return upload.Props{}, err
		}
		mux.Handle(processor.Path(), server.EventHandler(processor))
		p := uploadProps(id, registerUploadMultipart(mux, "custom-request/"+profile), "custom-"+profile)
		p.Processor, p.OnChange = processor, changed.Binding()
		return p, nil
	}
	stream, err := streamProps("upload-custom-request-stream-control", "stream")
	if err != nil {
		return nil, err
	}
	lifecycle, err := streamProps("upload-custom-request-lifecycle-control", "lifecycle")
	if err != nil {
		return nil, err
	}
	batch, err := streamProps("upload-custom-request-batch-control", "batch")
	if err != nil {
		return nil, err
	}
	batch.Multiple = option.Some(true)
	ref := upload.NewRef(lifecycle.ID)
	lifecycle.Ref, lifecycle.Key = ref, key.String("upload-custom-request-lifecycle")
	body := func(revision string) templ.Component {
		return uploadColumn(element.New("span", element.Props{ID: "upload-custom-request-lifecycle-revision"}, antgo.Text("内容版本："+revision)), uploadPicker(lifecycle, "选择文件"), uploadPicker(batch, "批量转换并上传文本"))
	}
	controls := []templ.Component{button.New(button.Props{ID: "upload-custom-request-lifecycle-abort", OnClick: event.Do[button.Click](ref.Abort())}, antgo.Text("取消当前请求"))}
	for _, name := range []string{"close", "restore"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/upload-custom-request/lifecycle/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "close" {
				view = element.New("span", element.Props{ID: "upload-custom-request-lifecycle-closed"}, antgo.Text("上传区域已关闭"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("upload-custom-request-lifecycle-region", view)}}, nil
		}, event.WithRegions("upload-custom-request-lifecycle-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		label := "恢复上传区域"
		if name == "close" {
			label = "关闭上传区域"
		}
		controls = append(controls, button.New(button.Props{ID: "upload-custom-request-lifecycle-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	return []Scenario{
		{ID: "upload-custom-request-default", Title: "默认请求代理与 Provider", Description: "两个上传入口都由 Go 选择 DefaultRequest，再交给真实原生 XHR。第一个继承 Provider，第二个使用自己的 CustomRequest Processor 覆盖来源；文件、请求头和字段按原规则发送。", Content: uploadColumn(config.Provider(config.Props{Upload: &config.UploadConfig{CustomRequest: provider}}, uploadColumn(uploadPicker(providerProps, "使用 Provider 上传"), uploadPicker(localProps, "使用局部配置上传"))), result("upload-custom-request-default-result"))},
		{ID: "upload-custom-request-stream", Title: "服务端处理进度与结果流", Description: "普通 Go 接口读取真实文件后，依次发送 25%、75%、100% 处理进度与完成结果。这是业务处理进度；failed.txt 返回业务错误，unfinished.txt 只返回进度，流结束不会自动标记上传完成。", Content: uploadColumn(uploadPicker(stream, "选择需要处理的文件"), result("upload-custom-request-stream-result"))},
		{ID: "upload-custom-request-lifecycle", Title: "取消请求与恢复区域", Description: "以 pending 开头的文件会持续处理。单文件可以取消当前请求，批量文本会先逐个转换。关闭区域可同时取消所有未完成的处理，恢复后可以重新选择。", Content: uploadColumn(append(append([]templ.Component{antgo.Region("upload-custom-request-lifecycle-region", body("0"))}, controls...), result("upload-custom-request-lifecycle-result"))...)},
	}, nil
}
