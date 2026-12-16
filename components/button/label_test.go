package button_test

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/element"
	"strings"
	"testing"
)

func TestButtonDeclaredContent(t *testing.T) {
	for _, child := range []templ.Component{
		element.HTML("em")(templ.Attributes{"title": "custom"}, antgo.Text("保存")),
		element.New("em", element.Props{Class: "caller"}, antgo.Text("保存")),
	} {
		html, err := renderAppearance(t, button.Props{ID: "submit", ClassNames: button.Semantic{Content: "label"}}, child)
		if err != nil {
			t.Fatal(err)
		}
		start := strings.Index(html, "<em")
		if start < 0 || strings.Contains(html, "--templ-css-class-unknown-type") || strings.Contains(html[:start], `data-antgo-part="button-content"`) {
			t.Fatal("unexpected content wrapper", html)
		}
		if !strings.Contains(html[start:], `data-antgo-button-part-owner="submit"`) || !strings.Contains(html[start:], "label") || !strings.Contains(html[start:], ">保 存</em>") {
			t.Fatal("missing label semantics", html[start:])
		}
	}
	for _, text := range []string{"龦好", "𠮷好", "㐀好"} {
		html, err := renderAppearance(t, button.Props{}, antgo.Text(text))
		if err != nil || !strings.Contains(html, ">"+text+"</span>") {
			t.Fatal(text, err, html)
		}
	}
}
