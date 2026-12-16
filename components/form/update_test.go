package form_test

import (
	"strings"
	"testing"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/option"
)

func TestUpdateRendererUsesOwningFormStore(t *testing.T) {
	ref := form.NewRef("update-owner", option.Some(profile{Name: "Ada"}))
	p := form.Props[profile]{Ref: ref}
	calls := 0
	props := form.UpdateProps[profile]{ItemProps: form.ItemProps{NoStyle: true, Dependencies: []form.NamePath{form.Path("name")}}, Render: func(info form.UpdateInfo[profile]) templ.Component {
		calls++
		raw, present, err := info.Field(form.Path("agree"))
		if err != nil || !present || string(raw) != "false" || !info.Initial || info.Current.Name != "Ada" || info.Previous != info.Current {
			t.Error("unexpected snapshot", info, err)
		}
		return form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{}))
	}}
	r, err := form.NewUpdateRenderer("/queries/details", "details", p, props)
	if err != nil {
		t.Fatal(err)
	}
	html := formHTML(t, form.New(p, r.Item()))
	if calls != 1 || strings.Count(html, "<form ") != 1 || !strings.Contains(html, `data-antgo-region="details"`) || !strings.Contains(html, `value="Ada"`) || !strings.Contains(html, "data-antgo-form-update") || !strings.Contains(html, r.Path()) {
		t.Fatal("missing initial rendered update item")
	}
	if _, err := prepare(t, r.Item()); err == nil {
		t.Error("missing parent accepted")
	}
	if _, err := prepare(t, form.New(form.Props[profile]{ID: "wrong"}, r.Item())); err == nil {
		t.Error("wrong form accepted")
	}
	for _, invalid := range []form.UpdateProps[profile]{
		{}, {ItemProps: form.ItemProps{Name: form.Path("agree")}, Render: props.Render},
		{ItemProps: form.ItemProps{Dependencies: []form.NamePath{form.Path("missing")}}, Render: props.Render},
		{ItemProps: props.ItemProps, ShouldUpdate: func(_, _ profile) bool { return false }, Render: props.Render},
	} {
		if _, err := form.NewUpdateRenderer("/queries/details", "details", p, invalid); err == nil {
			t.Error("accepted invalid update props")
		}
	}
}
