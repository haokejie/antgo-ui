package demos

import (
	"context"
	"fmt"
	"io"
	"math"
	"net/http"
	"strconv"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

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

func UploadProgressScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	makeUpload := func(profile string, style progress.Props, values []float64) (templ.Component, error) {
		id := "upload-progress-" + profile + "-control"
		ref := upload.NewRef(id)
		controlsID := "upload-progress-" + profile + "-controls"
		feedback := state.New("upload-progress-"+profile+"-feedback", "选择文件后开始处理，再更新进度")
		changed, err := event.NewEndpoint[upload.Change]("/events/upload-progress/"+profile+"/change", func(_ context.Context, data upload.Change) (event.Result, error) {
			info, err := data.File.Info()
			if err != nil {
				return event.Result{}, err
			}
			file := ref.File(info.UID)
			controls := []templ.Component{button.New(button.Props{ID: "upload-progress-" + profile + "-start", OnClick: event.Do[button.Click](ref.OnBatchStart([]upload.BatchStartFile{{File: file, ParsedFile: &file}}))}, antgo.Text("开始处理"))}
			for index, percent := range values {
				label := strconv.FormatFloat(percent, 'f', -1, 64) + "%"
				controls = append(controls, button.New(button.Props{ID: fmt.Sprintf("upload-progress-%s-set-%d", profile, index), OnClick: event.Do[button.Click](ref.OnProgress(option.Some(percent), file))}, antgo.Text("更新至 "+label)))
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, fmt.Sprintf("%s：%.1f%%", info.Name, info.Percent.Or(0))))}, Fragments: []event.Fragment{event.Replace(controlsID, uploadColumn(controls...))}}, nil
		}, event.WithRegions(controlsID))
		if err != nil {
			return nil, err
		}
		mux.Handle(changed.Path(), server.EventHandler(changed))
		p := uploadProps(id, registerUploadMultipart(mux, "progress/"+profile), "progress-"+profile)
		p.Ref, p.Progress, p.BeforeUpload, p.OnChange = ref, &style, upload.BeforeRule{Decision: upload.Keep}, changed.Binding()
		p.Style = semantic.Style{"width": "100%"}
		if profile == "circle" {
			p.Styles = semantic.Styles{"item": {"height": "100px", "align-items": "flex-start"}}
		} else if profile == "content" {
			p.Styles = semantic.Styles{"item": {"height": "120px", "align-items": "flex-start"}}
		} else {
			p.Styles = semantic.Styles{"item": {"height": "54px", "align-items": "flex-start"}}
		}
		if profile == "line" {
			p.Styles["root"] = semantic.Style{"width": "100%"}
		}
		picker := uploadPicker(p, "选择文件")
		if style.Format != nil || style.Rounding != nil || style.ResolveSemantic != nil {
			renderer, err := upload.NewRenderer("/queries/upload-progress/"+profile, p, upload.RendererConfig{Version: "upload-progress-" + profile + "-v1"})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), server.EventHandler(renderer))
			picker = renderer.Upload(button.New(button.Props{ID: id + "-choose"}, antgo.Text("选择文件")))
		}
		return uploadColumn(picker, antgo.Region(controlsID, antgo.Text("选择文件后显示进度操作")),
			input.New(input.Props{ID: "upload-progress-" + profile + "-result", Bind: state.Bind(feedback), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "进度反馈 " + profile}, Style: semantic.Style{"width": "100%"}})), nil
	}
	gradient := progress.Gradient{{Position: "0%", Color: "#13c2c2"}, {Position: "100%", Color: "#722ed1"}}
	line, err := makeUpload("line", progress.Props{
		Class: "upload-progress-static-line", RootClass: "upload-progress-static-root",
		ShowInfo: option.Some(true), Size: progress.SizePair{Width: 288.0, Height: option.Some(14.0)},
		StrokeLinecap: "butt", StrokeColor: gradient, RailColor: option.Some("#f0e5ff"),
		Success:         &progress.SuccessOptions{Percent: option.Some(20.0), StrokeColor: "#52c41a"},
		PercentPosition: progress.PercentPosition{Align: "center", Type: "inner"},
		Attrs:           templ.Attributes{"aria-label": "文件处理进度", "aria-describedby": "upload-progress-static-explanation"},
		ClassNames:      semantic.ClassNames{"track": "upload-progress-static-track"},
		Styles:          semantic.Styles{"root": {"padding-block": "4px"}, "indicator": {"font-weight": "600"}},
	}, []float64{43.6, 78.2})
	if err != nil {
		return nil, err
	}
	success := state.New("upload-progress-content-success", 10.0)
	goContent, err := makeUpload("content", progress.Props{
		Class: "upload-progress-go", ShowInfo: option.Some(true), Steps: option.Some(7.0),
		Success:  &progress.SuccessOptions{Bind: state.Bind(success)},
		Rounding: func(step float64) float64 { return math.Floor(step) + 1 },
		Format: func(percent, successPercent float64) content.Node {
			return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				role, ok := upload.ContentRole(ctx)
				if !ok || role.Part != "progressFormat" {
					return fmt.Errorf("upload progress: missing format role")
				}
				owner := role.PhysicalOwner
				draft := state.New(owner+"-model", "Go 格式草稿")
				return element.New("span", element.Props{Style: semantic.Style{"display": "inline-flex", "flex-wrap": "wrap", "align-items": "center", "gap": "8px", "white-space": "normal"}},
					element.New("span", element.Props{ID: owner + "-text"}, antgo.Text(fmt.Sprintf("Go：%.1f%%，已核对 %.1f%%", percent, successPercent))),
					input.New(input.Props{ID: owner + "-draft", Key: key.String("progress-draft"), Bind: state.Bind(draft), Attrs: templ.Attributes{"aria-label": "Go 进度备注"}, Style: semantic.Style{"width": "160px", "max-width": "100%"}})).Render(ctx, w)
			}))
		},
		Attrs: templ.Attributes{"aria-label": "Go 计算的处理进度"},
		Style: semantic.Style{"width": "100%"},
		ResolveSemantic: func(info semantic.Info) semantic.Slots {
			p := info.Props.(progress.Props)
			class, color := "upload-progress-go-low", "#722ed1"
			if p.Percent.Or(0) >= 50 {
				class, color = "upload-progress-go-high", "#08979c"
			}
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": class}, Styles: semantic.Styles{"indicator": {"color": color, "pointer-events": "auto"}}}
		},
	}, []float64{31.4, 68.6})
	if err != nil {
		return nil, err
	}
	circle, err := makeUpload("circle", progress.Props{
		Type: progress.Circle, Class: "upload-progress-static-circle", ShowInfo: option.Some(true),
		Size:        progress.SizePair{Width: 76.0, Height: option.Some(76.0)},
		StrokeWidth: option.Some(8.0), StrokeColor: gradient,
		Success: &progress.SuccessOptions{Percent: option.Some(15.0), StrokeColor: "#52c41a"},
		Attrs:   templ.Attributes{"aria-label": "圆环处理进度"},
	}, []float64{72.4})
	if err != nil {
		return nil, err
	}
	named, err := makeUpload("named", progress.Props{
		Class: "upload-progress-named", ShowInfo: option.Some(true), Steps: option.Some(7.0),
		Size: "small", RoundingMode: progress.Floor,
		FormatTemplate: option.Some("已处理 {percent}%"),
		StrokeColor:    []string{"#13c2c2", "#13c2c2", "#1677ff", "#1677ff", "#722ed1", "#722ed1", "#eb2f96"},
		Attrs:          templ.Attributes{"aria-label": "七段处理进度"},
	}, []float64{43.6, 61.7})
	if err != nil {
		return nil, err
	}
	return []Scenario{
		{ID: "upload-progress-static", Title: "上传进度的完整样式与成功部分", Description: "选择真实文件后由实例方法开始处理并更新进度。线条使用渐变、独立成功部分、二元尺寸与语义样式；圆环使用同一有序渐变和宽高尺寸。aria-valuenow 始终表示文件的当前进度，Success 单独标记已核对的部分。", Content: uploadColumn(element.New("span", element.Props{ID: "upload-progress-static-explanation"}, antgo.Text("主进度与已核对成功部分分别绘制。")), line, circle)},
		{ID: "upload-progress-named", Title: "浏览器内的进度文字与分段取整", Description: "FormatTemplate 随当前文件百分比同步更新文字，七段进度使用命名 Floor 规则取整；不需要为每次进度请求 Go 内容。", Content: named},
		{ID: "upload-progress-content", Title: "真实 Go 格式内容与持续计算", Description: "显式 Renderer 按当前文件进度执行 Go Format、分段 Rounding 和语义回调。备注输入框使用稳定模型，进度更新后保留草稿；已核对部分独立绑定，同样参与本次 Go 格式计算。", Content: uploadColumn(goContent, button.New(button.Props{ID: "upload-progress-content-success-set", OnClick: event.Do[button.Click](state.Set(success, 18.0))}, antgo.Text("已核对部分更新至 18%")))},
	}, nil
}
