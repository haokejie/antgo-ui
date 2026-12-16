package demos

import (
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

type contactValues struct {
	Name    string `json:"name"`
	Contact bool   `json:"contact"`
	Email   string `json:"email,omitempty"`
}

func contactForm(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	ref := form.NewRef("contact-settings", option.Some(contactValues{Name: "周宁"}))
	props := form.Props[contactValues]{Ref: ref, LabelCol: &grid.ColProps{Span: 6, XS: 24, SM: 6}, WrapperCol: &grid.ColProps{Span: 18, XS: 24, SM: 18},
		LabelWrap: option.Some(true), RequiredMark: form.Optional, ClassNames: semantic.ClassNames{"label": "contact-label", "helpItem": "contact-error"}, Styles: semantic.Styles{"extra": {"color": "#52667a"}}}
	email, err := form.NewUpdateRenderer("/queries/contact/details", "contact-details", props, form.UpdateProps[contactValues]{
		ItemProps: form.ItemProps{Dependencies: []form.NamePath{form.Path("contact")}, NoStyle: true},
		Render: func(info form.UpdateInfo[contactValues]) templ.Component {
			if !info.Current.Contact {
				return templ.NopComponent
			}
			return form.Item(form.ItemProps{ID: "contact-email-item", Name: form.Path("email"), Label: "邮箱", Required: option.Some(true), Rules: []form.Rule{form.Required("请输入邮箱")}, Extra: "仅用于接收项目通知"}, input.New(input.Props{ID: "contact-email"}))
		},
	})
	if err != nil {
		return Scenario{}, err
	}
	summary, err := form.NewUpdateRenderer("/queries/contact/summary", "contact-summary", props, form.UpdateProps[contactValues]{
		ItemProps:    form.ItemProps{NoStyle: true},
		ShouldUpdate: func(before, after contactValues) bool { return before.Name != after.Name },
		Render: func(info form.UpdateInfo[contactValues]) templ.Component {
			return element.New("output", element.Props{ID: "contact-preview", Style: semantic.Style{"display": "block", "margin-bottom": "12px"}, Attrs: templ.Attributes{"aria-live": "polite", "data-previous": info.Previous.Name}}, antgo.Text("联系人姓名为"+info.Current.Name))
		},
	})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(email.Path(), app.EventHandler(email))
	mux.Handle(summary.Path(), app.EventHandler(summary))
	content := config.Provider(config.Props{ID: "contact-provider", Form: &config.FormConfig{
		LabelAlign: "left", Colon: option.Some(false), Config: semantic.Config{ClassNames: semantic.ClassNames{"label": "settings-label"}, Styles: semantic.Styles{"label": {"color": "#304e70"}}},
	}}, form.New(props,
		form.Item(form.ItemProps{ID: "contact-name-item", Name: form.Path("name"), Label: "姓名：", Colon: option.Some(true), Tooltip: "通知中显示的姓名", Rules: []form.Rule{form.Required("请输入姓名")}}, input.New(input.Props{ID: "contact-name"})),
		form.Item(form.ItemProps{ID: "contact-check-item", Name: form.Path("contact"), Label: "通知", HTMLFor: option.Null[string](), Tooltip: "启用后填写邮箱"}, checkbox.New(checkbox.Props{ID: "contact-enabled"}, antgo.Text("邮件通知"))),
		email.Item(), summary.Item(),
		element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "8px", "flex-wrap": "wrap"}}, button.New(button.Props{ID: "contact-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("检查资料")),
			button.New(button.Props{ID: "contact-reset", HTMLType: button.Reset}, antgo.Text("重置"))),
	))
	return Scenario{ID: "form-component-update", Wide: true, Title: "标签布局与联动字段", Description: "修改姓名时更新下方预览。启用邮件通知后显示邮箱，关闭再开启会保留已填的地址。", Content: element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "600px"}}, content)}, nil
}
