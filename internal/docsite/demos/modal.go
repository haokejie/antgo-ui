package demos

import (
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

const ModalExample = `opened := state.New("dialog-open", false)
antgo.Group(
    button.New(button.Props{
        OnClick: event.Do[button.Click](state.Set(opened, true)),
    }, antgo.Text("打开对话框")),
    modal.New(modal.Props{
        Title: content.Text("编辑资料"), Bind: state.Bind(opened),
        OnOk: event.Do[event.DOMEvent](state.Set(opened, false)),
        OnCancel: event.Do[event.DOMEvent](state.Set(opened, false)),
    }, antgo.Text("由业务回调明确关闭对话框。")),
)`

func ModalScenarios(_ *http.ServeMux, _ *antgo.App) ([]Scenario, error) {
	makeModal := func(id, label string, p modal.Props, children ...templ.Component) templ.Component {
		opened := state.New(id+"-open", false)
		p.ID, p.Key, p.Bind = id, key.String(id), state.Bind(opened)
		p.OnOk = event.Do[event.DOMEvent](state.Set(opened, false))
		p.OnCancel = event.Do[event.DOMEvent](state.Set(opened, false))
		p.OkButtonProps, p.CancelButtonProps = &button.Props{ID: id + "-ok"}, &button.Props{ID: id + "-cancel"}
		return antgo.Group(button.New(button.Props{ID: id + "-open", OnClick: event.Do[button.Click](state.Set(opened, true))}, antgo.Text(label)), modal.New(p, children...))
	}
	return []Scenario{
		{ID: "modal-basic", Title: "基本对话框", Description: "确认和取消由业务更新打开模型，关闭后焦点回到触发按钮。", Content: makeModal("modal-normal-basic", "打开对话框", modal.Props{Title: content.Text("编辑资料")}, antgo.Text("点击确认、取消、关闭按钮或遮罩，或按 Escape 关闭。"))},
		{ID: "modal-footer", Title: "自定义页脚", Description: "FooterRender 使用真实的确认和取消 Button，不克隆 Go 内容。", Content: makeModal("modal-normal-footer", "查看自定义页脚", modal.Props{Title: content.Text("检查修改"), FooterRender: func(info modal.FooterRenderInfo) content.Node {
			return content.View(antgo.Group(element.New("span", element.Props{ID: "modal-normal-footer-note", Style: semantic.Style{"margin-inline-end": "16px"}}, antgo.Text("确认后保存本次修改")), info.CancelBtn(), info.OkBtn()))
		}}, antgo.Text("页脚中的两个按钮沿用当前 Modal 的回调、文案与状态。"))},
		{ID: "modal-content", Title: "保留输入草稿", Description: "ForceRender 保留同一份 Go 输入，关闭后再次打开可继续编辑。", Content: makeModal("modal-normal-content", "编辑备注", modal.Props{Title: content.Text("编辑备注"), ForceRender: true}, input.New(input.Props{ID: "modal-normal-draft", Key: key.String("draft"), DefaultValue: option.Some("继续编辑这份草稿"), Attrs: templ.Attributes{"aria-label": "对话框备注"}}))},
		{ID: "modal-loading", Title: "加载状态", Description: "Loading 用 Skeleton 显示内容加载状态，关闭按钮和遮罩仍可使用。", Content: makeModal("modal-normal-loading", "查看加载状态", modal.Props{Title: content.Text("正在加载"), Loading: true}, antgo.Text("加载完成后的内容"))},
		{ID: "modal-responsive", Title: "响应式宽度", Description: "使用原生断点宽度变量；窄屏保留页面边距，宽屏显示更宽的内容。", Content: makeModal("modal-normal-responsive", "查看响应式对话框", modal.Props{Title: content.Text("响应式内容"), Centered: option.Some(true), Width: map[string]any{"xs": "calc(100vw - 32px)", "sm": 520, "lg": 680}}, antgo.Text("改变视口宽度时，对话框按照当前断点调整。"))},
	}, nil
}
