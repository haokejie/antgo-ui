package switcher_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"strings"
	"testing"
)

func page(t *testing.T, props antgo.PageProps, body templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	p, err := app.Prepare(context.Background(), props, body)
	if err != nil {
		return "", "", err
	}
	var output, head bytes.Buffer
	if err = p.Body().Render(context.Background(), &output); err != nil {
		return "", "", err
	}
	err = p.Head().Render(context.Background(), &head)
	return output.String(), head.String(), err
}
func TestAliasPrecedenceAndControlledDefaults(t *testing.T) {
	for _, p := range []switcher.Props{
		{Checked: option.Some(false), Value: option.Some(true), DefaultChecked: option.Some(true)},
		{DefaultChecked: option.Some(false), DefaultValue: option.Some(true)},
		{Value: option.Some(false), DefaultValue: option.Some(true)},
	} {
		body, _, err := page(t, antgo.PageProps{}, switcher.New(p))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(body, `aria-checked="false"`) {
			t.Fatal(body)
		}
	}
}
func TestConfigurationSlotsAndNonceAreSSRVisible(t *testing.T) {
	body, head, err := page(t, antgo.PageProps{Nonce: "test-nonce", Config: config.Props{ComponentDisabled: option.Some(true), ComponentSize: config.Small, Switch: &semantic.Config{Class: "provider", Style: semantic.Style{"outline-offset": "3px"}, Styles: semantic.Styles{"root": {"outline-offset": "2px"}}}}}, switcher.New(switcher.Props{ID: "sample", Disabled: option.Some(false), Class: "local", Styles: semantic.Styles{"root": {"outline-offset": "4px"}}, Style: semantic.Style{"outline-offset": "5px", "--example": `"</style><script>"`}, CheckedChildren: antgo.Text("开"), UncheckedChildren: antgo.Text("关")}))
	if err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{`provider local`, `data-antgo-small="true"`, `data-antgo-semantic-part="indicator"`, `>开<`, `>关<`} {
		if !strings.Contains(body, part) {
			t.Fatalf("missing %s: %s", part, body)
		}
	}
	if strings.Contains(body, ` style=`) || strings.Contains(body, ` disabled`) {
		t.Fatal(body)
	}
	for _, part := range []string{`data-antgo-component-style="sample" nonce="test-nonce"`, `outline-offset:5px;`, `\3c /style>`} {
		if !strings.Contains(head, part) {
			t.Fatalf("missing %s: %s", part, head)
		}
	}
	if strings.Contains(head, `<script>`) {
		t.Fatal("style escaped into script")
	}
}
func TestLoadingAndBooleanFormOwnership(t *testing.T) {
	type values struct {
		Enabled bool `json:"enabled"`
	}
	body, _, err := page(t, antgo.PageProps{}, form.New(form.Props[values]{ID: "settings", InitialValues: option.Some(values{true})}, form.Item(form.ItemProps{Name: form.Path("enabled"), Label: "启用"}, switcher.New(switcher.Props{Loading: true, Disabled: option.Some(false)}))))
	if err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{`aria-checked="true" disabled`, `data-antgo-field-control=`, `data-antgo-part="switch-loading"`, `aria-labelledby=`} {
		if !strings.Contains(body, part) {
			t.Fatalf("missing %s: %s", part, body)
		}
	}
	_, _, err = page(t, antgo.PageProps{}, form.New(form.Props[values]{ID: "settings"}, form.Item(form.ItemProps{Name: form.Path("enabled")}, switcher.New(switcher.Props{Checked: option.Some(false)}))))
	if err == nil {
		t.Fatal("Form ownership accepted explicit Checked")
	}
}
func TestResolverReceivesResolvedPropsAndBothContentNodes(t *testing.T) {
	bound := state.New("enabled", false)
	seenChecked, seenDisabled := map[bool]bool{}, map[bool]bool{}
	_, _, err := page(t, antgo.PageProps{Config: config.Props{ComponentSize: config.Small}}, switcher.New(switcher.Props{Bind: state.Bind(bound), DisabledWhen: state.Truth(state.New("conditional-disabled", false)), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(switcher.Props)
		seenChecked[p.Checked.Or(false)] = true
		seenDisabled[p.Disabled.Or(false)] = true
		if p.Size != switcher.Small || !p.Disabled.IsSet() || !p.Checked.IsSet() {
			t.Error("missing resolved state")
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"content": "content"}}
	}}))
	if err != nil {
		t.Fatal(err)
	}
	if len(seenChecked) != 2 || len(seenDisabled) != 2 {
		t.Fatal("missing reachable interactive state")
	}
}
func TestInvalidPropsAndSemanticDeclarationsFailBeforeOutput(t *testing.T) {
	for _, props := range []switcher.Props{
		{Size: "large"}, {Checked: option.Null[bool]()}, {Attrs: templ.Attributes{"onclick": "bad()"}}, {Attrs: templ.Attributes{"style": "color:red"}},
		{Bind: state.Bind(state.New("b", false)), Value: option.Some(false)},
		{ClassNames: semantic.ClassNames{"unknown": "part"}},
		{Styles: semantic.Styles{"root": {"background": "red; color:blue"}}},
		{Style: semantic.Style{"color:red": "blue"}},
		{ID: "a", Ref: switcher.NewRef("b")},
	} {
		if _, _, err := page(t, antgo.PageProps{}, switcher.New(props)); err == nil {
			t.Fatalf("accepted %#v", props)
		}
	}
	if _, _, err := page(t, antgo.PageProps{}, switcher.New(switcher.Props{}, antgo.Text("ordinary child"))); err == nil {
		t.Fatal("accepted ordinary children")
	}
	if _, err := event.Do[switcher.Change]((switcher.Ref{}).Focus()).JSON(context.Background()); err == nil {
		t.Fatal("accepted zero Ref")
	}
}

