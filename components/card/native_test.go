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

func TestAllIndependentNativeInputsRender(t *testing.T) {
	raw, e := os.ReadFile("../../internal/docsite/demos/card-audit.json")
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
	if len(cases) != 142 {
		t.Fatal(len(cases))
	}
	for _, c := range cases {
		if c.ReferenceOnly != "" {
			continue
		}
		t.Run(c.ID, func(t *testing.T) {
			node, e := demos.CardAuditComponent(c.Input)
			if e != nil {
				t.Fatal(e)
			}
			registry, e := demos.SwitchSemanticRegistry()
			if e != nil {
				t.Fatal(e)
			}
			app, e := antgo.New(antgo.Options{Semantics: registry})
			if e != nil {
				t.Fatal(e)
			}
			page, e := app.Prepare(t.Context(), antgo.PageProps{}, node)
			if e != nil {
				t.Fatal(e)
			}
			var b bytes.Buffer
			e = page.Body().Render(t.Context(), &b)
			s := b.String()
			if e != nil {
				t.Fatal(e)
			}
			if !strings.Contains(s, `data-antgo-component="card"`) {
				t.Fatal("missing actual Card/Grid/Meta root")
			}
		})
	}
}
