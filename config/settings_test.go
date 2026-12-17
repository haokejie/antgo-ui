package config_test

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"regexp"
	"strings"
	"sync"
	"testing"
)

func tag(t *testing.T, html, id string) string {
	t.Helper()
	found := regexp.MustCompile(`<[^>]+\bid="` + regexp.QuoteMeta(id) + `"[^>]*>`).FindString(html)
	if found == "" {
		t.Fatalf("missing tag %s", id)
	}
	return found
}
func TestCommonSettingsInheritanceExplicitOverridesAndThemeReset(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	custom, err := locale.ZhCN().With(map[string]any{"global": map[string]any{"clear": "清空文本"}})
	if err != nil {
		t.Fatal(err)
	}
	current := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if settings.PrefixCls != "acme" || settings.ComponentSize != config.Large || settings.ComponentDisabled || settings.Direction != config.RTL || settings.Locale.Name() != "zh_CN" {
			return fmt.Errorf("inheritance mismatch: %+v", settings)
		}
		return antgo.Text("settings checked").Render(ctx, w)
	})
	body := config.Provider(config.Props{ID: "parent", PrefixCls: "acme", ComponentSize: config.Large, ComponentDisabled: option.Some(true), Direction: config.RTL, Locale: custom},
		button.New(button.Props{ID: "inherited"}, antgo.Text("disabled")), checkbox.New(checkbox.Props{ID: "disabled-check"}, antgo.Text("disabled")),
		config.Provider(config.Props{ID: "child", ComponentDisabled: option.Some(false)}, current, button.New(button.Props{ID: "enabled", Size: button.Small}, antgo.Text("enabled")), input.New(input.Props{ID: "text", AllowClear: true, DefaultValue: option.Some("text")})),
		config.Provider(config.Props{ID: "reset-theme", Theme: &theme.Config{Inherit: option.Some(false)}}, button.New(button.Props{ID: "still-disabled"}, antgo.Text("disabled"))),
		button.New(button.Props{ID: "local", Disabled: option.Some(false), PrefixCls: "solo"}, antgo.Text("local")),
	)
	var out bytes.Buffer
	if err = app.Document(antgo.PageProps{}, body).Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	html := out.String()
	for _, id := range []string{"inherited", "still-disabled", "disabled-check"} {
		if !strings.Contains(tag(t, html, id), " disabled") {
			t.Fatalf("%s lost inherited disabled", id)
		}
	}
	for _, id := range []string{"enabled", "text", "local"} {
		if strings.Contains(tag(t, html, id), " disabled") {
			t.Fatalf("%s explicit enable lost", id)
		}
	}
	buttonRoot := tag(t, html, "enabled")
	if !strings.Contains(buttonRoot, "acme-btn-sm") || !strings.Contains(buttonRoot, "acme-btn-rtl") || !strings.Contains(tag(t, html, "local"), `class="solo`) {
		t.Fatal("prefix/size/direction lost")
	}
	if strings.Contains(buttonRoot, ` dir=`) || strings.Contains(buttonRoot, ` lang=`) {
		t.Fatal("Button must inherit the host direction and language")
	}
	if !strings.Contains(html, `aria-label="清空文本"`) {
		t.Fatal("configured clear locale not used")
	}
	inputRoot := tag(t, html, "text-root")
	if strings.Contains(inputRoot, ` lang=`) || strings.Contains(inputRoot, ` dir=`) || !strings.Contains(inputRoot, `data-antgo-input-direction="rtl"`) {
		t.Fatal("Input must inherit DOM language and use the configured RTL style marker")
	}
}
func TestReusableComponentDescriptionsDoNotLeakRootSettings(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	shared := antgo.Group(button.New(button.Props{}, antgo.Text("shared")), input.New(input.Props{AllowClear: true, DefaultValue: option.Some("text")}), checkbox.New(checkbox.Props{}, antgo.Text("check")))
	var wg sync.WaitGroup
	for i := range 12 {
		wg.Go(func() {
			prefix := fmt.Sprintf("tenant%d", i)
			var out bytes.Buffer
			err := app.Document(antgo.PageProps{Config: config.Props{PrefixCls: prefix, Locale: locale.EnUS()}}, shared).Render(context.Background(), &out)
			if err != nil {
				t.Error(err)
				return
			}
			if !strings.Contains(out.String(), `class="`+prefix+`-btn`) || !strings.Contains(out.String(), `class="`+prefix+`-input`) {
				t.Error("root configuration leaked")
			}
		})
	}
	wg.Wait()
}
func TestInvalidSettingsFailBeforeWritingDocument(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	cases := []config.Props{{DividerVariant: "filled"}, {StepsVariant: config.Borderless}, {TimelineVariant: config.Underlined}, {PrefixCls: "bad space"}, {ComponentSize: "giant"}, {Direction: "up"}, {ComponentDisabled: option.Null[bool]()}}
	for _, props := range cases {
		var out bytes.Buffer
		err = app.Document(antgo.PageProps{}, config.Provider(props, antgo.Text("must not render"))).Render(context.Background(), &out)
		if err == nil || out.Len() != 0 {
			t.Fatalf("invalid settings produced output: %+v %v", props, err)
		}
	}
	for _, component := range []templ.Component{button.New(button.Props{Disabled: option.Null[bool]()}), input.New(input.Props{Disabled: option.Null[bool]()}), checkbox.New(checkbox.Props{Disabled: option.Null[bool]()})} {
		var out bytes.Buffer
		if err = app.Document(antgo.PageProps{}, component).Render(context.Background(), &out); err == nil || out.Len() != 0 {
			t.Fatal("null disabled accepted")
		}
	}
}

