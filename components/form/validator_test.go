package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"html"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func TestValidatorUsesExplicitTypedEndpointAndMessageOnlyResponse(t *testing.T) {
	calls := 0
	validator, err := form.NewValidator[profile]("/check", func(_ context.Context, v form.Validation[profile]) ([]string, error) {
		calls++
		raw, present, err := v.Field(v.Name)
		if err != nil || !present || string(raw) != `"taken"` {
			return nil, fmt.Errorf("bad typed request")
		}
		return []string{"<名称已被使用>"}, nil
	})
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	err = app.Document(antgo.PageProps{}, form.New(form.Props[profile]{ID: "validated"}, form.Item(form.ItemProps{Name: form.Path("name"), Rules: []form.Rule{{Validator: validator.Binding()}}}, input.New(input.Props{})))).Render(context.Background(), &output)
	if err != nil {
		t.Fatal(err)
	}
	pageJSON := strings.Split(strings.Split(output.String(), `id="antgo-config">`)[1], `</script>`)[0]
	page, err := protocol.Decode[protocol.PageConfig]("PageConfig", []byte(pageJSON))
	if err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-form-item="([^"]+)"`).FindStringSubmatch(output.String())
	if len(match) != 2 {
		t.Fatal("missing field config")
	}
	field, err := protocol.Decode[protocol.FormField]("FormField", []byte(html.UnescapeString(match[1])))
	if err != nil {
		t.Fatal(err)
	}
	binding := field.Rules[0].Validator.Binding
	if binding.Kind != "validation" || len(binding.Commands) != 0 || binding.Schema == nil {
		t.Fatal("wrong validation binding", binding)
	}
	for _, test := range []struct {
		data   string
		status int
	}{
		{`{"value":{"kind":"string","scalar":"taken"},"name":["name"],"values":{"name":"taken"}}`, 200},
		{`{"value":{"kind":"string","scalar":"taken"},"name":["missing"],"values":{"name":"taken"}}`, 400},
		{`{"value":{"kind":"string","scalar":"taken"},"name":["name"],"values":{"name":123}}`, 400},
		{`{"value":{"kind":"string","scalar":"taken"},"name":[],"values":{}}`, 400},
		{`{"value":{"kind":"string","scalar":"taken"},"name":["name"],"values":null}`, 400},
	} {
		envelope := protocol.Envelope{Protocol: protocol.Version, Build: page.Build, Scope: page.Scope, Request: "request", Instance: "validated", Event: "form.validate", Sequence: 1, Schema: *binding.Schema, Regions: map[string]int{}, Data: json.RawMessage(test.data)}
		data, err := json.Marshal(envelope)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("POST", validator.Path(), bytes.NewReader(data))
		req.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		app.EventHandler(validator).ServeHTTP(response, req)
		if response.Code != test.status {
			t.Fatalf("%s: %d %s", test.data, response.Code, response.Body.String())
		}
		if response.Code == 200 {
			result, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
			if err != nil {
				t.Fatal(err)
			}
			if result.Validation == nil || len(result.Validation.Errors) != 1 || result.Validation.Errors[0] != "<名称已被使用>" || len(result.Operations) != 0 || len(result.Fragments) != 0 || len(result.Resources) != 0 {
				t.Fatal("unexpected validation response", response.Body.String())
			}
		}
	}
	if calls != 1 {
		t.Fatalf("invalid requests invoked handler: %d", calls)
	}
}
func TestValidatorRejectsInvalidTypesBindingsAndConflictingRules(t *testing.T) {
	if _, err := form.NewValidator[int]("/check", func(context.Context, form.Validation[int]) ([]string, error) { return nil, nil }); err == nil {
		t.Fatal("scalar validator accepted")
	}
	if _, err := form.NewValidator[profile]("/check", nil); err == nil {
		t.Fatal("nil handler accepted")
	}
	v, err := form.NewValidator[map[string]string]("/check", func(context.Context, form.Validation[map[string]string]) ([]string, error) { return nil, nil })
	if err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name"), Rules: []form.Rule{{Validator: v.Binding()}}}, input.New(input.Props{})))); err == nil {
		t.Fatal("incompatible values codec accepted")
	}
	own, err := form.NewValidator[profile]("/check", func(context.Context, form.Validation[profile]) ([]string, error) { return nil, nil })
	if err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name"), Rules: []form.Rule{{Validator: own.Binding(), EqualTo: form.Path("name"), Message: "error"}}}, input.New(input.Props{})))); err == nil {
		t.Fatal("conflicting async rules accepted")
	}
}
func TestValidationKeepsOriginalPresenceAndNullableValues(t *testing.T) {
	type data struct {
		Name *string `json:"name"`
		Flag bool    `json:"flag"`
	}
	for _, raw := range []string{`{"value":{"kind":"undefined"},"values":{},"name":["name"]}`, `{"value":{"kind":"null"},"values":{"name":null,"flag":false},"name":["name"]}`} {
		var request form.Validation[data]
		if err := json.Unmarshal([]byte(raw), &request); err != nil {
			t.Fatal(err)
		}
		value, present, err := request.Field(form.Path("name"))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(raw, `"name":null`) {
			if !present || string(value) != "null" {
				t.Fatal(string(value), present)
			}
		} else if present {
			t.Fatal("absent field populated")
		}
	}
	c, err := codec.For[*form.Validation[data]]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, []byte("null")); err != nil {
		t.Fatal(err)
	}
}

func TestValidatorValuesCompareTheTransportCodecIncludingNullability(t *testing.T) {
	type withEmpty struct {
		Name  string   `json:"name"`
		Extra struct{} `json:"extra"`
	}
	v, err := form.NewValidator[withEmpty]("/check", func(context.Context, form.Validation[withEmpty]) ([]string, error) { return nil, nil })
	if err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, form.New(form.Props[withEmpty]{}, form.Item(form.ItemProps{Name: form.Path("name"), Rules: []form.Rule{{Validator: v.Binding()}}}, input.New(input.Props{})))); err != nil {
		t.Fatal(err)
	}
	type nullable struct {
		Name  *string `json:"name"`
		Agree bool    `json:"agree"`
	}
	nullableValidator, err := form.NewValidator[nullable]("/check", func(context.Context, form.Validation[nullable]) ([]string, error) { return nil, nil })
	if err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name"), Rules: []form.Rule{{Validator: nullableValidator.Binding()}}}, input.New(input.Props{})))); err == nil {
		t.Fatal("different nullability accepted")
	}
}
