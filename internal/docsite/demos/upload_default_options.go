package demos

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"sort"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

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

type uploadDefaultOptionsReceipt struct {
	Route   string                     `json:"route"`
	Method  string                     `json:"method"`
	Fields  map[string][]string        `json:"fields"`
	Headers map[string]string          `json:"headers"`
	Files   []uploadDefaultOptionsFile `json:"files"`
}

type uploadDefaultOptionsFile struct {
	Field  string `json:"field"`
	Name   string `json:"name"`
	Type   string `json:"type"`
	Size   int64  `json:"size"`
	SHA256 string `json:"sha256"`
}

func UploadDefaultOptionsScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	endpoint := func(name string) string {
		path := "/upload/default-options/" + name
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost && r.Method != http.MethodPut {
				w.Header().Set("Allow", "POST, PUT")
				http.Error(w, "POST or PUT required", http.StatusMethodNotAllowed)
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
			if err := r.ParseMultipartForm(1 << 20); err != nil {
				http.Error(w, "invalid multipart", http.StatusBadRequest)
				return
			}
			defer r.MultipartForm.RemoveAll()
			receipt := uploadDefaultOptionsReceipt{Route: path, Method: r.Method, Fields: r.MultipartForm.Value, Headers: map[string]string{"X-Original": r.Header.Get("X-Original"), "X-Plan": r.Header.Get("X-Plan"), "X-Requested-With": r.Header.Get("X-Requested-With")}}
			fields := []string{}
			for field := range r.MultipartForm.File {
				fields = append(fields, field)
			}
			sort.Strings(fields)
			for _, field := range fields {
				for _, header := range r.MultipartForm.File[field] {
					file, err := header.Open()
					if err != nil {
						http.Error(w, "cannot open file", http.StatusBadRequest)
						return
					}
					digest := sha256.New()
					size, readErr := io.Copy(digest, file)
					closeErr := file.Close()
					if readErr != nil || closeErr != nil {
						http.Error(w, "cannot read file", http.StatusBadRequest)
						return
					}
					receipt.Files = append(receipt.Files, uploadDefaultOptionsFile{Field: field, Name: header.Filename, Type: header.Header.Get("Content-Type"), Size: size, SHA256: hex.EncodeToString(digest.Sum(nil))})
				}
			}
			if len(receipt.Files) != 1 {
				http.Error(w, "one file required", http.StatusBadRequest)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(receipt)
		})
		return path
	}
	original, routed := endpoint("original"), endpoint("routed")
	processor, err := upload.NewProcessor("/queries/upload-default-options/plan", upload.ProcessorConfig{Version: "upload-default-options-v1", CustomRequest: func(_ context.Context, data upload.RequestInput) (upload.RequestPlan, error) {
		info, err := data.File.Info()
		if err != nil {
			return upload.RequestPlan{}, err
		}
		options := &upload.DefaultRequestOptions{Data: option.Some[any](map[string]any{}), Headers: option.Some(map[string]*string{})}
		if info.Name == "route.txt" {
			header := "routed"
			options = &upload.DefaultRequestOptions{Action: option.Some(routed), Filename: option.Some("document"), Method: option.Some("put"),
				Data:    option.Some[any](map[string]any{"count": 0, "approved": false, "tags": []string{"alpha", "beta"}}),
				Headers: option.Some(map[string]*string{"X-Requested-With": nil, "X-Plan": &header}), WithCredentials: option.Some(false)}
		}
		return upload.RequestPlan{Mode: upload.DefaultRequest, DefaultOptions: options}, nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(processor.Path(), server.EventHandler(processor))
	feedback := state.New("upload-default-options-feedback", "上传完成后显示服务器实际收到的请求选项与文件摘要")
	changed, err := event.NewEndpoint[upload.Change]("/events/upload-default-options/change", func(_ context.Context, data upload.Change) (event.Result, error) {
		receipts := []uploadDefaultOptionsReceipt{}
		for _, file := range data.FileList {
			info, err := file.Info()
			if err != nil {
				return event.Result{}, err
			}
			if info.Status.Or("") != upload.Done {
				continue
			}
			var receipt uploadDefaultOptionsReceipt
			if err := info.Response.Decode(&receipt); err != nil {
				return event.Result{}, err
			}
			receipts = append(receipts, receipt)
		}
		text, err := json.MarshalIndent(receipts, "", "  ")
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, string(text)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	base := "original"
	p := upload.Props{ID: "upload-default-options-control", Action: original, Name: option.Some("attachment"), Method: "post", Multiple: option.Some(true),
		Data: map[string]any{"original": "discard"}, Headers: map[string]*string{"X-Original": &base, "X-Requested-With": &base}, WithCredentials: option.Some(true),
		Processor: processor, OnChange: changed.Binding()}
	return []Scenario{{ID: "upload-default-options", Title: "Go 请求计划覆盖默认 XHR 选项", Description: "同批选择 route.txt 与 clear.txt：前者改用 PUT、document 文件字段与另一上传地址，并发送包含 0、false 和数组的字段；后者显式清空 Data/Headers，保留原地址、POST 与 attachment 字段。下方展示服务器实际接收结果。", Content: uploadColumn(uploadPicker(p, "选择文件并应用请求计划"), input.TextArea(input.TextAreaProps{ID: "upload-default-options-result", Bind: state.Bind(feedback), ReadOnly: true, Rows: option.Some(10), Attrs: templ.Attributes{"aria-label": "实际默认请求选项"}, Style: semantic.Style{"width": "100%"}}))}}, nil
}
