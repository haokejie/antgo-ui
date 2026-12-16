package tabs_test

import (
	"bytes"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"os"
	"strings"
	"testing"
)

func TestIndependentNativeInputsRender(t *testing.T) {
	raw, e := os.ReadFile("../../internal/docsite/demos/tabs-audit.json")
	if e != nil {
		t.Fatal(e)
	}
	var cases []struct {
		ID            string
		Input         json.RawMessage
		ReferenceOnly string
	}
	if e = json.Unmarshal(raw, &cases); e != nil {
		t.Fatal(e)
	}
	if len(cases) != 165 {
		t.Fatal(len(cases))
	}
	r, e := demos.SwitchSemanticRegistry()
	if e != nil {
		t.Fatal(e)
	}
	c, e := demos.DocContentRegistry()
	if e != nil {
		t.Fatal(e)
	}
	app, e := antgo.New(antgo.Options{Semantics: r, Contents: c})
	if e != nil {
		t.Fatal(e)
	}
	for _, c := range cases {
		if c.ReferenceOnly != "" {
			continue
		}
		t.Run(c.ID, func(t *testing.T) {
			node, e := demos.TabsAuditComponent(c.Input)
			if e != nil {
				t.Fatal(e)
			}
			page, e := app.Prepare(t.Context(), antgo.PageProps{}, node)
			if e != nil {
				t.Fatal(e)
			}
			var b bytes.Buffer
			if e = page.Body().Render(t.Context(), &b); e != nil {
				t.Fatal(e)
			}
			if !strings.Contains(b.String(), `data-antgo-component="tabs"`) {
				t.Fatal("missing real Tabs root")
			}
		})
	}
}
