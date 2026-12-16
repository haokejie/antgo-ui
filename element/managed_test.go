package element_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"strings"
	"testing"
)

func TestManagedNativeInputHasVoidMarkupAndOwnedStyle(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{}, element.New("div", element.Props{ID: "host"}, element.New("input", element.Props{ID: "raw-editor", Attrs: templ.Attributes{"value": "draft"}, Disabled: option.Some(true), Style: semantic.Style{"width": "36px"}})))
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	body := out.String()
	if !strings.Contains(body, `<input `) || strings.Contains(body, `</input>`) || !strings.HasSuffix(body, `</div>`) || !strings.Contains(body, `value="draft"`) || !strings.Contains(body, `data-antgo-component="element"`) || strings.Contains(body, `style=`) {
		t.Fatal(body)
	}
	if _, err = app.Prepare(context.Background(), antgo.PageProps{}, element.New("input", element.Props{}, antgo.Text("illegal child"))); err == nil {
		t.Fatal("input children accepted")
	}
	if _, err = app.Prepare(context.Background(), antgo.PageProps{}, element.HTML("input")(nil, antgo.Text(""))); err == nil {
		t.Fatal("legacy container renderer accepted void input")
	}
}
