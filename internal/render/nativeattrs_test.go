package render_test

import (
	"bytes"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/render"
	"reflect"
	"strings"
	"testing"
)

func TestNativeBooleanishAttributesPreserveExplicitFalse(t *testing.T) {
	yes, no := true, false
	original := templ.Attributes{"aria-busy": false, "aria-expanded": &yes, "data-enabled": &no, "data-visible": true, "disabled": false, "data-antgo-private": false, "title": "quoted & safe"}
	copy := templ.Attributes{}
	for k, v := range original {
		copy[k] = v
	}
	attrs, err := render.NativeAttributes(original)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(original, copy) {
		t.Fatal("mutated caller attributes")
	}
	var b bytes.Buffer
	if err = templ.RenderAttributes(t.Context(), &b, attrs); err != nil {
		t.Fatal(err)
	}
	for _, value := range []string{`aria-busy="false"`, `aria-expanded="true"`, `data-enabled="false"`, `data-visible="true"`, `title="quoted &amp; safe"`} {
		if !strings.Contains(b.String(), value) {
			t.Fatal(b.String())
		}
	}
	if strings.Contains(b.String(), "disabled") || strings.Contains(b.String(), "data-antgo-private") {
		t.Fatal("ordinary HTML boolean semantics changed")
	}
}
