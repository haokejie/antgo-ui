package demos

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

const TypographyCopyExample = `mux.HandleFunc("/sources/report-copy", func(w http.ResponseWriter, r *http.Request) {
    if r.Method != http.MethodPost {
        w.WriteHeader(http.StatusMethodNotAllowed)
        return
    }
    w.Header().Set("Content-Type", "application/json; charset=utf-8")
    json.NewEncoder(w).Encode("本次复制的项目说明")
})
typography.Paragraph(typography.ParagraphProps{
    Props: typography.Props{Content: content.Text("复制项目说明")},
    Copyable: &typography.CopyConfig{
        Text: typography.CopyTextSource{
            URL: "/sources/report-copy",
            Headers: map[string]string{"X-Copy-Source": "report"},
        },
        Format: "text/plain",
    },
})
// 每次点击才 POST，来源不接收正文或 DOM 参数；响应必须是 JSON string。
// 空字符串沿原规则复制 children。Format 也可设为 text/html。`

func TypographyCopyScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	for _, profile := range []string{"plain", "html", "fallback"} {
		mux.HandleFunc("/sources/typography-copy/"+profile, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost {
				w.Header().Set("Allow", http.MethodPost)
				w.WriteHeader(http.StatusMethodNotAllowed)
				return
			}
			defer r.Body.Close()
			body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1024))
			if err != nil || len(body) != 0 {
				http.Error(w, "copy source expects an empty request body", http.StatusBadRequest)
				return
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("X-Copy-Source-Received", r.Header.Get("X-Copy-Source"))
			w.Header().Set("X-Copy-Request-Bytes", "0")
			switch r.URL.Query().Get("result") {
			case "unavailable":
				http.Error(w, "copy source unavailable", http.StatusServiceUnavailable)
				return
			case "invalid":
				_, _ = io.WriteString(w, `{"text":`)
				return
			case "pending":
				w.WriteHeader(http.StatusOK)
				if f, ok := w.(http.Flusher); ok {
					f.Flush()
				}
				<-r.Context().Done()
				return
			}
			text := "AntGo UI 异步复制内容"
			switch profile {
			case "html":
				text = "<strong>AntGo UI</strong> · <em>格式化内容</em>"
			case "fallback":
				text = ""
			}
			_ = json.NewEncoder(w).Encode(text)
		})
	}
	feedback := state.New("typography-copy-feedback", "等待复制完成")
	copied, err := event.NewEndpoint[event.DOMEvent]("/events/typography-copy/copied", func(_ context.Context, e event.DOMEvent) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, fmt.Sprintf("已收到 %s 复制回调", e.Type)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(copied.Path(), app.EventHandler(copied))
	source := func(profile string) typography.CopyTextSource {
		return typography.CopyTextSource{URL: "/sources/typography-copy/" + profile, Headers: map[string]string{"X-Copy-Source": profile}}
	}
	plain := func() templ.Component {
		return typography.Paragraph(typography.ParagraphProps{Props: typography.Props{ID: "typography-copy-plain", Key: key.String("typography-copy-plain"), Content: content.Text("复制项目说明的最新正文")}, Copyable: &typography.CopyConfig{Text: source("plain"), Format: "text/plain", OnCopy: copied.Binding()}})
	}
	actions := []templ.Component{}
	for _, name := range []string{"refresh", "remove"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/typography-copy/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := plain()
			if name == "remove" {
				view = element.New("span", element.Props{ID: "typography-copy-removed"}, antgo.Text("项目说明已移除"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("typography-copy-region", view)}}, nil
		}, event.WithRegions("typography-copy-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		label := "刷新项目说明"
		if name == "remove" {
			label = "移除项目说明"
		}
		actions = append(actions, button.New(button.Props{ID: "typography-copy-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	plainContent := []templ.Component{antgo.Region("typography-copy-region", plain()), input.New(input.Props{ID: "typography-copy-feedback", Bind: state.Bind(feedback), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "异步复制回调"}, Style: semantic.Style{"width": "100%"}})}
	plainContent = append(plainContent, actions...)
	return []Scenario{
		{ID: "typography-copy-async", Title: "按需取得复制正文", Description: "点击复制图标时从 Go HTTP 来源取得项目说明，完成后显示回调。刷新说明继续使用相同来源，移除后可通过刷新重新展示。", Content: datepickerNormalColumn(plainContent...)},
		{ID: "typography-copy-html", Title: "复制含格式的说明", Description: "来源返回包含 strong 与 em 的 HTML 字符串。text/html 保留剪贴板的 HTML 与纯文本两种格式，可粘贴到支持格式的编辑器。", Content: datepickerNormalColumn(typography.Paragraph(typography.ParagraphProps{Props: typography.Props{ID: "typography-copy-html-text", Content: content.Text("AntGo UI · 格式化内容")}, Copyable: &typography.CopyConfig{Text: source("html"), Format: "text/html"}}))},
		{ID: "typography-copy-fallback", Title: "空结果使用当前正文", Description: "来源返回空字符串时，沿原复制规则使用当前 children。点击图标可复制下方这句正文。", Content: datepickerNormalColumn(typography.Paragraph(typography.ParagraphProps{Props: typography.Props{ID: "typography-copy-fallback-text", Content: content.Text("空结果时复制这段正文")}, Copyable: &typography.CopyConfig{Text: source("fallback"), Format: "text/plain"}}))},
	}, nil
}
