package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"strings"
	"testing"
)

type initialProfile struct {
	Name     string  `json:"name,omitempty"`
	Flag     bool    `json:"flag,omitempty"`
	Nullable *string `json:"nullable,omitempty"`
}

func TestFieldDefaultsRespectFormValuesAndKeepReusableRefImmutable(t *testing.T) {
	ref := form.NewRef("initial-contract", option.Some(initialProfile{Name: "Form 优先"}))
	component := form.New(form.Props[initialProfile]{Ref: ref},
		form.Item(form.ItemProps{Name: form.Path("name"), InitialValue: option.Some[any]("不能覆盖")}, input.New(input.Props{ID: "initial-contract-name"})),
		form.Item(form.ItemProps{Name: form.Path("flag"), InitialValue: option.Some[any](false)}, checkbox.New(checkbox.Props{})),
		form.Item(form.ItemProps{Name: form.Path("nullable"), InitialValue: option.Null[any]()}, input.New(input.Props{})),
	)
	for i := range 8 {
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			t.Parallel()
			page, err := prepare(t, antgo.Group(component, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
				_, value, err := state.Field[string](ref.Values(), form.Path("name")).Source(ctx)
				if err != nil {
					return err
				}
				if value != "Form 优先" {
					return fmt.Errorf("wrong scoped value %q", value)
				}
				scope, err := render.FromContext(ctx)
				if err != nil {
					return err
				}
				model, err := scope.Model("form-initial-contract")
				if err != nil {
					return err
				}
				var values map[string]json.RawMessage
				if err = json.Unmarshal(model.Initial, &values); err != nil {
					return err
				}
				if string(values["flag"]) != "false" || string(values["nullable"]) != "null" {
					return fmt.Errorf("scoped defaults missing: %s", model.Initial)
				}
				return nil
			})))
			if err != nil {
				t.Fatal(err)
			}
			var body bytes.Buffer
			if err = page.Body().Render(context.Background(), &body); err != nil {
				t.Fatal(err)
			}
			if !strings.Contains(body.String(), `value="Form 优先"`) {
				t.Fatal(body.String())
			}
			_, err = prepare(t, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
				if _, _, err := state.Bind(ref.Values()).Resolve(ctx); err != nil {
					return err
				}
				scope, err := render.FromContext(ctx)
				if err != nil {
					return err
				}
				model, err := scope.Model("form-initial-contract")
				if err != nil {
					return err
				}
				var values map[string]json.RawMessage
				if err = json.Unmarshal(model.Initial, &values); err != nil {
					return err
				}
				if _, exists := values["flag"]; exists {
					return fmt.Errorf("default leaked to Ref: %s", model.Initial)
				}
				if _, exists := values["nullable"]; exists {
					return fmt.Errorf("null leaked to Ref: %s", model.Initial)
				}
				return nil
			}))
			if err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestInvalidFieldInitialValuesFailBeforeSuccessfulRender(t *testing.T) {
	for name, initial := range map[string]option.Value[any]{"wrong type": option.Some[any](false), "nonnullable null": option.Null[any](), "Some null": option.Some[any]((*string)(nil))} {
		t.Run(name, func(t *testing.T) {
			ref := form.NewRef("bad-initial", option.Some(initialProfile{Name: "existing"}))
			if _, err := prepare(t, form.New(form.Props[initialProfile]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("name"), InitialValue: initial}, input.New(input.Props{})))); err == nil {
				t.Fatal("invalid default hidden by existing Form value")
			}
		})
	}
	if _, err := prepare(t, form.New(form.Props[initialProfile]{}, form.Item(form.ItemProps{InitialValue: option.Some[any]("x")}, antgo.Text("layout")))); err == nil {
		t.Fatal("layout default accepted")
	}
}
