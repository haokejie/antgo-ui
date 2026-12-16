package demos

import (
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func UploadAudit(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	items := []struct {
		profile string
		body    templ.Component
	}{}
	basicPath := registerUploadMultipart(mux, "basic")
	basic := uploadProps("upload-audit-basic", basicPath, "basic")
	basic.Accept = ".txt"
	drag := uploadProps("upload-audit-drag", basicPath, "basic")
	drag.Multiple = option.Some(true)
	items = append(items, struct {
		profile string
		body    templ.Component
	}{"basic", uploadColumn(uploadPicker(basic, "选择文本文件"), upload.NewDragger(upload.DraggerProps{Props: drag, Height: option.Some(150.0)}, element.New("p", element.Props{Class: "ant-upload-text"}, antgo.Text("点击或拖入文本文件")), element.New("p", element.Props{Class: "ant-upload-hint"}, antgo.Text("每个文件通过独立 multipart 请求上传。"))))})
	limitsPath := registerUploadMultipart(mux, "limits")
	many := uploadProps("upload-audit-many", limitsPath, "limits")
	many.Multiple, many.MaxCount = option.Some(true), option.Some(2.0)
	replace := uploadProps("upload-audit-replace", limitsPath, "limits")
	replace.MaxCount = option.Some(1.0)
	items = append(items, struct {
		profile string
		body    templ.Component
	}{"limits", uploadColumn(uploadPicker(many, "最多保留两个文件"), uploadPicker(replace, "选择新文件替换旧文件"))})
	policyPath := registerUploadMultipart(mux, "decisions")
	policy, err := uploadPolicy(uploadProps("upload-audit-policy", policyPath, "decisions"))
	if err != nil {
		return nil, err
	}
	items = append(items, struct {
		profile string
		body    templ.Component
	}{"decisions", uploadColumn(uploadPicker(policy, "选择接受、保留或忽略的文件"))})
	contentPath := registerUploadMultipart(mux, "content")
	region, err := uploadRegion(mux, server, "content", "upload-audit-content", contentPath)
	if err != nil {
		return nil, err
	}
	items = append(items, struct {
		profile string
		body    templ.Component
	}{"content", region})
	result := []Scenario{}
	for _, item := range items {
		result = append(result, Scenario{ID: "upload-" + item.profile + "-demo", Title: item.profile, Description: "Native Upload " + item.profile + " audit", Wide: true, Content: config.Provider(config.Props{ID: "upload-" + item.profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "upload-audit"}}}, element.New("div", element.Props{ID: "upload-audit-host", Style: semantic.Style{"align-self": "flex-start", "display": "flex", "flex-direction": "column", "gap": "16px", "width": "720px", "max-width": "100%"}}, item.body))})
	}
	return result, nil
}
