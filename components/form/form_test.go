package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"strings"
	"testing"
)

type profile struct {
	Name  string `json:"name"`
	Agree bool   `json:"agree"`
}

func prepare(t *testing.T, c templ.Component) (*antgo.PreparedPage, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	return app.Prepare(context.Background(), antgo.PageProps{}, c)
}
func TestSharedFieldOwnershipSingleRenderAndAccessibleID(t *testing.T) {
	count := 0
	field := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		count++
		return input.New(input.Props{ID: "custom-field", Attrs: templ.Attributes{"aria-describedby": "hint"}}).Render(ctx, w)
	})
	page, err := prepare(t, form.New(form.Props[profile]{ID: "profile"}, form.Item(form.ItemProps{Name: form.Path("name"), Label: "姓名", Rules: []form.Rule{form.Required("必填")}}, field), form.Item(form.ItemProps{Name: form.Path("agree")}, checkbox.New(checkbox.Props{}))))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	output := body.String()
	if count != 1 {
		t.Fatalf("children ran %d times", count)
	}
	for _, part := range []string{`for="custom-field"`, `id="custom-field"`, `aria-required="true"`, `aria-describedby="hint profile-item-`, `data-antgo-form="profile"`, `data-antgo-field-control="custom-field"`} {
		if !strings.Contains(output, part) {
			t.Fatalf("missing %s in %s", part, output)
		}
	}
}

func TestListRendererRejectsWrongAddedValuesDuringSSR(t *testing.T) {
	type values struct {
		Rows []string `json:"rows"`
	}
	ref := form.NewRef("invalid-list", option.Some(values{Rows: []string{}}))
	renderer, err := form.NewListRenderer("/list", "list-region", form.Props[values]{Ref: ref}, func() templ.Component {
		return form.List(form.ListProps{Name: form.Path("rows")}, func(_ []form.ListField, ops form.ListOperations) templ.Component {
			return button.New(button.Props{OnClick: event.Do[button.Click](ops.Add(false))}, antgo.Text("invalid"))
		})
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, antgo.Region("list-region", renderer.Form())); err == nil {
		t.Fatal("invalid add reached the browser")
	}
}

func TestListRulesUseTypedValidatorsAndExplicitErrorList(t *testing.T) {
	type values struct {
		Rows []string `json:"rows"`
	}
	check, err := form.NewValidator[values]("/list-check", func(context.Context, form.Validation[values]) ([]string, error) { return nil, nil })
	if err != nil {
		t.Fatal(err)
	}
	other, err := form.NewValidator[profile]("/other-check", func(context.Context, form.Validation[profile]) ([]string, error) { return nil, nil })
	if err != nil {
		t.Fatal(err)
	}
	build := func(rules []form.Rule, errors form.ErrorListProps) templ.Component {
		ref := form.NewRef("rules-list", option.Some(values{Rows: []string{}}))
		renderer, err := form.NewListRenderer("/list-render", "rules-region", form.Props[values]{Ref: ref}, func() templ.Component {
			return form.List(form.ListProps{Name: form.Path("rows"), Rules: rules}, func(_ []form.ListField, _ form.ListOperations) templ.Component { return form.ErrorList(errors) })
		})
		if err != nil {
			t.Fatal(err)
		}
		return antgo.Region("rules-region", renderer.Form())
	}
	page, err := prepare(t, build([]form.Rule{{Validator: check.Binding()}}, form.ErrorListProps{Name: form.Path("rows")}))
	if err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	if err = page.Body().Render(context.Background(), &output); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(output.String(), "data-antgo-form-list=") || !strings.Contains(output.String(), "data-antgo-form-list-errors=") {
		t.Fatal(output.String())
	}
	for name, component := range map[string]templ.Component{
		"built in rule":  build([]form.Rule{form.Required("no")}, form.ErrorListProps{Name: form.Path("rows")}),
		"transform rule": build([]form.Rule{{Validator: check.Binding(), Transform: expr.Value()}}, form.ErrorListProps{Name: form.Path("rows")}),
		"wrong codec":    build([]form.Rule{{Validator: other.Binding()}}, form.ErrorListProps{Name: form.Path("rows")}),
		"mixed errors":   build(nil, form.ErrorListProps{Name: form.Path("rows"), Errors: []string{"x"}}),
		"unknown list":   build(nil, form.ErrorListProps{Name: form.Path("missing")}),
		"outside form":   form.ErrorList(form.ErrorListProps{Name: form.Path("rows")}),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := prepare(t, component); err == nil {
				t.Fatal("invalid List rule/ErrorList accepted")
			}
		})
	}
	page, err = prepare(t, build(nil, form.ErrorListProps{Errors: []string{"<unsafe>"}}))
	if err != nil {
		t.Fatal(err)
	}
	output.Reset()
	if err = page.Body().Render(context.Background(), &output); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(output.String(), "&lt;unsafe&gt;") {
		t.Fatal(output.String())
	}
	if _, err = prepare(t, form.ErrorList(form.ErrorListProps{Errors: []string{"standalone"}})); err != nil {
		t.Fatal(err)
	}
	ref := form.NewRef("forward-list", option.Some(values{Rows: []string{}}))
	renderer, err := form.NewListRenderer("/forward-render", "forward-region", form.Props[values]{Ref: ref}, func() templ.Component {
		return antgo.Group(form.ErrorList(form.ErrorListProps{Name: form.Path("rows")}), form.List(form.ListProps{Name: form.Path("rows")}, func(_ []form.ListField, _ form.ListOperations) templ.Component { return antgo.Text("list") }))
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, antgo.Region("forward-region", renderer.Form())); err != nil {
		t.Fatal(err)
	}
}
func TestInvalidFieldOwnersAndConfigsFail(t *testing.T) {
	for name, c := range map[string]templ.Component{
		"outside":     form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{})),
		"missing":     form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name")}, antgo.Text("no input"))),
		"multiple":    form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{}), input.New(input.Props{}))),
		"conflict":    form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{DefaultValue: option.Some("wrong owner")}))),
		"nested":      form.New(form.Props[profile]{}, form.New(form.Props[profile]{})),
		"null":        form.New(form.Props[profile]{InitialValues: option.Null[profile]()}),
		"zero ref ID": form.New(form.Props[profile]{Ref: form.NewRef[profile]("", option.Value[profile]{})}),
		"duplicate":   form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{})), form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{}))),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := prepare(t, c); err == nil {
				t.Fatal("invalid Form accepted")
			}
		})
	}
}
func TestTypedSubmitCodecPreservesPartialValuesAndFailures(t *testing.T) {
	c, err := codec.For[form.Submit[profile]]()
	if err != nil {
		t.Fatal(err)
	}
	for _, raw := range []string{`{"values":{}}`, `{"values":{"agree":false,"name":""}}`} {
		if err = codec.Validate(c, []byte(raw)); err != nil {
			t.Fatal(err)
		}
	}
	for _, raw := range []string{`{}`, `{"values":{"name":null}}`, `{"values":{"other":"x"}}`, `{"values":{"agree":"false"}}`} {
		if err = codec.Validate(c, []byte(raw)); err == nil {
			t.Fatal("accepted", raw)
		}
	}
	if _, err := event.NewEndpoint[form.Failed[profile]]("/failed", func(context.Context, form.Failed[profile]) (event.Result, error) { return event.Result{}, nil }); err != nil {
		t.Fatal(err)
	}
	c, err = codec.For[form.Failed[profile]]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, []byte(`{"message":{"kind":"string","scalar":"required"},"values":{},"errorFields":[{"name":["a.b",0],"errors":["required"],"warnings":[]}],"outOfDate":false}`)); err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, []byte(`{"message":{"kind":"undefined"},"values":{},"errorFields":[{}],"outOfDate":false}`)); err == nil {
		t.Fatal("missing error name/errors accepted")
	}
}

