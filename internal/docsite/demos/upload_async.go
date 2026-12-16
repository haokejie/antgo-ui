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

func UploadAsyncScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	before, err := upload.NewProcessor("/queries/upload-async/before", upload.ProcessorConfig{
		Version: "upload-async-before-v1",
		BeforeUpload: func(_ context.Context, data upload.BeforeInput) (upload.BeforeDecision, error) {
			info, err := data.File.Info()
			if err != nil {
				return "", err
			}
			switch {
			case strings.HasSuffix(info.Name, ".ignore.txt"):
				return upload.Ignore, nil
			case strings.HasSuffix(info.Name, ".keep.txt"):
				return upload.Keep, nil
			case strings.HasSuffix(info.Name, ".reject.txt"):
				return "", fmt.Errorf("服务器拒绝此文件：%s", info.Name)
			default:
				return upload.Upload, nil
			}
		},
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(before.Path(), server.EventHandler(before))
	remove, err := upload.NewProcessor("/queries/upload-async/remove", upload.ProcessorConfig{
		Version: "upload-async-remove-v1",
		OnRemove: func(_ context.Context, file upload.File) (bool, error) {
			info, err := file.Info()
			if err != nil {
				return false, err
			}
			switch info.Name {
			case "locked.txt":
				return false, nil
			case "failed.txt":
				return false, fmt.Errorf("服务器暂时无法删除：%s", info.Name)
			default:
				return true, nil
			}
		},
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(remove.Path(), server.EventHandler(remove))
	result := state.New("upload-async-result", "选择文件后显示当前列表状态")
	changed, err := event.NewEndpoint[upload.Change]("/events/upload-async/change", func(_ context.Context, data upload.Change) (event.Result, error) {
		lines := make([]string, 0, len(data.FileList))
		for _, file := range data.FileList {
			info, err := file.Info()
			if err != nil {
				return event.Result{}, err
			}
			status := "仅保留列表"
			switch info.Status.Or("") {
			case upload.Uploading:
				status = "正在上传"
			case upload.Done:
				status = "已上传"
			case upload.Error:
				status = "上传失败"
			}
			lines = append(lines, info.Name+" · "+status)
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, strings.Join(lines, "\n")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	beforeProps := uploadProps("upload-async-before-control", registerUploadMultipart(mux, "async/before"), "async-before")
	beforeProps.Multiple, beforeProps.Processor, beforeProps.OnChange = option.Some(true), before, changed.Binding()
	seeded := []upload.File{}
	for _, name := range []string{"removable.txt", "locked.txt", "failed.txt"} {
		file, err := upload.NewFile(upload.FileInfo{UID: "async-" + name, Name: name, Status: option.Some(upload.Done)})
		if err != nil {
			return nil, err
		}
		seeded = append(seeded, file)
	}
	removeProps := uploadProps("upload-async-remove-control", registerUploadMultipart(mux, "async/remove"), "async-remove")
	removeProps.Processor, removeProps.DefaultFileList = remove, option.Some(seeded)
	lifecycleProps := uploadProps("upload-async-lifecycle-control", registerUploadMultipart(mux, "async/lifecycle"), "async-lifecycle")
	lifecycleProps.Processor, lifecycleProps.Key = before, key.String("upload-async-lifecycle")
	body := func(revision string) templ.Component {
		return uploadColumn(element.New("span", element.Props{ID: "upload-async-lifecycle-revision"}, antgo.Text("内容版本："+revision)), uploadPicker(lifecycleProps, "选择附件"))
	}
	closeRegion, err := event.NewEndpoint[button.Click]("/actions/upload-async/lifecycle/close", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("upload-async-lifecycle-region", element.New("span", element.Props{ID: "upload-async-lifecycle-closed"}, antgo.Text("上传区域已关闭")))}}, nil
	}, event.WithRegions("upload-async-lifecycle-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(closeRegion.Path(), server.EventHandler(closeRegion))
	restoreRegion, err := event.NewEndpoint[button.Click]("/actions/upload-async/lifecycle/restore", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("upload-async-lifecycle-region", body("1"))}}, nil
	}, event.WithRegions("upload-async-lifecycle-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(restoreRegion.Path(), server.EventHandler(restoreRegion))
	return []Scenario{
		{ID: "upload-async-before", Title: "Go 判断上传、保留与忽略", Description: "选择多个文件后由 Go 查询分别判断。普通文件上传；以 .keep.txt 结尾的文件仅保留列表；.ignore.txt 不进入列表；.reject.txt 的服务端错误按原规则保留为未上传项。同批文件判断全部结束后再开始上传。", Content: uploadColumn(uploadPicker(beforeProps, "选择多份文件"), input.TextArea(input.TextAreaProps{ID: "upload-async-result", Bind: state.Bind(result), ReadOnly: true, Rows: option.Some(4), Attrs: templ.Attributes{"aria-label": "异步上传列表状态"}, Style: semantic.Style{"width": "100%"}}))},
		{ID: "upload-async-remove", Title: "Go 确认删除", Description: "removable.txt 可以删除；locked.txt 由 Go 否决；failed.txt 的服务端判断返回错误。否决或失败都保留原文件记录，不提前从列表移除。", Content: uploadPicker(removeProps, "新增可删除文件")},
		{ID: "upload-async-lifecycle", Title: "关闭与恢复上传区域", Description: "服务端判断或上传进行时，可以关闭本上传区域；卸载会取消仍未完成的本实例请求。恢复后使用相同的上传入口继续选择，已关闭实例的回包不重新创建条目。", Content: uploadColumn(antgo.Region("upload-async-lifecycle-region", body("0")), button.New(button.Props{ID: "upload-async-lifecycle-close", OnClick: closeRegion.Binding()}, antgo.Text("关闭上传区域")), button.New(button.Props{ID: "upload-async-lifecycle-restore", OnClick: restoreRegion.Binding()}, antgo.Text("恢复上传区域")))},
	}, nil
}
