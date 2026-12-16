package form_test

import (
	"bytes"
	"strings"
	"testing"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func formHTML(t *testing.T, component templ.Component) string {
	t.Helper()
	page, err := prepare(t, component)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err := page.Body().Render(t.Context(), &out); err != nil {
		t.Fatal(err)
	}
	return out.String()
}

func TestFormPresentationDefaultsAndItemOverrides(t *testing.T) {
	props := form.Props[profile]{ID: "signup", LabelCol: &grid.ColProps{Span: 6, MD: grid.ColSize{Span: 8}}, WrapperCol: &grid.ColProps{Span: 18, MD: grid.ColSize{Span: 16}}, ClassNames: semantic.ClassNames{"label": "local-label"}, Styles: semantic.Styles{"extra": {"color": "red"}}}
	markup := formHTML(t, config.Provider(config.Props{ID: "presentation", Form: &config.FormConfig{
		Config:       semantic.Config{ClassNames: semantic.ClassNames{"root": "provider-root", "label": "provider-label", "helpItem": "provider-help", "content": "provider-content", "extra": "provider-extra"}},
		RequiredMark: form.Optional, LabelAlign: "left", LabelWrap: option.Some(true), Colon: option.Some(false), Tooltip: &form.TooltipConfig{Placement: "bottom", Icon: content.Text("?")},
	}}, form.New(props,
		form.Item(form.ItemProps{ID: "name-item", Name: form.Path("name"), Label: "Name：", Colon: option.Some(true), HTMLFor: "other", Tooltip: "Person name", Rules: []form.Rule{form.Required("required")}, Extra: "more", Help: option.Some("help")}, input.New(input.Props{})),
		form.Item(form.ItemProps{ID: "second-item", Label: "Other", HTMLFor: option.Null[string](), LabelCol: &grid.ColProps{Span: 4}, WrapperCol: &grid.ColProps{Span: 20}, LabelAlign: "right"}, templ.Raw("test")),
		form.Item(form.ItemProps{LabelContent: content.Null()}, templ.Raw("offset")),
	)))
	for _, v := range []string{"provider-root", "provider-label local-label", "provider-help", "provider-content", "provider-extra", "ant-col-6", "ant-col-md-8", "ant-col-18", "ant-col-md-16", "ant-col-4", "ant-col-20", "ant-col-offset-6", "ant-col-md-offset-8", "ant-form-item-label-left", "ant-form-item-label-wrap", "ant-form-item-required-mark-optional", `for="other"`, "ant-form-item-optional", "ant-form-item-no-colon", "ant-form-item-tooltip", "Person name", `data-form-label-tooltip="signup"`, `data-antgo-semantic-part="extra"`} {
		if !strings.Contains(markup, v) {
			t.Errorf("missing %q", v)
		}
	}
	if strings.Contains(markup, `id="second-item-label" for=`) || strings.Contains(markup, ">Name：<") {
		t.Error("htmlFor or colon override lost")
	}
}

func TestFormLabelWithoutControlOmitsOnlyImplicitTarget(t *testing.T) {
	markup := formHTML(t, form.New(form.Props[profile]{ID: "signup"},
		form.Item(form.ItemProps{ID: "group", Label: "Group"}, templ.Raw("grouped content")),
		form.Item(form.ItemProps{ID: "external", Label: "External", HTMLFor: "custom-id"}, templ.Raw("external control")),
		form.Item(form.ItemProps{ID: "empty", Label: "Empty", HTMLFor: ""}, templ.Raw("explicit empty target")),
		form.Item(form.ItemProps{ID: "disabled", Label: "Name", Name: form.Path("name"), HTMLFor: option.Null[string]()}, input.New(input.Props{ID: "custom-id"})),
	))
	for id, target := range map[string]string{"group": "", "external": ` for="custom-id"`, "empty": ` for=""`, "disabled": ""} {
		_, rest, found := strings.Cut(markup, `<label id="`+id+`-label"`)
		label, _, closed := strings.Cut(rest, ">")
		if !found || !closed {
			t.Fatalf("missing label for %s", id)
		}
		if strings.Contains(label, " for=") != (target != "") || !strings.Contains(label, target) {
			t.Errorf("%s label attributes %q, expected target %q", id, label, target)
		}
	}
}

func TestFormRequiredMarkRendererAndInvalidPresentation(t *testing.T) {
	var called int
	markup := formHTML(t, form.New(form.Props[profile]{ID: "signup", RequiredMark: func(n templ.Component, required bool) templ.Component {
		called++
		if !required {
			t.Error("missing inferred required")
		}
		return templ.Join(n, templ.Raw("<strong>required</strong>"))
	}}, form.Item(form.ItemProps{Name: form.Path("name"), Label: "Full name", Tooltip: "Person name", Rules: []form.Rule{form.Required("required")}}, input.New(input.Props{}))))
	if called != 1 || !strings.Contains(markup, "<strong>required</strong>") || !strings.Contains(markup, "question-circle") {
		t.Fatal("custom mark or default tooltip missing")
	}
	for _, bad := range []form.Props[profile]{{LabelAlign: "center"}, {RequiredMark: "unknown"}, {Colon: option.Null[bool]()}, {Styles: semantic.Styles{"not-supported": {"color": "red"}}}} {
		if _, err := prepare(t, form.New(bad)); err == nil {
			t.Error("accepted invalid form presentation")
		}
	}
	for _, item := range []form.ItemProps{{HTMLFor: 23}, {LabelAlign: "center"}, {Label: "name", Tooltip: 23}, {Label: "name", LabelCol: &grid.ColProps{Span: true}}} {
		if _, err := prepare(t, form.New(form.Props[profile]{}, form.Item(item, templ.Raw("value")))); err == nil {
			t.Errorf("accepted invalid item: %+v", item)
		}
	}
}