func TestSubmitExposesOriginalPresenceAndIndependentSnapshots(t *testing.T) {
	type data struct {
		Name *string `json:"name"`
		Flag bool    `json:"flag"`
	}
	for _, test := range []struct {
		raw     string
		want    string
		present bool
	}{
		{`{"values":{}}`, "", false},
		{`{"values":{"name":null}}`, "null", true},
		{`{"values":{"name":""}}`, `""`, true},
	} {
		var submit form.Submit[data]
		if err := json.Unmarshal([]byte(test.raw), &submit); err != nil {
			t.Fatal(err)
		}
		raw, present, err := submit.Field(form.Path("name"))
		if err != nil || present != test.present || string(raw) != test.want {
			t.Fatal(string(raw), present, err)
		}
		if len(raw) > 0 {
			raw[0] = 'x'
		}
		again, _, err := submit.Field(form.Path("name"))
		if err != nil || string(again) != test.want {
			t.Fatal("snapshot changed", string(again), err)
		}
	}
	var submit form.Submit[data]
	if err := json.Unmarshal([]byte(`{"values":{"flag":false}}`), &submit); err != nil {
		t.Fatal(err)
	}
	raw, present, err := submit.Field(form.Path("flag"))
	if err != nil || !present || string(raw) != "false" {
		t.Fatal(string(raw), present, err)
	}
	if _, _, err = submit.Field(form.Path("unknown")); err == nil {
		t.Fatal("unknown field accepted")
	}
}

