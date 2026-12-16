package form_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func TestListFieldsRendererOwnsRegionAndKeepsPersistentFieldsOutside(t *testing.T) {
	type values struct {
		Rows []string `json:"rows"`
		Note string   `json:"note,omitempty"`
	}
	ref := form.NewRef("partial-list", option.Some(values{Rows: []string{"A"}}))
	calls := 0
	body := func() templ.Component {
		calls++
		return form.List(form.ListProps{Name: form.Path("rows")}, func(fields []form.ListField, _ form.ListOperations) templ.Component {
			items := []templ.Component{}
			for _, field := range fields {
				items = append(items, form.Item(form.ItemProps{Name: field.Path()}, input.New(input.Props{})))
			}
			return antgo.Group(items...)
		})
	}
	renderer, err := form.NewListFieldsRenderer("/partial-list", "rows-region", form.Props[values]{Ref: ref, Size: "small"}, body)
	if err != nil {
		t.Fatal(err)
	}
	page, err := prepare(t, renderer.Form(form.Item(form.ItemProps{Name: form.Path("note"), InitialValue: option.Some[any]("initial")}, input.New(input.Props{ID: "persistent-note"}))))
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	html := out.String()
	if calls != 1 || strings.Count(html, "<form ") != 1 || strings.Index(html, `id="persistent-note"`) > strings.Index(html, `id="rows-region"`) {
		t.Fatal("repeated content or wrong ownership", calls)
	}
	for _, text := range []string{`data-antgo-region="rows-region"`, `fieldRegion`, `rows-region`, `partial-list-config`, `value="A"`} {
		if !strings.Contains(html, text) {
			t.Fatal("missing", text)
		}
	}
	if strings.Contains(html, `id="rows-region-form-sync"`) {
		t.Fatal("sync marker should be emitted only by a response")
	}
	for _, component := range []templ.Component{
		antgo.Region("rows-region", renderer.Form()),
		renderer.Form(form.List(form.ListProps{Name: form.Path("rows")}, func([]form.ListField, form.ListOperations) templ.Component { return antgo.Text("wrong boundary") })),
		renderer.Form(input.New(input.Props{ID: "rows-region-form-sync"})),
	} {
		if _, err = prepare(t, component); err == nil {
			t.Fatal("accepted duplicate or invalid renderer ownership")
		}
	}
	whole, err := form.NewListRenderer("/whole-list", "whole-region", form.Props[values]{Ref: ref}, body)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, whole.Form(input.New(input.Props{}))); err == nil {
		t.Fatal("accepted persistent content on whole renderer")
	}
}