func TestClassTokenPrefixesSupportUnicodeAndRejectInvalidEncoding(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, prefix := range []string{"界面", "-custom", "3ui", "a:b"} {
		var out bytes.Buffer
		err = app.Document(antgo.PageProps{Config: config.Props{PrefixCls: prefix}}, button.New(button.Props{}, antgo.Text("button"))).Render(context.Background(), &out)
		if err != nil {
			t.Fatalf("valid class token %q: %v", prefix, err)
		}
	}
	for _, prefix := range []string{"bad space", "bad\n", string([]byte{0xff}), "bad\x00", "bad\u0085"} {
		var out bytes.Buffer
		err = app.Document(antgo.PageProps{Config: config.Props{PrefixCls: prefix}}, antgo.Text("body")).Render(context.Background(), &out)
		if err == nil || out.Len() != 0 {
			t.Fatalf("invalid prefix accepted %q", prefix)
		}
	}
}

func TestComponentVariantFallbackAndAnchorTabIndex(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	root := config.Props{Variant: config.Filled, DividerVariant: "dotted"}
	body := antgo.Group(
		button.New(button.Props{ID: "link", Href: "/next", Attrs: templ.Attributes{"tabindex": -1}}, antgo.Text("next")),
		alert.New(alert.Props{ID: "notice", Title: content.Text("saved")}),
		divider.New(divider.Props{ID: "line"}),
		config.Provider(config.Props{Button: &config.ButtonConfig{Variant: button.DashedVariant}},
			button.New(button.Props{ID: "dashed"}, antgo.Text("save")),
			button.New(button.Props{ID: "local", Variant: button.Outlined}, antgo.Text("cancel"))),
	)
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: root}, body)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	for id, parts := range map[string][]string{
		"link":   {`tabindex="-1"`, `data-antgo-link-tabindex="-1"`, "ant-btn-variant-filled"},
		"notice": {"ant-alert-filled"}, "line": {"ant-divider-dotted"},
		"dashed": {"ant-btn-variant-dashed"}, "local": {"ant-btn-variant-outlined"},
	} {
		actual := tag(t, out.String(), id)
		for _, part := range parts {
			if !strings.Contains(actual, part) {
				t.Errorf("%s missing %q: %s", id, part, actual)
			}
		}
	}
}