func TestSubmissionRejectsNullRootAndScalarTypes(t *testing.T) {
	if _, err := codec.For[form.Submit[int]](); err == nil {
		t.Fatal("scalar Form event accepted")
	}
	c, err := codec.For[form.Submit[map[string]string]]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, []byte(`{"values":null}`)); err == nil {
		t.Fatal("null store accepted")
	}
}

func TestExplicitSchemaSupportsNullablePointersWithoutCallingNilMethods(t *testing.T) {
	c, err := codec.For[*form.Submit[profile]]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, []byte(`null`)); err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, []byte(`{"values":{}}`)); err != nil {
		t.Fatal(err)
	}
	c, err = codec.For[*form.NamePath]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(c, []byte(`["rows",0,"name"]`)); err != nil {
		t.Fatal(err)
	}
}

func TestSchemaInterfaceIsRejectedInsteadOfInvokingANilDescriptor(t *testing.T) {
	type description interface {
		AntGoDataSchema() (json.RawMessage, error)
	}
	if _, err := codec.For[description](); err == nil {
		t.Fatal("interface became application data")
	}
}

func TestNoStyleHasNoLayoutWrapperAndUsesNearestStyledErrorOwner(t *testing.T) {
	page, err := prepare(t, form.New(form.Props[profile]{ID: "unstyled"},
		form.Item(form.ItemProps{ID: "styled", Label: "Fields", Required: option.Some(true)},
			form.Item(form.ItemProps{ID: "bare", Name: form.Path("name"), NoStyle: true, Rules: []form.Rule{form.Required("Required")}}, input.New(input.Props{ID: "bare-input"})),
		),
		form.Item(form.ItemProps{ID: "standalone", Name: form.Path("agree"), NoStyle: true}, checkbox.New(checkbox.Props{ID: "standalone-input"})),
	))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	output := body.String()
	for _, part := range []string{`<template id="bare"`, `data-antgo-form-item-end="bare"`, `data-antgo-field-item="bare"`, `aria-describedby="styled-errors"`, `data-antgo-form-no-style="true"`} {
		if !strings.Contains(output, part) {
			t.Fatal("missing", part, output)
		}
	}
	if strings.Contains(output, `<div id="bare"`) || strings.Contains(output, `id="bare-errors"`) || strings.Contains(output, `id="standalone-errors"`) {
		t.Fatal("NoStyle rendered a layout wrapper or error container")
	}
}
func TestNoStyleHiddenUsesStyledLayoutAndRequiredCannotBeNull(t *testing.T) {
	page, err := prepare(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{ID: "hidden-item", Name: form.Path("name"), NoStyle: true, Hidden: true}, input.New(input.Props{}))))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body.String(), `<div id="hidden-item"`) || strings.Contains(body.String(), `<template id="hidden-item"`) {
		t.Fatal("hidden must take precedence over NoStyle", body.String())
	}
	if _, err = prepare(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{Required: option.Null[bool]()}))); err == nil {
		t.Fatal("null required accepted")
	}
}

func TestHelpDistinguishesDefaultEmptyAndHiddenAndExtra(t *testing.T) {
	for name, props := range map[string]form.ItemProps{
		"null":     {Help: option.Null[string]()},
		"conflict": {Help: option.Some("text"), HideHelp: true},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := prepare(t, form.New(form.Props[profile]{}, form.Item(props))); err == nil {
				t.Fatal("invalid Help accepted")
			}
		})
	}
	page, err := prepare(t, form.New(form.Props[profile]{}, form.Item(form.ItemProps{ID: "help", Help: option.Some("fixed <help>"), Extra: "extra text"})))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{`data-antgo-form-help-set="true"`, `fixed &lt;help&gt;`, `data-antgo-part="form-extra">extra text`} {
		if !strings.Contains(body.String(), part) {
			t.Fatal("missing", part, body.String())
		}
	}
}

