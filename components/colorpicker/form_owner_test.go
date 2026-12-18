package colorpicker

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func TestColorFormMetadataUsesTheInternalTriggerRenderer(t *testing.T) {
	type values struct {
		Accent Color `json:"accent"`
	}
	for _, custom := range []bool{false, true} {
		name := "default"
		if custom {
			name = "custom"
		}
		t.Run(name, func(t *testing.T) {
			color, err := Parse("#1677ff")
			if err != nil {
				t.Fatal(err)
			}
			props := Props{ID: "form-color"}
			if custom {
				props.RenderTrigger = func(attrs templ.Attributes, _ templ.Component) templ.Component {
					return element.HTML("button")(attrs, antgo.Text("Choose color"))
				}
			}
			app, err := antgo.New(antgo.Options{})
			if err != nil {
				t.Fatal(err)
			}
			item := form.Item(form.ItemProps{
				Name: form.Path("accent"), ValidateStatus: option.Some(form.StatusError),
			}, New(props))
			page, err := app.Prepare(context.Background(), antgo.PageProps{}, form.New(form.Props[values]{
				ID: "color-form", InitialValues: option.Some(values{Accent: color}),
			}, item))
			if err != nil {
				t.Fatal(err)
			}
			var body bytes.Buffer
			if err = page.Body().Render(t.Context(), &body); err != nil {
				t.Fatal(err)
			}
			trigger := regexp.MustCompile(`<(?:div|button)\b[^>]*\bid="form-color"[^>]*>`).FindString(body.String())
			if trigger == "" {
				t.Fatal("missing physical public trigger ID")
			}
			if !custom {
				class := regexp.MustCompile(` class="([^"]*)"`).FindStringSubmatch(trigger)
				if len(class) != 2 {
					t.Fatal("missing ColorPicker trigger class")
				}
				classes := strings.Fields(class[1])
				for _, want := range []string{"ant-color-picker-trigger", "ant-color-picker-status-error"} {
					if !slices.Contains(classes, want) {
						t.Errorf("SSR trigger missing %q in %q", want, class[1])
					}
				}
			}
			for _, attribute := range []string{`data-antgo-field-control="form-color"`, `data-antgo-form="color-form"`, `data-antgo-field-item=`} {
				if !strings.Contains(trigger, attribute) {
					t.Fatalf("missing Form declaration on the real trigger: %s", trigger)
				}
			}
		})
	}
}
