package input_test

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/autocompleteinput"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestAutoCompleteClonePreservesChildPropertiesAndNativeIdentity(t *testing.T) {
	for _, tc := range []struct {
		name, native, owner, value string
		child                      templ.Component
		owned, transient           bool
	}{
		{"controlled child", "child", "child", "child value", input.New(input.Props{ID: "child", Class: "child-class", Style: semantic.Style{}, Value: option.Some("child value"), Disabled: option.Some(false), Attrs: templ.Attributes{"aria-expanded": "false", "autocomplete": "email"}}), true, false},
		{"affix inherited value", "auto", "auto-custom-root", "parent value", input.New(input.Props{Prefix: content.Text("prefix"), DefaultValue: option.Some("discarded default")}), false, true},
		{"textarea inherited value", "auto", "auto", "parent value", input.TextArea(input.TextAreaProps{DefaultValue: option.Some("discarded default")}), false, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			scope := render.NewScope()
			ctx := render.WithScope(t.Context(), scope)
			ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
			if err != nil {
				t.Fatal(err)
			}
			var actual autocompleteinput.Descriptor
			calls := 0
			clone, err := autocompleteinput.Clone(tc.child, autocompleteinput.Override{ID: "auto", Root: "auto-custom-root", Owner: "auto-root", Class: "parent-class", Value: "parent value", Disabled: true, Style: semantic.Style{"color": "red"}, Attrs: templ.Attributes{"role": "combobox", "aria-expanded": "true", "autocomplete": "new-password"}, OnRender: func(d autocompleteinput.Descriptor) error { actual = d; calls++; return nil }})
			if err != nil {
				t.Fatal(err)
			}
			var out bytes.Buffer
			if err = clone.Render(ctx, &out); err != nil {
				t.Fatal(err)
			}
			body := out.String()
			if calls != 1 || actual.ID != tc.native || actual.Root != tc.owner || actual.ValueOwned != tc.owned {
				t.Fatalf("descriptor %#v, reports %d", actual, calls)
			}
			if !strings.Contains(body, `id="`+tc.native+`"`) || !strings.Contains(body, `data-antgo-combobox-owner="auto-root"`) || !strings.Contains(body, tc.value) {
				t.Fatal(body)
			}
			if tc.owned {
				if !slices.Contains(actual.OwnedAttrs, "aria-expanded") || !slices.Contains(actual.OwnedAttrs, "disabled") || !slices.Contains(actual.OwnedAttrs, "style") {
					t.Fatal(actual)
				}
				if strings.Contains(body, "parent-class") || strings.Contains(body, `aria-expanded="true"`) || strings.Contains(string(scope.StyleElements("nonce")), "color:red") {
					t.Fatal("child declaration was overwritten", body)
				}
			} else if !strings.Contains(body, "parent-class") || !strings.Contains(string(scope.StyleElements("nonce")), "color:red") {
				t.Fatal("parent declarations missing", body)
			}
			marker := `&#34;transientDisabled&#34;:true`
			if strings.Contains(body, marker) != tc.transient {
				t.Fatal("disabled state reachability mismatch", body)
			}
		})
	}
}

func TestAutoCompleteCloneRejectsOpaqueContentBeforeRendering(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	_, err := autocompleteinput.Clone(child, autocompleteinput.Override{ID: "auto", Root: "auto-custom-root", Owner: "auto-root", OnRender: func(autocompleteinput.Descriptor) error { return fmt.Errorf("unexpected report") }})
	if err == nil || calls != 0 {
		t.Fatal("opaque custom input was accepted", err, calls)
	}
}

func TestAutoCompleteControlledCloneRetainsDefaultValueInSemanticProps(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	child := input.New(input.Props{DefaultValue: option.Some("declared default"), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.Props)
		if p.Value.Or("") != "parent value" || p.DefaultValue.Or("") != "declared default" {
			t.Fatal("cloned semantic props lost presence", p.Value, p.DefaultValue)
		}
		calls++
		return semantic.Slots{}
	}})
	clone, err := autocompleteinput.Clone(child, autocompleteinput.Override{ID: "auto", Root: "auto-custom-root", Owner: "auto-root", Value: "parent value", OnRender: func(autocompleteinput.Descriptor) error { return nil }})
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = clone.Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	if calls == 0 || !strings.Contains(body.String(), `value="parent value"`) {
		t.Fatal("controlled clone was not rendered", body.String(), calls)
	}
}
