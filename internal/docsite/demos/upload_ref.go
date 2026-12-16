package demos

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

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

func UploadRefScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	local := func(id, label string, actions ...event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
	}
	result := func(id string, model state.Ref[string]) templ.Component {
		return input.TextArea(input.TextAreaProps{ID: id, Bind: state.Bind(model), ReadOnly: true, Rows: option.Some(4), Attrs: templ.Attributes{"aria-label": "实例回调元信息 " + id}, Style: semantic.Style{"width": "100%"}})
	}
	snapshot := func(id string, model state.Ref[[]upload.File]) templ.Component {
		return upload.New(upload.Props{ID: id, Bind: state.Bind(model), Disabled: option.Some(true), ShowUploadListConfig: &upload.ListConfig{ShowRemoveIcon: option.Some(false)}})
	}
	manualRef := upload.NewRef("upload-ref-manual-control")
	manualSource := state.New("upload-ref-manual-source", []upload.File{})
	manualFiles := state.New("upload-ref-manual-files", []upload.File{})
	manualResult := state.New("upload-ref-manual-result", "选择文件后可调用实例方法；下方列表显示 Capture 的结果")
	manualControls := "upload-ref-manual-controls"
	manualChanged, err := event.NewEndpoint[upload.Change]("/events/upload-ref/manual/change", func(_ context.Context, data upload.Change) (event.Result, error) {
		info, err := data.File.Info()
		if err != nil {
			return event.Result{}, err
		}
		metadata, err := json.Marshal(data.File.Value())
		if err != nil {
			return event.Result{}, err
		}
		file := manualRef.File(info.UID)
		capture := upload.Capture(manualRef.GetFileList(), manualFiles)
		controls := uploadColumn(
			element.New("span", element.Props{ID: "upload-ref-manual-current"}, antgo.Text("当前文件："+info.Name)),
			local("upload-ref-manual-start", "开始处理", manualRef.OnBatchStart([]upload.BatchStartFile{{File: file, ParsedFile: &file}}), capture),
			local("upload-ref-manual-progress", "更新到 40%", manualRef.OnProgress(option.Some(40.0), file), capture),
			local("upload-ref-manual-error", "标记处理失败", manualRef.OnError(fmt.Errorf("文件处理未完成"), map[string]any{"stage": "review"}, file), capture),
			local("upload-ref-manual-success", "标记处理成功", manualRef.OnSuccess(map[string]any{"ok": true, "source": "Ref.OnSuccess"}, file), capture),
		)
		return event.Result{Commands: []event.Command{event.Send(state.Set(manualResult, string(metadata)))}, Fragments: []event.Fragment{event.Replace(manualControls, controls)}}, nil
	}, event.WithRegions(manualControls))
	if err != nil {
		return nil, err
	}
	mux.Handle(manualChanged.Path(), server.EventHandler(manualChanged))
	manual := uploadProps(manualRef.ID(), registerUploadMultipart(mux, "ref/manual"), "ref-manual")
	manual.Ref, manual.BeforeUpload, manual.OnChange = manualRef, upload.BeforeRule{Decision: upload.Keep}, manualChanged.Binding()
	manual.Bind = state.Bind(manualSource)
	manualDemo := uploadColumn(uploadPicker(manual, "选择文件，仅保留列表"),
		antgo.Region(manualControls, antgo.Text("选择文件后显示该文件的操作")),
		local("upload-ref-manual-capture", "捕获当前列表", upload.Capture(manualRef.GetFileList(), manualFiles)),
		snapshot("upload-ref-manual-snapshot", manualFiles), result("upload-ref-manual-result", manualResult))

	xhrRef := upload.NewRef("upload-ref-xhr-control")
	xhrFiles := state.New("upload-ref-xhr-files", []upload.File{})
	xhrResult := state.New("upload-ref-xhr-result", "上传完成后可复用本实例持有的真实 XHR")
	xhrControls := "upload-ref-xhr-controls"
	xhrChanged, err := event.NewEndpoint[upload.Change]("/events/upload-ref/xhr/change", func(_ context.Context, data upload.Change) (event.Result, error) {
		info, err := data.File.Info()
		if err != nil {
			return event.Result{}, err
		}
		metadata, err := json.Marshal(data.File.Value())
		if err != nil {
			return event.Result{}, err
		}
		view := antgo.Text("文件上传中，完成后可复用 XHR")
		if info.Status.Or("") == upload.Done {
			view = local("upload-ref-xhr-success", "用原 XHR 再次通知成功", xhrRef.OnSuccess(map[string]any{"ok": true, "source": "Ref.XHR", "server": info.Response}, xhrRef.File(info.UID), xhrRef.XHR(info.UID)), upload.Capture(xhrRef.GetFileList(), xhrFiles))
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(xhrResult, string(metadata)))}, Fragments: []event.Fragment{event.Replace(xhrControls, view)}}, nil
	}, event.WithRegions(xhrControls))
	if err != nil {
		return nil, err
	}
	mux.Handle(xhrChanged.Path(), server.EventHandler(xhrChanged))
	xhr := uploadProps(xhrRef.ID(), registerUploadMultipart(mux, "ref/xhr"), "ref-xhr")
	xhr.Ref, xhr.OnChange = xhrRef, xhrChanged.Binding()
	xhrDemo := uploadColumn(uploadPicker(xhr, "上传文件，保留真实 XHR"),
		antgo.Region(xhrControls, antgo.Text("选择并上传文件后显示实例操作")),
		snapshot("upload-ref-xhr-snapshot", xhrFiles), result("upload-ref-xhr-result", xhrResult))

	lifecycleRef := upload.NewRef("upload-ref-lifecycle-control")
	lifecycleFiles := state.New("upload-ref-lifecycle-files", []upload.File{})
	nativeElement := state.New("upload-ref-lifecycle-native", upload.NativeElementDescriptor{})
	lifecycleResult := state.New("upload-ref-lifecycle-result", "关闭上传区域后恢复为新的空实例")
	lifecycleChanged, err := event.NewEndpoint[upload.Change]("/events/upload-ref/lifecycle/change", func(_ context.Context, data upload.Change) (event.Result, error) {
		metadata, err := json.Marshal(data.File.Value())
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(lifecycleResult, string(metadata)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(lifecycleChanged.Path(), server.EventHandler(lifecycleChanged))
	lifecycle := uploadProps(lifecycleRef.ID(), registerUploadMultipart(mux, "ref/lifecycle"), "ref-lifecycle")
	lifecycle.Ref, lifecycle.Key, lifecycle.BeforeUpload, lifecycle.OnChange = lifecycleRef, key.String(lifecycleRef.ID()), upload.BeforeRule{Decision: upload.Keep}, lifecycleChanged.Binding()
	body := func(revision string) templ.Component {
		return uploadColumn(element.New("span", element.Props{ID: "upload-ref-lifecycle-revision"}, antgo.Text("内容版本："+revision)), uploadPicker(lifecycle, "选择本地文件"),
			local("upload-ref-lifecycle-capture", "捕获文件列表与根元素", upload.Capture(lifecycleRef.GetFileList(), lifecycleFiles), upload.Capture(lifecycleRef.GetNativeElement(), nativeElement)))
	}
	actions := []templ.Component{}
	for _, name := range []string{"close", "restore"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/upload-ref/lifecycle/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "close" {
				view = element.New("span", element.Props{ID: "upload-ref-lifecycle-closed"}, antgo.Text("上传区域已关闭"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("upload-ref-lifecycle-region", view)}}, nil
		}, event.WithRegions("upload-ref-lifecycle-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		label := "恢复上传区域"
		if name == "close" {
			label = "关闭上传区域"
		}
		actions = append(actions, button.New(button.Props{ID: "upload-ref-lifecycle-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	actions = append(actions, snapshot("upload-ref-lifecycle-snapshot", lifecycleFiles),
		input.New(input.Props{ID: "upload-ref-lifecycle-native-id", Bind: state.Field[string](nativeElement, state.Path("id")), ReadOnly: true, Placeholder: "捕获的根元素 ID", Attrs: templ.Attributes{"aria-label": "捕获的根元素 ID"}, Style: semantic.Style{"width": "100%"}}),
		input.New(input.Props{ID: "upload-ref-lifecycle-native-component", Bind: state.Field[string](nativeElement, state.Path("component")), ReadOnly: true, Placeholder: "捕获的组件类型", Attrs: templ.Attributes{"aria-label": "捕获的组件类型"}, Style: semantic.Style{"width": "100%"}}),
		result("upload-ref-lifecycle-result", lifecycleResult))
	lifecycleDemo := uploadColumn(append([]templ.Component{antgo.Region("upload-ref-lifecycle-region", body("0"))}, actions...)...)
	return []Scenario{
		{ID: "upload-ref-manual", Title: "按真实文件调用实例方法", Description: "选择文件只保留本地列表，再按需开始处理、更新进度或标记成功与失败。这些方法调用原 Upload 回调，不发送上传请求；每次操作后按命令顺序捕获列表，下方只读列表展示捕获结果。", Content: manualDemo},
		{ID: "upload-ref-xhr", Title: "复用已完成请求的真实 XHR", Description: "先用默认请求真实上传文件，再用当前 UID 选择这个实例持有的 File 与 XHR，重新通知成功。Go 只声明能力选择器，不能用文件元信息或响应描述创建浏览器 XHR。", Content: xhrDemo},
		{ID: "upload-ref-lifecycle", Title: "实例查询与区域启停", Description: "捕获读取当前挂载实例的文件列表与根元素描述，根 ID 和组件类型直接绑定到只读输入框。关闭区域释放原文件能力，恢复后从新的空列表继续选择；RootID 指向实际 Upload 根元素，隐藏文件输入框使用公开 ID。", Content: lifecycleDemo},
	}, nil
}
