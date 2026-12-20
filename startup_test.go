package antgo_test

import (
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
)

func TestStaticLayoutKeepsStylesAndSkipsOnlyUnusedRuntime(t *testing.T) {
	page := newApp(t)
	props := antgo.PageProps{Nonce: "page-nonce"}
	layout := flex.New(flex.Props{}, divider.New(divider.Props{}))
	static := html(t, page.Document(props, layout))
	for _, s := range []string{"rel=\"stylesheet\"", "data-antgo-theme-style", "nonce=\"page-nonce\"", "ant-divider", "ant-flex"} {
		if !strings.Contains(static, s) {
			t.Fatalf("static page lost %q", s)
		}
	}
	if strings.Contains(static, "antgo-config") || strings.Contains(static, "modulepreload") {
		t.Fatal("static layout loaded runtime")
	}
	for name, body := range map[string]templ.Component{"mixed": antgo.Group(layout, button.New(button.Props{}, antgo.Text("save"))), "focus": flex.New(flex.Props{AutoFocus: true}), "region": antgo.Region("live", layout)} {
		pageHTML := html(t, page.Document(props, body))
		if !strings.Contains(pageHTML, "antgo-config") || !strings.Contains(pageHTML, "modulepreload") {
			t.Errorf("%s lost runtime", name)
		}
	}
	parts, err := page.Prepare(t.Context(), props, layout)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(html(t, parts.Scripts()), "antgo-config") {
		t.Fatal("Prepare must support dynamic mounting")
	}
}