func TestPreserveInheritanceAndClearOnDestroy(t *testing.T) {
	page, err := prepare(t, form.New(form.Props[profile]{ID: "preserve", Preserve: option.Some(false), ClearOnDestroy: true},
		form.Item(form.ItemProps{ID: "inherited", Name: form.Path("name")}, input.New(input.Props{})),
		form.Item(form.ItemProps{ID: "override", Name: form.Path("agree"), Preserve: option.Some(true)}, checkbox.New(checkbox.Props{})),
	))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	output := body.String()
	for _, want := range []string{`&#34;clearOnDestroy&#34;:true`, `&#34;preserve&#34;:false`, `&#34;preserve&#34;:true`} {
		if !strings.Contains(output, want) {
			t.Fatalf("missing %s", want)
		}
	}
	for _, component := range []templ.Component{
		form.New(form.Props[profile]{Preserve: option.Null[bool]()}),
		form.New(form.Props[profile]{}, form.Item(form.ItemProps{Name: form.Path("name"), Preserve: option.Null[bool]()}, input.New(input.Props{}))),
	} {
		if _, err = prepare(t, component); err == nil {
			t.Fatal("null preserve accepted")
		}
	}
}
func TestPreserveArraySlotsRequireRepresentableInitialValue(t *testing.T) {
	type data struct {
		Rows []string `json:"rows,omitempty"`
	}
	field := form.Item(form.ItemProps{Name: form.Path("rows", 0), Preserve: option.Some(false)}, input.New(input.Props{}))
	if _, err := prepare(t, form.New(form.Props[data]{}, field)); err == nil {
		t.Fatal("absent scalar array slot cannot be represented by current codec")
	}
	if _, err := prepare(t, form.New(form.Props[data]{InitialValues: option.Some(data{Rows: []string{"initial"}})}, field)); err != nil {
		t.Fatal(err)
	}
}

func TestSparseFormFieldsAndSubmittedPresence(t *testing.T) {
	type data struct {
		Names state.Sparse[*string] `json:"names"`
		Flags state.Sparse[bool]    `json:"flags"`
	}
	text := "tail"
	initial := data{Names: state.NewSparse(option.Value[*string]{}, option.Null[*string](), option.Some(&text)), Flags: state.NewSparse(option.Some(false), option.Value[bool]{})}
	if _, err := prepare(t, form.New(form.Props[data]{InitialValues: option.Some(initial), Preserve: option.Some(false)},
		form.Item(form.ItemProps{Name: form.Path("names", 0)}, input.New(input.Props{})),
		form.Item(form.ItemProps{Name: form.Path("flags", 1)}, checkbox.New(checkbox.Props{})),
	)); err != nil {
		t.Fatal(err)
	}
	const raw = `{"values":{"names":{"length":4,"entries":{"1":null,"2":"tail"}},"flags":{"length":2,"entries":{"0":false}}}}`
	var request form.Submit[data]
	if err := json.Unmarshal([]byte(raw), &request); err != nil {
		t.Fatal(err)
	}
	for _, entry := range []struct {
		path    form.NamePath
		present bool
		raw     string
	}{
		{form.Path("names", 0), false, ""}, {form.Path("names", 1), true, "null"}, {form.Path("names", 2), true, `"tail"`}, {form.Path("names", 3), false, ""},
		{form.Path("flags", 0), true, "false"}, {form.Path("flags", 1), false, ""},
	} {
		value, present, err := request.Field(entry.path)
		if err != nil || present != entry.present || string(value) != entry.raw {
			t.Fatalf("path %v: %s %v %v", entry.path, value, present, err)
		}
	}
	if request.Values.Names.Len() != 4 || !request.Values.Names.At(1).IsNull() || request.Values.Names.At(0).IsSet() {
		t.Fatal("typed values lost sparse presence")
	}
	var validation form.Validation[data]
	validationRaw := strings.Replace(raw, `"values":`, `"name":["names",1],"value":{"kind":"null"},"values":`, 1)
	if err := json.Unmarshal([]byte(validationRaw), &validation); err != nil {
		t.Fatal(err)
	}
	value, present, err := validation.Field(validation.Name)
	if err != nil || !present || string(value) != "null" {
		t.Fatal("validator must preserve null slot")
	}
}

func TestFormLanguageIsExplicitAndGridVariableUsesRootPrefix(t *testing.T) {
	for _, lang := range []string{"", "fr"} {
		attrs := templ.Attributes{}
		if lang != "" {
			attrs["lang"] = lang
		}
		page, err := prepare(t, config.Provider(config.Props{PrefixCls: "ac.me"}, form.New(form.Props[profile]{ID: "custom-form", PrefixCls: "local-form", Attrs: attrs}, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{})))))
		if err != nil {
			t.Fatal(err)
		}
		var head, body bytes.Buffer
		if err = page.Head().Render(context.Background(), &head); err != nil {
			t.Fatal(err)
		}
		if err = page.Body().Render(context.Background(), &body); err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(head.String(), `--acme-grid-display:flex;`) || strings.Contains(head.String(), `--local-form-grid-display`) {
			t.Fatal("private Grid variable did not follow root prefix")
		}
		if !strings.Contains(body.String(), `data-antgo-form-control-owner="custom-form"`) {
			t.Fatal("control stylesheet owner missing")
		}
		formTag := body.String()[:strings.Index(body.String(), ">")]
		if strings.Contains(formTag, ` lang=`) != (lang != "") {
			t.Fatalf("unexpected language: %s", formTag)
		}
		if lang != "" && !strings.Contains(formTag, `lang="fr"`) {
			t.Fatal("explicit lang lost")
		}
	}
}
