package config_test

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

type variantValues struct {
	Value string `json:"value"`
}

func variantBody(t *testing.T, root config.Props, body templ.Component) (string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", err
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: root}, body)
	if err != nil {
		return "", err
	}
	var out bytes.Buffer
	err = page.Body().Render(context.Background(), &out)
	return out.String(), err
}

func variantPair(cardProps card.Props, inputProps input.Props) templ.Component {
	cardProps.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		p := info.Props.(card.Props)
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "observed-" + string(p.Variant)}}
	}
	return antgo.Group(card.New(cardProps), input.New(inputProps))
}

func TestGlobalComponentAndFormVariantPrecedenceInPublicComponents(t *testing.T) {
	for _, tc := range []struct {
		name                string
		root                config.Props
		formVariant         config.Variant
		inForm              bool
		card                card.Props
		input               input.Props
		wantCard, wantInput string
	}{
		{name: "global-filled", root: config.Props{Variant: config.Filled}, wantCard: "filled", wantInput: "filled"},
		{name: "component", root: config.Props{Variant: config.Filled, Card: &config.CardConfig{Variant: "borderless"}, Input: &config.InputConfig{Variant: config.Underlined}}, wantCard: "borderless", wantInput: "underlined"},
		{name: "form-before-component", root: config.Props{Variant: config.Borderless, Card: &config.CardConfig{Variant: "outlined"}, Input: &config.InputConfig{Variant: config.Underlined}}, inForm: true, formVariant: config.Filled, wantCard: "filled", wantInput: "filled"},
		{name: "form-undefined", root: config.Props{Variant: config.Underlined}, inForm: true, wantCard: "underlined", wantInput: "underlined"},
		{name: "legacy-false", root: config.Props{Variant: config.Underlined}, inForm: true, formVariant: config.Filled, card: card.Props{Bordered: option.Some(false)}, input: input.Props{Bordered: option.Some(false)}, wantCard: "borderless", wantInput: "borderless"},
		{name: "legacy-true", root: config.Props{Variant: config.Underlined}, inForm: true, formVariant: config.Filled, card: card.Props{Bordered: option.Some(true)}, input: input.Props{Bordered: option.Some(true)}, wantCard: "filled", wantInput: "filled"},
		{name: "explicit-before-legacy", root: config.Props{Variant: config.Filled}, inForm: true, formVariant: config.Underlined, card: card.Props{Variant: card.Outlined, Bordered: option.Some(false)}, input: input.Props{Variant: config.Outlined, Bordered: option.Some(false)}, wantCard: "outlined", wantInput: "outlined"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body := variantPair(tc.card, tc.input)
			if tc.inForm {
				body = form.New(form.Props[variantValues]{ID: "variant-form", Variant: tc.formVariant}, body)
			}
			html, err := variantBody(t, tc.root, body)
			if err != nil {
				t.Fatal(err)
			}
			for _, want := range []string{"observed-" + tc.wantCard, `data-antgo-input-variant="` + tc.wantInput + `"`} {
				if !strings.Contains(html, want) {
					t.Fatalf("missing %s in %s", want, html)
				}
			}
			if tc.wantCard == "borderless" && strings.Contains(html, "ant-card-bordered") {
				t.Fatal("borderless Card retained a border")
			}
			if tc.wantCard != "borderless" && !strings.Contains(html, "ant-card-bordered") {
				t.Fatal("native non-borderless Card lost its border")
			}
		})
	}
}

func TestInputDefaultsReplaceAndSnapshotWithoutReplacingGlobalVariant(t *testing.T) {
	outer := config.Props{Variant: config.Filled, Input: &config.InputConfig{Variant: config.Borderless}}
	inner := config.Props{Input: &config.InputConfig{}}
	body := config.Provider(outer, config.Provider(inner, input.New(input.Props{})))
	outer.Input.Variant = config.Outlined
	inner.Input.Variant = config.Underlined
	html, err := variantBody(t, config.Props{}, body)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(html, `data-antgo-input-variant="filled"`) {
		t.Fatal("empty Input object did not retain only global default")
	}
	check := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		a, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		a.Input.Variant = config.Borderless
		b, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if b.Input.Variant != config.Underlined {
			t.Fatal("resolved Input defaults alias caller snapshot")
		}
		return nil
	})
	if _, err = variantBody(t, config.Props{Input: &config.InputConfig{Variant: config.Underlined}}, check); err != nil {
		t.Fatal(err)
	}
}

func TestInvalidTypedVariantInputsAreRejected(t *testing.T) {
	for _, root := range []config.Props{{Variant: "bad"}, {Input: &config.InputConfig{Variant: "bad"}}} {
		if _, err := variantBody(t, root, input.New(input.Props{})); err == nil {
			t.Fatal("accepted invalid configuration variant")
		}
	}
	for _, body := range []templ.Component{input.New(input.Props{Variant: "bad"}), input.New(input.Props{Bordered: option.Null[bool]()}), card.New(card.Props{Variant: "filled"}), form.New(form.Props[variantValues]{Variant: "bad"})} {
		if _, err := variantBody(t, config.Props{}, body); err == nil {
			t.Fatal("accepted invalid typed component variant")
		}
	}
}

func TestInputStatusOverridesFormAppearanceWithoutRemovingFeedback(t *testing.T) {
	body := form.New(form.Props[variantValues]{Variant: config.Filled},
		form.Item(form.ItemProps{ValidateStatus: option.Some(form.StatusError), HasFeedback: option.Some(true)}, input.New(input.Props{Status: "warning"})))
	html, err := variantBody(t, config.Props{}, body)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`data-antgo-input-status="warning"`, `data-antgo-field-status="warning"`, `data-antgo-has-feedback="true"`, `data-antgo-part="form-feedback"`} {
		if !strings.Contains(html, want) {
			t.Fatalf("missing %s", want)
		}
	}
	if _, err := variantBody(t, config.Props{}, input.New(input.Props{Status: "success"})); err == nil {
		t.Fatal("accepted invalid Input status")
	}
}

func TestVariantActionsValidateRawDeclarations(t *testing.T) {
	ref := form.NewRef[variantValues]("owner", option.Value[variantValues]{})
	for _, v := range []config.Variant{"", config.Outlined, config.Borderless, config.Filled, config.Underlined} {
		for _, action := range []interface {
			JSON(context.Context) (json.RawMessage, error)
		}{config.SetVariant("scope", v), ref.SetVariant(v)} {
			raw, err := action.JSON(t.Context())
			if err != nil {
				t.Fatal(err)
			}
			var wire struct {
				Type, Target string
				Data         struct{ Variant string }
			}
			if err = json.Unmarshal(raw, &wire); err != nil {
				t.Fatal(err)
			}
			if wire.Data.Variant != string(v) || wire.Type != "config.variant" && wire.Type != "form.variant" {
				t.Fatalf("unexpected action %s", raw)
			}
		}
	}
	for _, action := range []interface {
		JSON(context.Context) (json.RawMessage, error)
	}{config.SetVariant("scope", "bogus"), config.SetVariant("", config.Filled), ref.SetVariant("bogus")} {
		if _, err := action.JSON(t.Context()); err == nil {
			t.Fatal("invalid variant action was accepted")
		}
	}
}
