package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func TestResetFieldsNilEmptyPathsAndSnapshots(t *testing.T) {
	ref := form.NewRef[profile]("scoped", option.Value[profile]{})
	names := []form.NamePath{form.Path("name")}
	frozen := ref.ResetFields(names)
	names[0] = form.Path("agree")
	for _, tc := range []struct {
		action event.Command
		want   string
	}{{ref.ResetFields(nil), `null`}, {ref.ResetFields([]form.NamePath{}), `{"paths":[]}`}, {frozen, `{"paths":[["name"]]}`}} {
		raw, err := tc.action.JSON(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		var command struct {
			Data json.RawMessage `json:"data"`
		}
		if err = json.Unmarshal(raw, &command); err != nil {
			t.Fatal(err)
		}
		if string(command.Data) != tc.want {
			t.Fatalf("got %s want %s", command.Data, tc.want)
		}
	}
	page, err := prepare(t, button.New(button.Props{OnClick: event.Do[button.Click](frozen)}))
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err = page.Body().Render(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(b.String(), "form.reset") {
		t.Fatal(b.String())
	}
	for _, paths := range [][]form.NamePath{{{}}, {form.Path(true)}, {form.Path("missing")}, {form.Path("name", 0)}} {
		if _, err = ref.ResetFields(paths).JSON(context.Background()); err == nil {
			t.Fatalf("accepted %v", paths)
		}
	}
	var zero form.Ref[profile]
	if _, err = zero.ResetFields(nil).JSON(context.Background()); err == nil {
		t.Fatal("accepted zero Ref")
	}
}
