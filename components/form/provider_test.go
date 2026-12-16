package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"strings"
	"testing"
)

func instance(t *testing.T) form.Instance {
	t.Helper()
	var result form.Instance
	if err := json.Unmarshal([]byte(`{"form":"actor","model":"form-actor","token":"opaque-1","codec":"{\"kind\":\"object\",\"properties\":{\"name\":{\"kind\":\"string\"},\"flag\":{\"kind\":\"boolean\"}}}"}`), &result); err != nil {
		t.Fatal(err)
	}
	return result
}
func TestProviderInstanceUsesLiveQueriesAndSharedActions(t *testing.T) {
	actor := instance(t)
	output := state.New("captured", value.Value{})
	actions := []event.Action{actor.SetFieldValue(form.Path("name"), "next"), actor.SetFieldsValue(map[string]any{"flag": false}), actor.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{"message"}}), actor.ResetFields([]form.NamePath{}), actor.FocusField(form.Path("name")), actor.ScrollToField(form.Path("name"), form.ScrollOptions{}), actor.Submit(), actor.Reset(), actor.ValidateFields(form.ValidateOptions{Names: []form.NamePath{}}), form.Capture(actor.GetFieldValue(form.Path("name")), output)}
	page, err := prepare(t, button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text("act")))
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err = page.Body().Render(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
	for _, text := range []string{"form.instance", "opaque-1", "form.read", "form.validate", "captured"} {
		if !strings.Contains(b.String(), text) {
			t.Fatal("missing live action", text)
		}
	}
	for _, action := range []event.Command{actor.SetFieldValue(form.Path("flag"), "bad"), actor.SetFieldsValue(map[string]any{"unknown": true}), actor.ResetFields([]form.NamePath{form.Path("unknown")})} {
		if _, err = action.JSON(context.Background()); err == nil {
			t.Fatal("accepted invalid instance action")
		}
	}
	raw, err := json.Marshal(actor)
	if err != nil {
		t.Fatal(err)
	}
	var frozen form.Instance
	if err = json.Unmarshal(raw, &frozen); err != nil || frozen.ID() != "actor" {
		t.Fatal(err)
	}
	if _, _, err = codec.Encode(actor); err != nil {
		t.Fatal(err)
	}
	var zero form.Instance
	if _, err = zero.SetFieldsValue(map[string]any{}).JSON(context.Background()); err == nil {
		t.Fatal("accepted zero instance")
	}
}
func TestProviderSSRIsTransparentAndHasTypedBindings(t *testing.T) {
	onChange, err := event.NewEndpoint[form.ProviderChange]("/change", func(context.Context, form.ProviderChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		t.Fatal(err)
	}
	onFinish, err := event.NewEndpoint[form.ProviderFinish]("/finish", func(context.Context, form.ProviderFinish) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		t.Fatal(err)
	}
	page, err := prepare(t, form.Provider(form.ProviderProps{ID: "outer", PrefixCls: "ignored-provider", OnFormChange: onChange.Binding(), OnFormFinish: onFinish.Binding()}, config.Provider(config.Props{ID: "appearance"}, form.Provider(form.ProviderProps{ID: "inner"}, form.New(form.Props[profile]{ID: "named", Name: option.Some("business")}, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{})))))))
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err = page.Body().Render(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
	for _, text := range []string{`id="outer"`, `id="inner"`, `data-antgo-form-provider="true"`, `business`, `onChange`, `onFinish`} {
		if !strings.Contains(b.String(), text) {
			t.Fatal("missing Provider", text)
		}
	}
	if strings.Count(b.String(), "<form ") != 1 || strings.Contains(b.String(), `<div id="outer"`) || strings.Contains(b.String(), "ignored-provider") {
		t.Fatal("Provider introduced a layout wrapper")
	}
	if _, err = prepare(t, form.New(form.Props[profile]{Name: option.Null[string]()})); err == nil {
		t.Fatal("accepted null Form name")
	}
}

func TestProviderInstanceRejectsMalformedIdentityAndCodec(t *testing.T) {
	for _, raw := range []string{
		`{"form":"x","model":"other","token":"t","codec":"{\"kind\":\"object\"}"}`,
		`{"form":"x","model":"form-x","token":"","codec":"{\"kind\":\"object\"}"}`,
		`{"form":"x","model":"form-x","token":"t","codec":"{\"kind\":\"array\"}"}`,
		`{"form":"x","model":"form-x","token":"t","codec":"{\"kind\":\"unknown\"}"}`,
		`{"form":"x","model":"form-x","token":"t","codec":{}}`,
	} {
		var actor form.Instance
		if err := json.Unmarshal([]byte(raw), &actor); err == nil {
			t.Fatal("accepted malformed instance", raw)
		}
	}
	actor := instance(t)
	copyOfActor := actor
	if err := json.Unmarshal([]byte(`{"form":"next","model":"form-next","token":"new","codec":"{\"kind\":\"object\"}"}`), &actor); err != nil {
		t.Fatal(err)
	}
	raw, err := copyOfActor.Reset().JSON(context.Background())
	if err != nil || !strings.Contains(string(raw), "opaque-1") || strings.Contains(string(raw), "new") {
		t.Fatal("mutated an existing instance copy", string(raw), err)
	}
}
