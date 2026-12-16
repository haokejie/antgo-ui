package form_test

import (
	"bytes"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func labelMarginPage(t *testing.T, settings config.Props, body templ.Component) (string, string) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Config: settings}, body)
	if err != nil {
		t.Fatal(err)
	}
	var head, html bytes.Buffer
	if err = page.Head().Render(t.Context(), &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Body().Render(t.Context(), &html); err != nil {
		t.Fatal(err)
	}
	return head.String(), html.String()
}

func TestFormLabelMarginUsesStructuralRootPrefixAndActualOwner(t *testing.T) {
	for _, tc := range []struct{ name, rootPrefix, formPrefix string }{
		{"default", "ant", ""}, {"global root prefix", "MiXeD", ""}, {"local Form prefix", "MiXeD", "LocalForm"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			head, body := labelMarginPage(t, config.Props{PrefixCls: tc.rootPrefix, Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("DifferentVars"), Key: "label-margin"}}},
				form.New(form.Props[profile]{ID: "owned-form", PrefixCls: tc.formPrefix, Layout: "vertical"}, form.Item(form.ItemProps{ID: "owned-item", Label: "Name"}, antgo.Text("field"))))
			name := "--" + tc.rootPrefix + "-form-item-label-margin"
			for _, fragment := range []string{name + ":initial;", "margin:var(" + name + ");", name + ":var(--different-vars-form-vertical-label-margin);", `[class~="` + tc.rootPrefix + `-form-item"]`, `[class~="` + tc.rootPrefix + `-form-item-vertical"]`} {
				if !strings.Contains(head, fragment) {
					t.Fatalf("missing pinned structural rule %q", fragment)
				}
			}
			if strings.Contains(head, "--DifferentVars-form-item-label-margin") || (tc.formPrefix != "" && strings.Contains(head, "--"+tc.formPrefix+"-form-item-label-margin")) {
				t.Fatal("structural variable used token namespace or local Form prefix", head)
			}
			if !strings.Contains(body, `data-antgo-form-control-owner="owned-form"`) || !strings.Contains(body, `id="owned-item"`) {
				t.Fatal("missing actual ownership", body)
			}
		})
	}
}

func TestFormLabelMarginRulesKeepFormOwnersSeparate(t *testing.T) {
	inner := config.Provider(config.Props{PrefixCls: "Inner"}, form.New(form.Props[profile]{ID: "inner", PrefixCls: "LocalInner", Layout: "horizontal"}, form.Item(form.ItemProps{ID: "inner-item", Label: "Inner"}, antgo.Text("inner field"))))
	head, body := labelMarginPage(t, config.Props{PrefixCls: "Outer"}, antgo.Group(form.New(form.Props[profile]{ID: "outer", Layout: "vertical"}, form.Item(form.ItemProps{ID: "outer-item", Label: "Outer"}, antgo.Text("outer field")), form.Item(form.ItemProps{ID: "no-style", NoStyle: true}, antgo.Text("unwrapped"))), inner))
	for owner, prefix := range map[string]string{"outer": "Outer", "inner": "Inner"} {
		if strings.Contains(head, `data-antgo-component-style="`+owner+`"`) {
			t.Fatal("obsolete per-owner Form style remains", owner)
		}
		if !strings.Contains(head, `[class~="`+prefix+`-form-item"]`) || !strings.Contains(head, "--"+prefix+"-form-item-label-margin:initial;") {
			t.Fatal("missing pinned Item style family", prefix)
		}
	}
	families := regexp.MustCompile(`data-antgo-shared-style="(antgo-form-style-[^"]+)"`).FindAllStringSubmatch(head, -1)
	seen := map[string]bool{}
	for _, family := range families {
		if seen[family[1]] {
			t.Fatal("duplicate Form style authority", family[1])
		}
		seen[family[1]] = true
	}
	if len(seen) != 3 {
		t.Fatalf("Form root and independently configured Item need 3 style families, got %d", len(seen))
	}

	if !strings.Contains(body, `data-antgo-form-no-style="true"`) || !strings.Contains(body, `data-antgo-form-control-owner="inner"`) {
		t.Fatal("nested/NoStyle shape changed", body)
	}
	// Independent logical Forms do not permit invalid nested native form tags.
	if _, err := prepare(t, form.New(form.Props[profile]{ID: "outer"}, inner)); err == nil || !strings.Contains(err.Error(), "nested form elements") {
		t.Fatal("nested Form element contract changed", err)
	}
}

func TestFormStructuralLabelMarginPrecedesChildGridStyles(t *testing.T) {
	head, _ := labelMarginPage(t, config.Props{}, form.New(form.Props[profile]{ID: "ordered-form"}, form.Item(form.ItemProps{Label: "Grid"}, grid.Col(grid.ColProps{ID: "child-column", Offset: 6}, antgo.Text("field")))))
	formAt := strings.Index(head, `data-antgo-shared-style="antgo-form-style-`)
	gridAt := strings.Index(head, `id="`+semanticstyles.ID("child-column")+`-layout"`)
	if formAt < 0 || gridAt < 0 || formAt >= gridAt {
		t.Fatal("Form margin must precede Grid offset longhands", head)
	}
}
