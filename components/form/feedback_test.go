package form_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/option"
	htmlnode "golang.org/x/net/html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func feedbackHTML(t *testing.T, content templ.Component) string {
	t.Helper()
	page, err := prepare(t, content)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	return out.String()
}
func feedbackHasText(t *testing.T, markup, text string) bool {
	t.Helper()
	doc, err := htmlnode.Parse(strings.NewReader(markup))
	if err != nil {
		t.Fatal(err)
	}
	var visit func(*htmlnode.Node) bool
	visit = func(node *htmlnode.Node) bool {
		if node.Type == htmlnode.TextNode && strings.Contains(node.Data, text) {
			return true
		}
		for child := node.FirstChild; child != nil; child = child.NextSibling {
			if visit(child) {
				return true
			}
		}
		return false
	}
	return visit(doc)
}

func TestFeedbackSSRIconsAndSingleRenderSnapshots(t *testing.T) {
	calls := 0
	custom := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return antgo.Group(antgo.Text("custom-error"), form.FeedbackText(form.FeedbackTextProps{Source: form.FeedbackErrorCount})).Render(ctx, w)
	})
	icons := form.FeedbackIcons{form.StatusError: {Content: custom}}
	body := form.New(form.Props[profile]{FeedbackIcons: icons}, form.Item(form.ItemProps{Name: form.Path("name"), HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusError)}, input.New(input.Props{ID: "feedback-input", AllowClear: true, Suffix: antgo.Text("suffix")})))
	icons[form.StatusError] = form.FeedbackIcon{Hidden: true}
	html := feedbackHTML(t, body)
	if calls != 1 || strings.Count(html, "custom-error") != 1 || !strings.Contains(html, `data-antgo-field-status="error"`) || !strings.Contains(html, `data-antgo-feedback-text="error-count"`) {
		t.Fatal(calls, html)
	}
	if strings.Contains(html, `data-antgo-feedback-glyph="error"`) {
		t.Fatal("Form default ignored")
	}
	if !regexp.MustCompile(`data-antgo-feedback-slot="error"[^>]*>custom-error`).MatchString(html) {
		t.Fatal("initial error icon hidden", html)
	}
	if strings.Count(html, `data-antgo-feedback-slot=`) != 4 {
		t.Fatal("missing fallback glyphs")
	}
	if !strings.Contains(html, `aria-hidden="true" inert`) {
		t.Fatal("feedback is not decorative")
	}
}
func TestFeedbackNoStyleInheritsParentIconAndExplicitFalseStopsIt(t *testing.T) {
	html := feedbackHTML(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusWarning)},
		form.Item(form.ItemProps{Name: form.Path("name"), NoStyle: true, ValidateStatus: option.Some(form.StatusError)}, input.New(input.Props{ID: "inherit-input"})),
		form.Item(form.ItemProps{NoStyle: true, HasFeedback: option.Some(false)}, input.New(input.Props{ID: "off-input"})),
	)))
	if !strings.Contains(html, `data-antgo-field-status="error"`) || !regexp.MustCompile(`data-antgo-feedback-slot="warning"><span[^>]*data-antgo-icon="exclamation-circle"[^>]*><svg[^>]*data-antgo-feedback-glyph="warning"`).MatchString(html) {
		t.Fatal(html)
	}
	if strings.Count(html, `data-antgo-part="form-feedback"`) != 1 {
		t.Fatal("explicit false inherited icon", html)
	}
}
func TestItemFeedbackOverridesWholeFormSetAndSuffixKeepsStatus(t *testing.T) {
	html := feedbackHTML(t, form.New(form.Props[profile]{FeedbackIcons: form.FeedbackIcons{form.StatusSuccess: {Content: antgo.Text("form-icon")}}}, form.Item(form.ItemProps{Name: form.Path("name"), FeedbackIcons: form.FeedbackIcons{}, ValidateStatus: option.Some(form.StatusSuccess)}, input.New(input.Props{ID: "outer-input", Suffix: input.New(input.Props{ID: "suffix-input"})}))))
	if feedbackHasText(t, html, "form-icon") || strings.Count(html, `data-antgo-status-owner=`) != 2 || !strings.Contains(html, `data-antgo-feedback-glyph="success"`) {
		t.Fatal(html)
	}
}

func TestCustomFeedbackContentClearsFieldAndStatusContext(t *testing.T) {
	html := feedbackHTML(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name"), HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusError), FeedbackIcons: form.FeedbackIcons{form.StatusError: {Content: input.New(input.Props{ID: "decorative-input"})}}}, input.New(input.Props{ID: "owned-input"}))))
	if strings.Count(html, `data-antgo-status-owner=`) != 1 || strings.Count(html, `data-antgo-field-control=`) != 1 || strings.Count(html, `data-antgo-part="form-feedback"`) != 1 {
		t.Fatal(html)
	}
}
func TestFeedbackRejectsInvalidConfiguration(t *testing.T) {
	for _, props := range []form.ItemProps{
		{HasFeedback: option.Null[bool]()}, {ValidateStatus: option.Null[form.ValidateStatus]()}, {ValidateStatus: option.Some(form.ValidateStatus("unknown"))},
		{FeedbackIcons: form.FeedbackIcons{form.ValidateStatus("bad"): {}}},
		{HasFeedback: option.Some(false), FeedbackIcons: form.FeedbackIcons{}},
		{FeedbackIcons: form.FeedbackIcons{form.StatusError: {Hidden: true, Content: antgo.Text("bad")}}},
	} {
		if _, err := prepare(t, form.New(form.Props[profile]{}, form.Item(props, input.New(input.Props{})))); err == nil {
			t.Fatalf("invalid feedback accepted %+v", props)
		}
	}
	if _, err := prepare(t, form.New(form.Props[profile]{FeedbackIcons: form.FeedbackIcons{form.ValidateStatus("bad"): {}}})); err == nil {
		t.Fatal("invalid Form icons accepted")
	}
	if _, err := prepare(t, form.New(form.Props[profile]{}, form.FeedbackText(form.FeedbackTextProps{Source: form.FeedbackErrors}))); err == nil {
		t.Fatal("unowned feedback text accepted")
	}
}

func TestExplicitEmptyControlStatusKeepsFeedback(t *testing.T) {
	markup := feedbackHTML(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{
		Name: form.Path("name"), HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusError),
	}, input.New(input.Props{ID: "no-status", HasStatus: true}))))
	for _, attr := range []string{`data-antgo-field-status=""`, `data-antgo-status-explicit="true"`, `data-antgo-has-feedback="true"`, `data-antgo-feedback-slot="error"`} {
		if !strings.Contains(markup, attr) {
			t.Fatalf("missing %s", attr)
		}
	}
	if strings.Contains(markup, "ant-input-status-error") {
		t.Fatal("empty status must override the inherited validation class")
	}
}
