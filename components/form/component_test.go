package form_test

import (
	"bytes"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/element"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestFormComponentPreservesTransparentChildrenAndIndependentNestedStores(t *testing.T) {
	child := form.New(form.Props[profile]{ID: "inner", Component: false}, form.Item(form.ItemProps{ID: "inner-item", Name: form.Path("name")}, input.New(input.Props{ID: "inner-name"})))
	page, err := prepare(t, form.New(form.Props[profile]{ID: "outer", Component: false}, form.Item(form.ItemProps{ID: "outer-item", Name: form.Path("name")}, input.New(input.Props{ID: "outer-name"})), child))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	markup := body.String()
	if strings.Contains(markup, "<form") || strings.Contains(markup, `id="outer" class=`) {
		t.Fatal("transparent Form created a layout root", markup)
	}
	for _, part := range []string{`<template id="outer"`, `<template id="inner"`, `data-antgo-form-end="outer"`, `data-antgo-form-end="inner"`, `data-antgo-form="outer"`, `data-antgo-form="inner"`} {
		if !strings.Contains(markup, part) {
			t.Fatalf("missing transparent ownership %s", part)
		}
	}
}

func TestFormComponentForwardsNativeRootsAndRejectsActualNestedForms(t *testing.T) {
	for _, component := range []any{"section", element.HTML("section")} {
		page, err := prepare(t, form.New(form.Props[profile]{ID: "custom", Component: component, Class: "caller", RootClass: "root", Attrs: templ.Attributes{"aria-label": "Custom form"}}, form.Item(form.ItemProps{Name: form.Path("name")}, input.New(input.Props{}))))
		if err != nil {
			t.Fatal(err)
		}
		var body bytes.Buffer
		if err = page.Body().Render(t.Context(), &body); err != nil {
			t.Fatal(err)
		}
		markup := body.String()
		if !strings.Contains(markup, "<section") || !strings.Contains(markup, `data-antgo-component="form"`) || !strings.Contains(markup, `aria-label="Custom form"`) || !strings.Contains(markup, `data-antgo-css-var-caller="caller root"`) || strings.Contains(markup, "<form") {
			t.Fatal("custom root did not receive Form attributes", markup)
		}
	}
	for _, component := range []any{nil, element.HTML("form")} {
		if _, err := prepare(t, form.New(form.Props[profile]{ID: "outer-native"}, form.New(form.Props[profile]{ID: "inner-native", Component: component}))); err == nil || !strings.Contains(err.Error(), "nested form elements") {
			t.Fatal("actual nested form was accepted", err)
		}
	}
	if _, err := prepare(t, form.New(form.Props[profile]{ID: "outer-transparent", Component: false}, form.New(form.Props[profile]{ID: "inner-native"}))); err != nil {
		t.Fatal("transparent parent prevented a real inner Form", err)
	}
}
