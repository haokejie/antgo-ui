package button_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"strings"
	"testing"
)

func renderAppearance(t *testing.T, props button.Props, children ...templ.Component) (string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{Direction: config.RTL}}, button.New(props, children...))
	if err != nil {
		return "", err
	}
	var out bytes.Buffer
	err = page.Body().Render(context.Background(), &out)
	return out.String(), err
}
func TestButtonUsesHostDirectionAndLanguage(t *testing.T) {
	body, err := renderAppearance(t, button.Props{}, antgo.Text("Text"))
	if err != nil {
		t.Fatal(err)
	}
	root := body[:strings.Index(body, ">")+1]
	if strings.Contains(root, ` dir=`) || strings.Contains(root, ` lang=`) || !strings.Contains(root, `ant-btn-rtl`) {
		t.Fatal(root)
	}
	body, err = renderAppearance(t, button.Props{Attrs: templ.Attributes{"dir": "ltr", "lang": "de"}}, antgo.Text("Text"))
	if err != nil || !strings.Contains(body, `dir="ltr"`) || !strings.Contains(body, `lang="de"`) {
		t.Fatal(body, err)
	}
}
func TestButtonIconOnlyContentPresenceAndSingleConsumption(t *testing.T) {
	for _, tc := range []struct {
		name     string
		presence option.Value[bool]
		output   string
		wantOnly bool
		calls    int
	}{
		{"omitted empty", option.Value[bool]{}, "", true, 1},
		{"opaque fragment", option.Some(true), "", false, 1},
		{"hidden content", option.Some(false), "hidden", true, 0},
		{"zero", option.Value[bool]{}, "0", false, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
				calls++
				_, err := io.WriteString(w, tc.output)
				return err
			})
			body, err := renderAppearance(t, button.Props{HasContent: tc.presence, Icon: antgo.Text("★")}, child)
			if err != nil {
				t.Fatal(err)
			}
			only := strings.Contains(body, `data-antgo-btn-icon-only="true"`)
			if only != tc.wantOnly || calls != tc.calls {
				t.Fatalf("only=%v calls=%d body=%s", only, calls, body)
			}
		})
	}
	if _, err := renderAppearance(t, button.Props{HasContent: option.Null[bool]()}); err == nil {
		t.Fatal("accepted null content presence")
	}
}
func TestGhostAndDangerClassesUsePinnedDeclarationRules(t *testing.T) {
	for _, variant := range []button.Variant{button.TextVariant, button.LinkVariant} {
		body, err := renderAppearance(t, button.Props{Color: "primary", Variant: variant, Ghost: true}, antgo.Text("Text"))
		if err != nil || strings.Contains(body, "ant-btn-background-ghost") || !strings.Contains(body, `data-antgo-btn-ghost="false"`) {
			t.Fatal(body, err)
		}
	}
	body, err := renderAppearance(t, button.Props{Color: "danger", Variant: button.Filled}, antgo.Text("Text"))
	if err != nil || !strings.Contains(body, "ant-btn-color-dangerous") || strings.Contains(body, " ant-btn-dangerous ") {
		t.Fatal(body, err)
	}
	body, err = renderAppearance(t, button.Props{Color: "primary", Variant: button.Solid, Danger: true}, antgo.Text("Text"))
	if err != nil || !strings.Contains(body, "ant-btn-dangerous") || !strings.Contains(body, "ant-btn-color-primary") {
		t.Fatal(body, err)
	}
}
