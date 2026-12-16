package checkbox_test

import (
	"context"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/option"
)

func TestStandaloneCheckboxOmitsAbsentLabelAndNativeAttributes(t *testing.T) {
	body, err := renderGroup(t, checkbox.New(checkbox.Props{ID: "standalone"}))
	if err != nil {
		t.Fatal(err)
	}
	for _, absent := range []string{`data-antgo-part="checkbox-label"`, `name=""`, `value="on"`} {
		if strings.Contains(body, absent) {
			t.Fatal("absent native declaration was rendered", absent)
		}
	}
	body, err = renderGroup(t, checkbox.New(checkbox.Props{Value: option.Some(""), Name: "choice"}, antgo.Text("Label")))
	if err != nil {
		t.Fatal(err)
	}
	for _, present := range []string{`data-antgo-part="checkbox-label"`, `name="choice"`, `value=""`, `Label`} {
		if !strings.Contains(body, present) {
			t.Fatal("explicit declaration was lost", present)
		}
	}
}
func TestStandaloneCheckboxPreparesOpaqueLabelOnce(t *testing.T) {
	calls := 0
	body, err := renderGroup(t, checkbox.New(checkbox.Props{}, templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || !strings.Contains(body, `data-antgo-part="checkbox-label"`) {
		t.Fatal("opaque label was repeated or dropped", calls)
	}
}
