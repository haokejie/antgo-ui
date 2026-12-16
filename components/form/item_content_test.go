package form_test

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestItemContentReusesParentBindingAndFeedbackWithoutLayout(t *testing.T) {
	ref := form.NewRef("partial-context", option.Some(profile{Name: "初值"}))
	props := form.Props[profile]{Ref: ref}
	outer := form.ItemProps{ID: "outer", Label: "外部标签", HasFeedback: option.Some(true), FeedbackIcons: form.FeedbackIcons{form.StatusError: {Content: antgo.Text("custom icon")}}}
	field := form.ItemProps{ID: "named", Name: form.Path("name"), NoStyle: true, Rules: []form.Rule{form.Required("required")}}
	calls := 0
	content := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return input.New(input.Props{ID: "bound"}).Render(ctx, w)
	})
	page, err := prepare(t, antgo.Region("target", form.Items(props, form.ItemContent(outer, form.ItemContent(field, content)))))
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	html := out.String()
	for _, text := range []string{`data-antgo-item-content="outer"`, `data-antgo-item-content="named"`, `id="bound"`, `data-antgo-field-item="named"`, `outer-errors`, `aria-required="true"`, `custom icon`} {
		if !strings.Contains(html, text) {
			t.Fatal("missing context", text)
		}
	}
	if calls != 1 || strings.Contains(html, `<div id="outer"`) || strings.Contains(html, `<div id="named"`) || strings.Contains(html, "<form ") {
		t.Fatal("repeated body or duplicate layout", calls)
	}
}
func TestItemContentAllowsControlUnmountButRejectsAmbiguousOwnership(t *testing.T) {
	ref := form.NewRef("content", option.Some(profile{}))
	props := form.Props[profile]{Ref: ref}
	field := form.ItemProps{ID: "named", Name: form.Path("name")}
	if _, err := prepare(t, antgo.Region("target", form.Items(props, form.ItemContent(field, antgo.Text("unmounted"))))); err != nil {
		t.Fatal(err)
	}
	for _, body := range []templ.Component{
		form.New(props, form.ItemContent(field, input.New(input.Props{}))),
		antgo.Region("target", form.Items(props, form.ItemContent(form.ItemProps{}, antgo.Text("no stable parent")))),
		antgo.Region("target", form.Items(props, form.ItemContent(field, input.New(input.Props{}), input.New(input.Props{})))),
		antgo.Region("target", form.Items(props, form.ItemContent(field, form.Item(form.ItemProps{Name: form.Path("agree")}, checkbox.New(checkbox.Props{}))))),
	} {
		if _, err := prepare(t, body); err == nil {
			t.Fatal("accepted ambiguous parent/field context")
		}
	}
}
