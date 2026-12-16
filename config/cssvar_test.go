package config_test

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"
)

func TestCSSVarNamespacePresenceAndInheritance(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	check := func(prefix, key string) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			actual, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if actual.CSSVar.Prefix != prefix || actual.CSSVar.Key != key {
				return fmt.Errorf("namespace %+v want %s/%s", actual.CSSVar, prefix, key)
			}
			return nil
		})
	}
	body := antgo.Group(check("outer", "css-var-root"), config.Provider(config.Props{ID: "nil", PrefixCls: "inner"}, check("inner", "css-var-root")), config.Provider(config.Props{ID: "explicit", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("MyBrand"), Key: "brand-theme"}}}, check("MyBrand", "brand-theme"), config.Provider(config.Props{ID: "nil-child", PrefixCls: "other"}, check("MyBrand", "brand-theme")), config.Provider(config.Props{ID: "empty-child", Theme: &theme.Config{}}, check("MyBrand", "css-var-empty-child")), config.Provider(config.Props{ID: "reset-child", Theme: &theme.Config{Inherit: option.Some(false)}}, check("MyBrand", "css-var-reset-child"))))
	if _, err = app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{PrefixCls: "outer"}}, body); err != nil {
		t.Fatal(err)
	}
}
func TestCSSVarPublicNamesConsumeThroughAliasesAndSSRClasses(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, prefix := range []string{"MyBrand", ""} {
		var out bytes.Buffer
		body := config.Provider(config.Props{ID: "named", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some(prefix), Key: "9:theme"}, Components: map[string]theme.Component{"Switch": {Token: theme.Token{"trackHeight": 30, "colorPrimary": "#722ed1"}}}}}, switcher.New(switcher.Props{ID: "custom-switch"}), button.New(button.Props{}), input.New(input.Props{}))
		if err = app.Document(antgo.PageProps{}, body).Render(context.Background(), &out); err != nil {
			t.Fatal(err)
		}
		text := out.String()
		name := "--my-brand"
		if prefix == "" {
			name = "-"
		}
		for _, needle := range []string{name + "-switch-track-height:30px;--ant-switch-track-height:var(" + name + "-switch-track-height);", name + "-color-primary:#722ed1;", `data-antgo-css-var="9:theme"`, `.\39 \:theme`} {
			if !strings.Contains(text, needle) {
				t.Fatalf("missing %q", needle)
			}
		}
	}
}
func TestCSSVarInvalidValuesFailBeforeChildren(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	cases := []*theme.CSSVar{{Prefix: option.Null[string]()}, {Prefix: option.Some("x; color:red")}, {Key: "two classes"}, {Key: string([]byte{255})}}
	for _, value := range cases {
		called := false
		child := templ.ComponentFunc(func(context.Context, io.Writer) error { called = true; return nil })
		if _, err = app.Prepare(context.Background(), antgo.PageProps{}, config.Provider(config.Props{Theme: &theme.Config{CSSVar: value}}, child)); err == nil {
			t.Fatal("accepted invalid namespace")
		}
		if called {
			t.Fatal("invalid namespace reached children")
		}
	}
}

func TestComputeValidatesCSSVarBeforeItsTokenShortcut(t *testing.T) {
	for _, prefix := range []option.Value[string]{option.Null[string](), option.Some("bad;prefix")} {
		if _, err := theme.Compute(theme.Config{CSSVar: &theme.CSSVar{Prefix: prefix}}); err == nil {
			t.Fatal("Compute ignored invalid CSSVar")
		}
	}
}

func TestClassPrefixDerivesSafelyEscapedVariableNames(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, prefix := range []string{"a:b", "custom.prefix", "</style><x>"} {
		page, err := app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{PrefixCls: prefix}}, switcher.New(switcher.Props{}))
		if err != nil {
			t.Fatal(err)
		}
		var head bytes.Buffer
		if err = page.Head().Render(context.Background(), &head); err != nil {
			t.Fatal(err)
		}
		if strings.Contains(head.String(), "</style><x>") {
			t.Fatal("class prefix escaped into style markup")
		}
		if prefix == "a:b" && !strings.Contains(head.String(), `--a\:b-color-primary`) {
			t.Fatal("class prefix did not derive a usable escaped CSS name")
		}
	}
}
