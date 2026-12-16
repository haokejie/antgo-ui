package form_test

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestItemsRendersOnlyCompleteFieldsWithExplicitRefAndRegion(t *testing.T) {
	ref := form.NewRef("partial-form", option.Some(profile{Name: "初值"}))
	props := form.Props[profile]{Ref: ref, Size: "small", FeedbackIcons: form.FeedbackIcons{form.StatusError: {Content: antgo.Text("custom")}}}
	calls := 0
	body := form.Item(form.ItemProps{Name: form.Path("name"), HasFeedback: option.Some(true)}, input.New(input.Props{ID: "partial-name"}))
	page, err := prepare(t, antgo.Region("partial-region", form.Items(props, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { calls++; return body.Render(ctx, w) }))))
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	html := out.String()
	for _, text := range []string{`data-antgo-form-items="partial-form"`, `id="partial-name"`, `value="初值"`, `custom`, `data-antgo-form-item=`} {
		if !strings.Contains(html, text) {
			t.Fatalf("missing %s", text)
		}
	}
	if strings.Contains(html, "<form ") || calls != 1 {
		t.Fatalf("unexpected form or repeated content: calls=%d", calls)
	}
	for _, component := range []templ.Component{
		form.Items(props, body),
		antgo.Region("r", form.Items(form.Props[profile]{ID: "partial-form"}, body)),
		antgo.Region("r", form.Items(props, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{}), input.New(input.Props{})))),
		antgo.Region("r", form.Items(props, body, body)),
	} {
		if _, err = prepare(t, component); err == nil {
			t.Fatal("accepted missing context or duplicate ownership")
		}
	}
}
