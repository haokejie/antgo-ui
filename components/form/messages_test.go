package form_test

import (
	"bytes"
	"context"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"strings"
	"testing"
)

func TestValidateMessagesRejectUnknownKeysAndInvalidShape(t *testing.T) {
	for _, values := range []config.ValidateMessages{
		{"unknown": "bad"}, {"required": nil}, {"types": "bad"}, {"string": map[string]any{"min": 3}}, {"types": map[string]any{"__proto__": "bad"}},
	} {
		if _, err := prepare(t, form.New(form.Props[profile]{ValidateMessages: values})); err == nil {
			t.Fatalf("invalid Form templates accepted: %v", values)
		}
		if _, err := prepare(t, config.Provider(config.Props{Form: &config.FormConfig{ValidateMessages: values}})); err == nil {
			t.Fatalf("invalid provider templates accepted: %v", values)
		}
	}
}

func TestValidateMessagesAndVariablesAreImmutableSnapshots(t *testing.T) {
	values := config.ValidateMessages{"types": map[string]any{"email": "original ${label}"}}
	variables := map[string]string{"label": "original"}
	component := form.New(form.Props[profile]{ValidateMessages: values}, form.Item(form.ItemProps{Name: form.Path("name"), MessageVariables: variables}, input.New(input.Props{})))
	values["types"].(map[string]any)["email"] = "changed"
	variables["label"] = "changed"
	page, err := prepare(t, component)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	html := body.String()
	if !strings.Contains(html, "original") || strings.Contains(html, "changed") {
		t.Fatal("templates or variables were not captured")
	}
}
