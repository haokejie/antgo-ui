package config_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
)

func TestProviderTransparentSingleRenderAndScope(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	row := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		current, err := config.Current(ctx)
		if err != nil {
			return err
		}
		if current.Token["colorPrimary"] != "#7b2cbf" {
			t.Errorf("wrong local primary %v", current.Token["colorPrimary"])
		}
		current.Token["colorPrimary"] = "#bad"
		if _, err = io.WriteString(w, "<tr><td>"); err != nil {
			return err
		}
		if err = button.New(button.Props{ID: "in-table", Type: button.Primary}, antgo.Text("保存")).Render(ctx, w); err != nil {
			return err
		}
		_, err = io.WriteString(w, "</td></tr>")
		return err
	})
	body := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, err := io.WriteString(w, "<table><tbody>"); err != nil {
			return err
		}
		if err := config.Provider(config.Props{ID: "table-theme", Theme: &theme.Config{Token: theme.Token{"colorPrimary": "#7b2cbf"}}}, row).Render(ctx, w); err != nil {
			return err
		}
		_, err := io.WriteString(w, "</tbody></table>")
		return err
	})
	var html bytes.Buffer
	if err = app.Document(antgo.PageProps{Nonce: "test-nonce"}, body).Render(context.Background(), &html); err != nil {
		t.Fatal(err)
	}
	text := html.String()
	if calls != 1 || !strings.Contains(text, "<tbody><tr><td>") {
		t.Fatal("Provider wrapped or repeated children")
	}
	if !strings.Contains(text, `data-antgo-theme="table-theme"`) {
		t.Fatal("missing component scope")
	}
	if !strings.Contains(text, `data-antgo-theme-style="table-theme" nonce="test-nonce"`) {
		t.Fatal("missing nonce style")
	}
	if !strings.Contains(text, "--ant-color-primary:#7b2cbf;") {
		t.Fatal("Current mutated stored result")
	}
}

func TestFormMessagesMergeThroughScopesAndReturnIndependentSnapshots(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	local := config.ValidateMessages{"string": map[string]any{"max": "child max"}}
	check := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		messages := current.Form.ValidateMessages
		if messages["required"] != "root required" || messages["types"].(map[string]any)["email"] != "root email" || messages["string"].(map[string]any)["min"] != "parent min" || messages["string"].(map[string]any)["max"] != "child max" {
			t.Fatalf("message inheritance lost: %v", messages)
		}
		messages["string"].(map[string]any)["max"] = "mutated snapshot"
		next, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if next.Form.ValidateMessages["string"].(map[string]any)["max"] != "child max" {
			t.Fatal("CurrentConfig exposed mutable settings")
		}
		return nil
	})
	child := config.Provider(config.Props{Theme: &theme.Config{Inherit: option.Some(false)}, Form: &config.FormConfig{ValidateMessages: local}}, check)
	local["string"].(map[string]any)["max"] = "changed after construction"
	parent := config.Provider(config.Props{Form: &config.FormConfig{ValidateMessages: config.ValidateMessages{"string": map[string]any{"min": "parent min"}}}}, child)
	props := antgo.PageProps{Config: config.Props{Form: &config.FormConfig{ValidateMessages: config.ValidateMessages{"required": "root required", "types": map[string]any{"email": "root email"}}}}}
	if _, err = app.Prepare(context.Background(), props, parent); err != nil {
		t.Fatal(err)
	}
	props.Config.Form.ValidateMessages = config.ValidateMessages{"types": map[string]any{"bad": "invalid"}}
	if _, err = app.Prepare(context.Background(), props, nil); err == nil {
		t.Fatal("invalid root messages accepted")
	}
}
func TestInvalidThemeProducesNoPartialDocument(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for name, cfg := range map[string]theme.Config{"unknown": {Token: theme.Token{"wrong": 1}}, "inherit-null": {Inherit: option.Null[bool]()}, "invalid-css": {Token: theme.Token{"fontFamily": "x;}body{color:red}"}}, "invalid-color": {Token: theme.Token{"colorPrimary": "invalid"}}} {
		t.Run(name, func(t *testing.T) {
			var out bytes.Buffer
			err := app.Document(antgo.PageProps{}, config.Provider(config.Props{ID: "local", Theme: &cfg}, antgo.Text("content"))).Render(context.Background(), &out)
			if err == nil || out.Len() != 0 {
				t.Fatalf("partial document: %v %s", err, out.String())
			}
		})
	}
}
func TestCSSCannotTerminateSSRStyle(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	cfg := theme.Config{Token: theme.Token{"fontFamily": "'x</style><script>bad</script>'"}}
	var out bytes.Buffer
	if err = app.Document(antgo.PageProps{Config: config.Props{Theme: &cfg}}, button.New(button.Props{}, antgo.Text("safe"))).Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out.String(), "<script>bad") {
		t.Fatal("style breakout")
	}
	if !strings.Contains(out.String(), `\3c /style>`) {
		t.Fatal("CSS less-than not encoded")
	}
}
func TestConfigDecodeFailurePreservesReceiver(t *testing.T) {
	initial := theme.Config{Token: theme.Token{"colorPrimary": "#7b2cbf"}}
	for _, raw := range []string{`{"algorithm":[]}`, `{"inherit":null}`, `{"components":{"Other":{"token":{}}}}`, `{"components":{"Input":{"token":{"inputFontSize":"bad"}}}}`} {
		next := initial
		if err := json.Unmarshal([]byte(raw), &next); err == nil {
			t.Errorf("accepted %s", raw)
		}
		if next.Token["colorPrimary"] != "#7b2cbf" {
			t.Fatal("receiver modified")
		}
	}
}
