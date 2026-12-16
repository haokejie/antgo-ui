package demos

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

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

func UploadTransformScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	orange := image.NewNRGBA(image.Rect(0, 0, 96, 64))
	for y := 0; y < 64; y++ {
		for x := 0; x < 96; x++ {
			orange.SetNRGBA(x, y, color.NRGBA{R: 250, G: 140, B: 22, A: 255})
		}
	}
	var imageBytes bytes.Buffer
	if err := png.Encode(&imageBytes, orange); err != nil {
		return nil, err
	}
	orangePNG := bytes.Clone(imageBytes.Bytes())
	mux.HandleFunc("/upload-transform-samples/orange.png", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(orangePNG)
	})
	registerTransform := func(profile string) string {
		path := "/upload-transform/" + profile
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost {
				w.Header().Set("Allow", http.MethodPost)
				http.Error(w, "POST required", http.StatusMethodNotAllowed)
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
			if err := r.ParseMultipartForm(1 << 20); err != nil {
				http.Error(w, "invalid transform multipart", http.StatusBadRequest)
				return
			}
			defer r.MultipartForm.RemoveAll()
			file, _, err := r.FormFile("file")
			if err != nil {
				http.Error(w, "original file required", http.StatusBadRequest)
				return
			}
			defer file.Close()
			var metadata struct {
				File     upload.File   `json:"file"`
				FileList []value.Value `json:"fileList"`
			}
			if err := json.Unmarshal([]byte(r.FormValue("metadata")), &metadata); err != nil {
				http.Error(w, "invalid transform metadata", http.StatusBadRequest)
				return
			}
			info, err := metadata.File.Info()
			if err != nil || r.Header.Get("X-Transform-Demo") != profile {
				http.Error(w, "invalid transform context", http.StatusBadRequest)
				return
			}
			original, err := io.ReadAll(file)
			if err != nil {
				http.Error(w, "cannot read original file", http.StatusBadRequest)
				return
			}
			size, ok := info.Size.Get()
			if !ok || size != float64(len(original)) {
				http.Error(w, "original file size mismatch", http.StatusBadRequest)
				return
			}
			digest := sha256.Sum256(original)
			w.Header().Set("X-Transform-Source-SHA256", hex.EncodeToString(digest[:]))
			w.Header().Set("X-Transform-Source-Bytes", strconv.Itoa(len(original)))
			w.Header().Set("X-Transform-Source-Name", url.PathEscape(info.Name))
			w.Header().Set("X-Transform-Source-UID", info.UID)
			w.Header().Set("X-Transform-Request-Header", r.Header.Get("X-Transform-Demo"))
			if info.Name == "unavailable.txt" {
				http.Error(w, "此文件暂时无法处理", http.StatusInternalServerError)
				return
			}
			transformed := append([]byte("已由 Go 整理\n"), original...)
			media := "text/plain; charset=utf-8"
			if profile == "image" {
				if _, err := png.Decode(bytes.NewReader(original)); err != nil {
					http.Error(w, "PNG required", http.StatusBadRequest)
					return
				}
				media, transformed = "image/png", orangePNG
			}
			outputDigest := sha256.Sum256(transformed)
			w.Header().Set("X-Transform-Output-SHA256", hex.EncodeToString(outputDigest[:]))
			w.Header().Set("X-Transform-Output-Bytes", strconv.Itoa(len(transformed)))
			w.Header().Set("Content-Type", media)
			_, _ = w.Write(transformed)
		})
		return path
	}
	newProps := func(id, profile string) (upload.Props, error) {
		transformURL := registerTransform(profile)
		uploadURL := registerUploadMultipart(mux, "transform/"+profile)
		processor, err := upload.NewProcessor("/queries/upload-transform/"+profile, upload.ProcessorConfig{
			Version: "upload-transform-" + profile + "-v1",
			BeforeUpload: func(context.Context, upload.BeforeInput) (upload.BeforeDecision, error) {
				return upload.Upload, nil
			},
			Transform: func(_ context.Context, data upload.BeforeInput) (*upload.FileTransform, error) {
				info, err := data.File.Info()
				if err != nil {
					return nil, err
				}
				result := &upload.FileTransform{URL: transformURL, Headers: map[string]string{"X-Transform-Demo": profile}}
				if profile == "image" || strings.HasSuffix(info.Name, ".file.txt") {
					media := "text/plain"
					if profile == "image" {
						media = "image/png"
					}
					result.File = &upload.TransformFileInfo{Name: "processed-" + info.Name, Type: media, LastModified: option.Some(1700000000123.0)}
				}
				return result, nil
			},
			Action: func(context.Context, upload.File) (string, error) { return uploadURL, nil },
			Data: func(_ context.Context, file upload.File) (map[string]any, error) {
				info, err := file.Info()
				if err != nil {
					return nil, err
				}
				size, ok := info.Size.Get()
				if !ok {
					return nil, fmt.Errorf("文件缺少大小元信息：%s", info.Name)
				}
				return map[string]any{"purpose": "transform-" + profile, "originalName": info.Name, "originalBytes": size, "uid": info.UID}, nil
			},
		})
		if err != nil {
			return upload.Props{}, err
		}
		mux.Handle(processor.Path(), server.EventHandler(processor))
		p := uploadProps(id, "", "transform-"+profile)
		p.Data, p.Processor, p.Multiple = nil, processor, option.Some(true)
		return p, nil
	}
	textProps, err := newProps("upload-transform-text-control", "text")
	if err != nil {
		return nil, err
	}
	result := state.New("upload-transform-result", "上传完成后显示服务器收到的实际文件名、字节数与原始字段")
	changed, err := event.NewEndpoint[upload.Change]("/events/upload-transform/change", func(_ context.Context, data upload.Change) (event.Result, error) {
		lines := []string{}
		for _, file := range data.FileList {
			info, err := file.Info()
			if err != nil {
				return event.Result{}, err
			}
			if info.Status.Or("") != upload.Done {
				continue
			}
			var response struct {
				Files []struct {
					Name string `json:"name"`
					Size int64  `json:"size"`
				} `json:"files"`
			}
			if err := info.Response.Decode(&response); err != nil {
				return event.Result{}, err
			}
			if len(response.Files) != 1 {
				return event.Result{}, fmt.Errorf("缺少转换后的上传回执")
			}
			lines = append(lines, fmt.Sprintf("%s → %s，%d 字节", info.Name, response.Files[0].Name, response.Files[0].Size))
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, strings.Join(lines, "\n")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	textProps.OnChange = changed.Binding()
	imageProps, err := newProps("upload-transform-image-control", "image")
	if err != nil {
		return nil, err
	}
	imageProps.ListType, imageProps.Accept = upload.Picture, ".png"
	lifecycleProps, err := newProps("upload-transform-lifecycle-control", "lifecycle")
	if err != nil {
		return nil, err
	}
	lifecycleProps.Key = key.String("upload-transform-lifecycle")
	body := func(revision string) templ.Component {
		return uploadColumn(element.New("span", element.Props{ID: "upload-transform-lifecycle-revision"}, antgo.Text("内容版本："+revision)), uploadPicker(lifecycleProps, "选择附件"))
	}
	actions := []templ.Component{}
	for _, name := range []string{"close", "restore"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/upload-transform/lifecycle/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "close" {
				view = element.New("span", element.Props{ID: "upload-transform-lifecycle-closed"}, antgo.Text("上传区域已关闭"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("upload-transform-lifecycle-region", view)}}, nil
		}, event.WithRegions("upload-transform-lifecycle-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		label := "恢复上传区域"
		if name == "close" {
			label = "关闭上传区域"
		}
		actions = append(actions, button.New(button.Props{ID: "upload-transform-lifecycle-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	return []Scenario{
		{ID: "upload-transform-text", Title: "Go 处理真实文本文件", Description: "先把原文件发送给普通 Go 接口添加处理标记，再上传响应字节。普通 .txt 使用 Blob，.file.txt 使用带 processed- 文件名的真实 File；上传成功后列表显示实际文件名，Action/Data 始终读取原始元信息。", Content: uploadColumn(uploadPicker(textProps, "选择文本文件"), input.TextArea(input.TextAreaProps{ID: "upload-transform-result", Bind: state.Bind(result), ReadOnly: true, Rows: option.Some(4), Attrs: templ.Attributes{"aria-label": "真实转换文件回执"}, Style: semantic.Style{"width": "100%"}}))},
		{ID: "upload-transform-image", Title: "PNG 转换与默认缩略图", Description: "选择 PNG 后，Go 把图片处理为橙色画布并返回真实 PNG 文件。默认缩略图应显示实际转换后的图片；上传回执中的文件名增加 processed-，原始文件名仍用于请求字段。", Content: uploadPicker(imageProps, "选择 PNG 图片")},
		{ID: "upload-transform-lifecycle", Title: "处理失败与区域恢复", Description: "unavailable.txt 暂时无法处理，原文件以未上传状态保留。关闭区域取消仍未完成的转换，恢复后可重新选择其它文件，旧回包不影响新实例。", Content: uploadColumn(append([]templ.Component{antgo.Region("upload-transform-lifecycle-region", body("0"))}, actions...)...)},
	}, nil
}
