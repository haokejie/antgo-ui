package avatar_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"os"
	"strings"
	"testing"
)

func TestAllIndependentNativeInputsRender(t *testing.T) {
	raw, e := os.ReadFile("../../internal/docsite/demos/avatar-audit.json")
	if e != nil {
		t.Fatal(e)
	}
	var f struct {
		Cases []struct {
			ID    string
			Input json.RawMessage
		}
	}
	if e = json.Unmarshal(raw, &f); e != nil {
		t.Fatal(e)
	}
	if len(f.Cases) != 177 {
		t.Fatal(len(f.Cases))
	}
	for _, c := range f.Cases {
		t.Run(c.ID, func(t *testing.T) {
			node, e := demos.AvatarAuditComponent(c.Input)
			if e != nil {
				t.Fatal(e)
			}
			s, e := prepare(t, node)
			if e != nil {
				t.Fatal(e)
			}
			if !strings.Contains(s, `data-antgo-component="avatar"`) {
				t.Fatal("missing actual Avatar/Group root")
			}
		})
	}
}
