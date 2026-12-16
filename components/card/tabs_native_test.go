package card_test

import (
	"bytes"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"os"
	"strings"
	"testing"
)

func TestCardTabsAllIndependentNativeInputsRender(t *testing.T) {
	raw, err := os.ReadFile("../../internal/docsite/demos/card-tabs-audit.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		ID            string
		Input         json.RawMessage
		ReferenceOnly string
	}
	if err = json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) != 50 {
		t.Fatal(len(cases))
	}
	registry, err := demos.SwitchSemanticRegistry()
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Semantics: registry})
	if err != nil {
		t.Fatal(err)
	}
	mapped := 0
	for _, c := range cases {
		t.Run(c.ID, func(t *testing.T) {
			node, err := demos.CardTabsAuditComponent(c.Input)
			if err != nil {
				t.Fatal(err)
			}
			page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
			if c.ReferenceOnly != "" {
				if c.ID != "null-card-active" || err == nil {
					t.Fatal("reference must remain an explicit null-key rejection", err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			mapped++
			var body bytes.Buffer
			if err = page.Body().Render(t.Context(), &body); err != nil {
				t.Fatal(err)
			}
			if !strings.Contains(body.String(), `id="native-card-root"`) {
				t.Fatal("actual Card missing")
			}
		})
	}
	if mapped != 49 {
		t.Fatal(mapped)
	}
}
