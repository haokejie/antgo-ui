package modal

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"html"
	"io"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func renderModal(t *testing.T, c templ.Component) (string, map[string]any, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", nil, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, c)
	if err != nil {
		return "", nil, err
	}
	var b bytes.Buffer
	if err = page.Body().Render(t.Context(), &b); err != nil {
		return "", nil, err
	}
	m := regexp.MustCompile(`data-antgo-component="modal"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(b.String())
	if len(m) != 2 {
		t.Fatal("missing Modal source")
	}
	var wire map[string]any
	err = json.Unmarshal([]byte(html.UnescapeString(m[1])), &wire)
	return b.String(), wire, err
}
func TestGoOriginsAndFooterFactoriesRenderRealContentOnce(t *testing.T) {
	calls := map[string]int{}
	view := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls[name]++
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	props := Props{ID: "modal-once", Title: view("title"), Body: view("body"), OkText: view("ok"), CancelText: view("cancel"), FooterRender: func(info FooterRenderInfo) content.Node { calls["footer"]++; return info.Origin }, ModalRender: func(info RenderInfo) content.Node { calls["render"]++; return info.Origin }, Width: map[string]any{"xs": 320, "xxxl": "80vw"}, Height: 0}
	out, wire, err := renderModal(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"title", "body", "ok", "cancel", "footer", "render"} {
		if calls[name] != 1 {
			t.Fatalf("%s rendered %d times", name, calls[name])
		}
	}
	if wire["open"] != false || wire["width"].(map[string]any)["kind"] != "undefined" || wire["height"].(map[string]any)["number"] != "0" {
		t.Fatal(wire)
	}
	// The portal includes the development hash and provider scope before
	// the component variable class (Modal.tsx rootClassName).
	portal := regexp.MustCompile(`<div class="([^"]*)" data-antgo-modal-portal="modal-once"`).FindStringSubmatch(out)
	if len(portal) != 2 || !slices.Equal(strings.Fields(portal[1]), []string{
		"ant-modal-root", "css-dev-only-do-not-override-13xtzji", "css-var-root", "ant-modal-css-var",
	}) || !strings.Contains(out, `data-antgo-modal-action="ok"`) || !strings.Contains(out, `data-antgo-modal-action="cancel"`) {
		t.Fatalf("missing actual source nodes: portal=%q actions=%q", regexp.MustCompile(`<div class="[^"]*" data-antgo-modal-portal[^>]*>`).FindString(out), regexp.MustCompile(`data-antgo-modal-action[^>]*`).FindAllString(out, -1))
	}
}
func TestDiscardedModalOriginDoesNotExecuteBodyOrFooter(t *testing.T) {
	calls := 0
	business := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
	_, _, err := renderModal(t, New(Props{ID: "modal-discard", Body: business, Title: business, FooterRender: func(FooterRenderInfo) content.Node { calls++; return business }, ModalRender: func(RenderInfo) content.Node { return content.Text("replacement") }}))
	if err != nil || calls != 0 {
		t.Fatal(err, calls)
	}
}
func TestFooterPresenceAndConstructorWidthSnapshot(t *testing.T) {
	for _, footer := range []content.Node{content.Bool(false), content.Number(0), content.Null()} {
		out, _, err := renderModal(t, New(Props{ID: "modal-footer", Footer: footer}))
		if err != nil {
			t.Fatal(err)
		}
		present := strings.Contains(out, `data-antgo-semantic-part="footer"`)
		if present == (footer.Kind() == "null") {
			t.Fatal("native footer presence lost", footer.Kind())
		}
	}
	width := map[string]any{"xs": 0, "xxxl": "90vw"}
	component := New(Props{ID: "modal-width", Width: width, Open: option.Some(true), Footer: content.Null()})
	width["xs"] = 999
	_, wire, err := renderModal(t, component)
	if err != nil {
		t.Fatal(err)
	}
	if wire["responsiveWidth"].(map[string]any)["xs"].(map[string]any)["number"] != "0" {
		t.Fatal("mutable width source escaped snapshot")
	}
}
