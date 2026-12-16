package demos

import (
	"context"
	"fmt"
	"net/http"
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
)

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

func UploadRequestScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	newProcessor := func(profile string) (*upload.Processor, error) {
		reportPath := registerUploadMultipart(mux, "request/"+profile+"/report")
		otherPath := registerUploadMultipart(mux, "request/"+profile+"/other")
		processor, err := upload.NewProcessor("/queries/upload-request/"+profile, upload.ProcessorConfig{
			Version: "upload-request-" + profile + "-v1",
			BeforeUpload: func(context.Context, upload.BeforeInput) (upload.BeforeDecision, error) {
				return upload.Upload, nil
			},
			Action: func(_ context.Context, file upload.File) (string, error) {
				info, err := file.Info()
				if err != nil {
					return "", err
				}
				if info.Name == "restricted.txt" {
					return "", fmt.Errorf("此文件暂不允许上传：%s", info.Name)
				}
				if strings.HasPrefix(info.Name, "report-") {
					return reportPath, nil
				}
				return otherPath, nil
			},
			Data: func(_ context.Context, file upload.File) (map[string]any, error) {
				info, err := file.Info()
				if err != nil {
					return nil, err
				}
				if info.Name == "missing-fields.txt" {
					return nil, fmt.Errorf("此文件的项目字段尚未准备好：%s", info.Name)
				}
				bytes, ok := info.Size.Get()
				if !ok {
					return nil, fmt.Errorf("文件缺少大小元信息：%s", info.Name)
				}
				category := "附件"
				if strings.HasPrefix(info.Name, "report-") {
					category = "报告"
				}
				return map[string]any{"purpose": "request-" + profile, "originalName": info.Name, "bytes": bytes, "uid": info.UID, "category": category}, nil
			},
		})
		if err != nil {
			return nil, err
		}
		mux.Handle(processor.Path(), server.EventHandler(processor))
		return processor, nil
	}
	routeProcessor, err := newProcessor("route")
	if err != nil {
		return nil, err
	}
	lifecycleProcessor, err := newProcessor("lifecycle")
	if err != nil {
		return nil, err
	}
	result := state.New("upload-request-result", "上传完成后显示服务器收到的文件与字段")
	changed, err := event.NewEndpoint[upload.Change]("/events/upload-request/change", func(_ context.Context, data upload.Change) (event.Result, error) {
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
				Fields map[string][]string `json:"fields"`
			}
			if err := info.Response.Decode(&response); err != nil {
				return event.Result{}, err
			}
			if len(response.Fields["category"]) != 1 || len(response.Fields["bytes"]) != 1 {
				return event.Result{}, fmt.Errorf("upload request: server receipt is missing file fields")
			}
			lines = append(lines, info.Name+" → "+response.Fields["category"][0]+"，"+response.Fields["bytes"][0]+" 字节")
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, strings.Join(lines, "\n")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	props := func(id, profile string, processor *upload.Processor) upload.Props {
		p := uploadProps(id, "", "request-"+profile)
		p.Data, p.Processor, p.Multiple = nil, processor, option.Some(true)
		return p
	}
	route := props("upload-request-route-control", "route", routeProcessor)
	route.OnChange = changed.Binding()
	lifecycle := props("upload-request-lifecycle-control", "lifecycle", lifecycleProcessor)
	lifecycle.Key = key.String("upload-request-lifecycle")
	existing, err := upload.NewFile(upload.FileInfo{UID: "request-existing", Name: "existing.txt", Status: option.Some(upload.Done)})
	if err != nil {
		return nil, err
	}
	lifecycle.DefaultFileList = option.Some([]upload.File{existing})
	body := func(revision string) templ.Component {
		return uploadColumn(element.New("span", element.Props{ID: "upload-request-lifecycle-revision"}, antgo.Text("内容版本："+revision)), uploadPicker(lifecycle, "选择附件"))
	}
	actions := []templ.Component{}
	for _, name := range []string{"close", "restore"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/upload-request/lifecycle/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "close" {
				view = element.New("span", element.Props{ID: "upload-request-lifecycle-closed"}, antgo.Text("上传区域已关闭"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("upload-request-lifecycle-region", view)}}, nil
		}, event.WithRegions("upload-request-lifecycle-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		label := "恢复上传区域"
		if name == "close" {
			label = "关闭上传区域"
		}
		actions = append(actions, button.New(button.Props{ID: "upload-request-lifecycle-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	return []Scenario{
		{ID: "upload-request-route", Title: "Go 按文件选择上传位置与字段", Description: "以 report- 开头的文件发送到报告接口，其它文件发送到附件接口。Go 在每个文件的 Action 之后计算 Data，将原文件名、大小与 UID 作为 multipart 字段发送，反馈来自服务器实际读取的字段。", Content: uploadColumn(uploadPicker(route, "选择报告与附件"), input.TextArea(input.TextAreaProps{ID: "upload-request-result", Bind: state.Bind(result), ReadOnly: true, Rows: option.Some(4), Attrs: templ.Attributes{"aria-label": "按文件请求结果"}, Style: semantic.Style{"width": "100%"}}))},
		{ID: "upload-request-lifecycle", Title: "请求配置错误与区域恢复", Description: "restricted.txt 不允许上传，missing-fields.txt 尚无必需字段；同批请求配置失败时保持当前列表，可重新选择其它文件。关闭区域会取消未完成的 Go 请求，恢复后继续使用独立的上传实例。", Content: uploadColumn(append([]templ.Component{antgo.Region("upload-request-lifecycle-region", body("0"))}, actions...)...)},
	}, nil
}