func TestInvalidProviderSemanticsFailBeforeChildrenEvenWithoutSwitch(t *testing.T) {
	for _, settings := range []*semantic.Config{
		{ClassNames: semantic.ClassNames{"unknown": "bad"}},
		{Styles: semantic.Styles{"root": {"color": "red;display:none"}}},
		{Style: semantic.Style{"color:red": "blue"}},
	} {
		called := 0
		child := templ.ComponentFunc(func(context.Context, io.Writer) error { called++; return nil })
		if _, _, err := page(t, antgo.PageProps{Config: config.Props{Switch: settings}}, child); err == nil {
			t.Fatal("accepted invalid root defaults")
		}
		if _, _, err := page(t, antgo.PageProps{}, config.Provider(config.Props{ID: "bad", Switch: settings}, child)); err == nil {
			t.Fatal("accepted invalid provider defaults")
		}
		if called != 0 {
			t.Fatal("invalid configuration reached business children")
		}
	}
}
func TestCurrentSwitchConfigurationDoesNotExposeMutableSnapshot(t *testing.T) {
	_, _, err := page(t, antgo.PageProps{Config: config.Props{Switch: &semantic.Config{ClassNames: semantic.ClassNames{"root": "original"}, Style: semantic.Style{"color": "red"}, Styles: semantic.Styles{"indicator": {"width": "20px"}}}}}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		first, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		first.Switch.ClassNames["root"] = "changed"
		first.Switch.Style["color"] = "blue"
		first.Switch.Styles["indicator"]["width"] = "40px"
		second, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if second.Switch.ClassNames["root"] != "original" || second.Switch.Style["color"] != "red" || second.Switch.Styles["indicator"]["width"] != "20px" {
			t.Fatal("mutable configuration escaped")
		}
		return nil
	}))
	if err != nil {
		t.Fatal(err)
	}
}

func TestResolverNeverObservesUnreachableDisabledProps(t *testing.T) {
	for _, loading := range []bool{false, true} {
		for _, disabled := range []bool{false, true} {
			observed := false
			_, _, err := page(t, antgo.PageProps{}, switcher.New(switcher.Props{Loading: loading, Disabled: option.Some(disabled), ResolveSemantic: func(info semantic.Info) semantic.Slots {
				observed = true
				p := info.Props.(switcher.Props)
				if p.Disabled.Or(false) != (loading || disabled) {
					t.Error("resolver observed impossible merged Disabled")
				}
				return semantic.Slots{}
			}}))
			if err != nil {
				t.Fatal(err)
			}
			if !observed {
				t.Fatal("resolver was not evaluated")
			}
		}
	}
}
