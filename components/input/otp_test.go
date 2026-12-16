package input_test

import (
	"bytes"
	"context"
	"encoding/json"
	"html"
	"math"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func prepareOTP(t *testing.T, settings config.Props, body templ.Component) (string, protocol.InputOTP, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", protocol.InputOTP{}, err
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: settings}, body)
	if err != nil {
		return "", protocol.InputOTP{}, err
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		return "", protocol.InputOTP{}, err
	}
	text := out.String()
	match := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(text)
	if len(match) != 2 {
		t.Fatal("OTP descriptor missing", text)
	}
	var wire protocol.InputOTP
	err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire)
	return text, wire, err
}
func TestOTPDisplayDefaultAndControlledValueHaveDistinctSSRRoles(t *testing.T) {
	calls := []int{}
	body, wire, err := prepareOTP(t, config.Props{}, input.OTP(input.OTPProps{ID: "otp", Length: option.Some(2.5), DefaultValue: option.Some("ab12"), Value: option.Some("ZZ"), Formatter: expr.Upper(expr.Value()), Separator: func(index int) content.Node { calls = append(calls, index); return content.Number(0) }}))
	if err != nil || wire.Length != 2.5 || !wire.Controlled || wire.Value != "ZZ" || len(wire.CellIDs) != 2 || strings.Count(body, `role="presentation"`) != 2 || strings.Count(body, `data-antgo-semantic-part="separator"`) != 2 || !strings.Contains(body, `value="A"`) || !strings.Contains(body, `value="B"`) || strings.Contains(body, `value="Z"`) || len(calls) != 2 || calls[0] != 0 || calls[1] != 1 {
		t.Fatal(err, body, wire, calls)
	}
}
func TestOTPIndependentDefaultsAndResolvedOnlySemanticProps(t *testing.T) {
	attrs := templ.Attributes{"data-probe": "original"}
	calls := 0
	component := input.OTP(input.OTPProps{ID: "otp", Attrs: attrs, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.OTPProps)
		calls++
		if p.Size != "" || p.Disabled.IsSet() || p.Length.Or(0) != 6 || p.Variant == "" || p.Attrs["data-probe"] != "original" {
			t.Fatal(p)
		}
		p.Attrs["data-probe"] = "mutated"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "group-only"}}
	}})
	for range 2 {
		body, wire, err := prepareOTP(t, config.Props{Variant: config.Underlined, Input: &config.InputConfig{Config: semantic.Config{Class: "field-only"}, Variant: config.Borderless}, OTP: &config.OTPConfig{Variant: config.Filled}}, component)
		if err != nil || wire.Variant != "filled" || !strings.Contains(body, "group-only") || strings.Contains(body, "mutated") || attrs["data-probe"] != "original" {
			t.Fatal(err, body, wire, attrs)
		}
	}
	if calls != 8 {
		t.Fatal("four finite variants per immutable render", calls)
	}
}
func TestOTPInnerInputsRetainProviderClearButExplicitUndefinedAutocomplete(t *testing.T) {
	body, _, err := prepareOTP(t, config.Props{Input: &config.InputConfig{AllowClear: true, AutoComplete: option.Some("provider-only")}}, input.OTP(input.OTPProps{ID: "otp", DefaultValue: option.Some("123456")}))
	if err != nil || strings.Count(body, `data-antgo-part="input-clear-icon"`) != 6 || strings.Contains(body, `autocomplete=`) || strings.Contains(body, `maxlength="1"`) || strings.Count(body, `size="1"`) != 6 {
		t.Fatal(err, body)
	}
}
func TestOTPHasOneNamedFormValueAndSuppressesChildFeedback(t *testing.T) {
	type fields struct {
		Code string `json:"code"`
	}
	ref := form.NewRef[fields]("otp-form", option.Some(fields{Code: "123456"}))
	group := form.New(form.Props[fields]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("code"), HasFeedback: option.Some(true)}, input.OTP(input.OTPProps{ID: "otp"})))
	body, _, err := prepareOTP(t, config.Props{}, group)
	if err != nil || strings.Count(body, `data-antgo-field-control=`) != 1 || strings.Contains(body, `data-antgo-part="form-feedback"`) {
		t.Fatal(err, body)
	}
}
func TestOTPLengthAndFormatterErrorsDoNotBecomeDefaults(t *testing.T) {
	for _, n := range []float64{0, -1, 1.5, 6.7} {
		_, wire, err := prepareOTP(t, config.Props{}, input.OTP(input.OTPProps{Length: option.Some(n)}))
		if err != nil || wire.Length != n || len(wire.CellIDs) != int(math.Max(0, math.Floor(n))) {
			t.Fatal(n, err, wire)
		}
	}
	for _, p := range []input.OTPProps{{Length: option.Null[float64]()}, {Length: option.Some(math.Inf(1))}, {Formatter: expr.Literal(1)}, {Mask: 1}} {
		if _, _, err := prepareOTP(t, config.Props{}, input.OTP(p)); err == nil {
			t.Fatal("invalid declaration accepted", p)
		}
	}
}

func TestOTPOverriddenRoleNullValueAndExplicitType(t *testing.T) {
	body, wire, err := prepareOTP(t, config.Props{}, input.OTP(input.OTPProps{ID: "otp", Value: option.Null[string](), Attrs: templ.Attributes{"role": "application"}, Type: option.Some("number"), Mask: true}))
	if err != nil || !wire.Controlled || !wire.ValueNull || !strings.Contains(body, `role="group"`) || strings.Contains(body, `role="application"`) || strings.Count(body, `type="number"`) != 6 {
		t.Fatal(err, body, wire)
	}
}

func TestOTPStringMaskDoesNotSerializeNullWarningsInProduction(t *testing.T) {
	for _, mask := range []string{"ab", "🔒"} {
		_, wire, err := prepareOTP(t, config.Props{}, input.OTP(input.OTPProps{Mask: mask}))
		if err != nil || !wire.Mask || wire.MaskText != mask || wire.Warnings == nil {
			t.Fatal(mask, err, wire)
		}
	}
}
