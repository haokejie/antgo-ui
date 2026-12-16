package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"
)

func TestSetFieldsPresenceSnapshotAndCodec(t *testing.T) {
	type values struct {
		Name     string   `json:"name"`
		Nullable *string  `json:"nullable"`
		Rows     []string `json:"rows"`
	}
	ref := form.NewRef[values]("fields", option.Value[values]{})
	errors := []string{"original"}
	command := ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: errors, Warnings: []string{}, Touched: option.Some(false)}, form.FieldData{Name: form.Path("nullable"), Value: option.Null[any]()})
	errors[0] = "changed"
	raw, err := command.JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	var decoded struct {
		Data struct {
			Fields []map[string]json.RawMessage `json:"fields"`
		} `json:"data"`
	}
	if err = json.Unmarshal(raw, &decoded); err != nil {
		t.Fatal(err)
	}
	first, second := decoded.Data.Fields[0], decoded.Data.Fields[1]
	for key, want := range map[string]string{"errors": `{"messages":["original"]}`, "warnings": `{"messages":[]}`, "touched": "false"} {
		if string(first[key]) != want {
			t.Fatalf("%s=%s want %s", key, first[key], want)
		}
	}
	if _, present := first["value"]; present {
		t.Fatal("omitted value became specified")
	}
	if string(second["value"]) != "null" {
		t.Fatalf("nullable: %s", second["value"])
	}
	for _, field := range []form.FieldData{
		{Name: form.Path("name"), Value: option.Some[any](false)},
		{Name: form.Path("name"), Value: option.Null[any]()},
		{Name: form.Path("name"), Value: option.Some[any](nil)},
		{Name: form.Path("missing")}, {Name: form.Path("rows", "bad")},
		{Name: form.Path("name"), Validating: option.Null[bool]()}, {},
	} {
		if _, err = ref.SetFields(field).JSON(context.Background()); err == nil {
			t.Fatalf("accepted invalid field: %+v", field)
		}
	}
	if _, err = ref.SetFields().JSON(context.Background()); err != nil {
		t.Fatal(err)
	}
}

func TestScrollActionsAndInvalidConfiguration(t *testing.T) {
	ref := form.NewRef[profile]("scroll", option.Value[profile]{})
	for _, action := range []event.Command{ref.ScrollToField(form.Path("name"), form.ScrollOptions{Focus: true}), ref.FocusField(form.Path("name"))} {
		raw, err := action.JSON(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(string(raw), `"name"`) {
			t.Fatal(string(raw))
		}
	}
	for _, action := range []event.Command{ref.ScrollToField(form.Path("name"), form.ScrollOptions{Block: "invalid"}), ref.FocusField(form.NamePath{})} {
		if _, err := action.JSON(context.Background()); err == nil {
			t.Fatal("accepted invalid scroll action")
		}
	}
	for _, props := range []form.Props[profile]{
		{ScrollToFirstError: option.Null[bool]()},
		{ScrollOptions: form.ScrollOptions{Focus: true}},
		{ScrollToFirstError: option.Some(true), ScrollOptions: form.ScrollOptions{Behavior: "invalid"}},
	} {
		if _, err := prepare(t, form.New(props)); err == nil {
			t.Fatal("accepted invalid scroll config")
		}
	}
}

func TestScrollProviderInheritanceAndFormOverride(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	check := config.Provider(config.Props{Theme: &theme.Config{Inherit: option.Some(false)}}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if !current.Form.ScrollToFirstError.Or(false) || !current.Form.ScrollOptions.Focus || current.Form.ScrollOptions.Block != "center" {
			t.Fatal("scroll preferences did not inherit")
		}
		return nil
	}), form.New(form.Props[profile]{ID: "inherit"}), form.New(form.Props[profile]{ID: "disabled", ScrollToFirstError: option.Some(false)}))
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{Form: &config.FormConfig{ScrollToFirstError: option.Some(true), ScrollOptions: config.ScrollOptions{Focus: true, Block: "center"}}}}, check)
	if err != nil {
		t.Fatal(err)
	}
	var body, scripts bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	if err = page.Scripts().Render(context.Background(), &scripts); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body.String(), `&#34;enabled&#34;:false`) {
		t.Fatal(body.String())
	}
	if !strings.Contains(scripts.String(), `"formScroll":{"enabled":true`) {
		t.Fatal("missing inherited scroll config")
	}
}
