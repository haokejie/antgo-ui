package rate

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"math"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func renderRate(t *testing.T, node templ.Component) (string, protocol.RateConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", protocol.RateConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
	if err != nil {
		return "", protocol.RateConfig{}, err
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", protocol.RateConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="rate"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Rate descriptor")
	}
	wire, err := protocol.Decode[protocol.RateConfig]("RateConfig", []byte(html.UnescapeString(match[1])))
	return body.String(), wire, err
}
func TestCharacterOwnersAndLazyOrigin(t *testing.T) {
	var owners []Role
	calls := 0
	character := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role, ok := CharacterRole(ctx)
		if !ok {
			t.Fatal("missing character owner")
		}
		owners = append(owners, role)
		_, err := io.WriteString(w, "character")
		return err
	}))
	component := New(Props{Count: option.Some(2), Disabled: option.Some(true), Value: option.Some(1.5), Character: CharacterFunc(func(info CharacterInfo) content.Node {
		calls++
		number, err := info.Value.Float64()
		if err != nil || number != 1.5 || info.PrefixCls != "ant-rate-star" || info.Count != 2 || !info.Disabled || info.Focused {
			t.Fatal("incorrect character props", info, err)
		}
		return character
	})})
	output, _, err := renderRate(t, component)
	if err != nil {
		t.Fatal(err)
	}
	if calls != 2 || strings.Count(output, "character") != 4 || !reflect.DeepEqual(owners, []Role{{0, "first"}, {0, "second"}, {1, "first"}, {1, "second"}}) {
		t.Fatal("character must be called per star and rendered per real half", calls, owners)
	}
	owners = nil
	calls = 0
	replacements := 0
	_, _, err = renderRate(t, New(Props{Count: option.Some(2), Disabled: option.Some(true), Character: CharacterFunc(func(CharacterInfo) content.Node { calls++; return character }), CharacterRender: func(content.Node, CharacterInfo) content.Node { replacements++; return content.Text("replacement") }, Tooltips: []any{"ignored"}}))
	if err != nil || calls != 2 || replacements != 2 || len(owners) != 0 {
		t.Fatal("discarded Origin must not execute its Go view", err, calls, replacements, owners)
	}
}
func TestGoCallbacksRejectInteractiveSourcesBeforeExecution(t *testing.T) {
	calls := 0
	fn := CharacterFunc(func(CharacterInfo) content.Node { calls++; return content.Text("X") })
	model := state.New("rate-model", 1.0)
	disabled := state.New("rate-disabled", true)
	for _, props := range []Props{{Character: fn}, {Disabled: option.Some(true), Bind: state.Bind(model), Character: fn}, {Disabled: option.Some(true), DisabledWhen: state.Truth(disabled), Character: fn}, {CharacterRender: func(origin content.Node, _ CharacterInfo) content.Node { calls++; return origin }}} {
		_, _, err := renderRate(t, New(props))
		if err == nil || !strings.Contains(err.Error(), "Go character callbacks") {
			t.Fatal("unsupported callback was silently frozen", err)
		}
	}
	if calls != 0 {
		t.Fatal("rejected callbacks executed", calls)
	}
}
func TestValuePresenceDefaultZeroAndTooltipSnapshot(t *testing.T) {
	for _, tc := range []struct {
		props      Props
		kind, def  string
		controlled bool
	}{{Props{}, "undefined", "0", false}, {Props{DefaultValue: option.Some(math.Copysign(0, -1))}, "undefined", "0", false}, {Props{Value: option.Some(math.Copysign(0, -1)), DefaultValue: option.Some(4.0)}, "number", "4", true}, {Props{Value: option.Null[float64]()}, "null", "0", true}} {
		output, wire, err := renderRate(t, New(tc.props))
		if err != nil || wire.Value.Kind != tc.kind || wire.DefaultValue.Number == nil || *wire.DefaultValue.Number != tc.def || wire.Controlled != tc.controlled {
			t.Fatal("nullish/controlled/default contract changed", wire.Value, wire.DefaultValue, err)
		}
		if tc.kind == "number" && (wire.Value.Number == nil || *wire.Value.Number != "-0") {
			t.Fatal("controlled negative zero lost")
		}
		if strings.Contains(output, "--templ-css-class-unknown-type") {
			t.Fatal("default stars forwarded an absent class")
		}
	}
	tips := []any{Tooltip{Title: content.Text("original"), DefaultOpen: option.Some(true), MouseEnterDelay: option.Some(0.0)}}
	component := New(Props{Count: option.Some(1), Tooltips: tips})
	tips[0] = "mutated"
	output, _, err := renderRate(t, component)
	if err != nil || !strings.Contains(output, "original") || strings.Contains(output, "mutated") {
		t.Fatal("tooltip declaration was not captured", err)
	}
	_, empty, err := renderRate(t, New(Props{Count: option.Some(0), Tooltips: []any{}}))
	if err != nil || empty.Count != 0 {
		t.Fatal("empty count was defaulted", err)
	}
}
func TestProviderAndFormKeepActualNumericSource(t *testing.T) {
	type values struct {
		Score *float64 `json:"score,omitempty"`
	}
	source := form.NewRef("rate-form", option.Some(values{}))
	ref := NewRef("rate-form-score")
	output, wire, err := renderRate(t, config.Provider(config.Props{ComponentDisabled: option.Some(true), Rate: &semantic.Config{Class: "provided-rate", Style: semantic.Style{"font-size": "24px"}}}, form.New(form.Props[values]{Ref: source}, form.Item(form.ItemProps{Name: state.Path("score")}, New(Props{Ref: ref, Disabled: option.Some(false)})))))
	if err != nil || wire.Binding == nil || wire.ValueCodec.Nullable == nil || !*wire.ValueCodec.Nullable || wire.Value.Kind != "undefined" || wire.Controlled || wire.Disabled || !strings.Contains(output, "provided-rate") || !strings.Contains(output, `id="rate-form-score"`) {
		t.Fatal("Form source presence or explicit disabled override changed", err, wire.Value, wire.ValueCodec)
	}
	_, _, err = renderRate(t, config.Provider(config.Props{Rate: &semantic.Config{ClassNames: semantic.ClassNames{"root": "unsupported"}}}, New(Props{})))
	if err == nil {
		t.Fatal("unsupported Provider semantic API accepted")
	}
}

func TestInteractiveRendererProjectsTheRequestedCharacterState(t *testing.T) {
	score := state.New("custom-score", 1.5)
	var seen []CharacterInfo
	props := Props{
		Ref: NewRef("live"), Bind: state.Bind(score), Count: option.Some(3), AllowHalf: true,
		Character: CharacterFunc(func(info CharacterInfo) content.Node { seen = append(seen, info); return content.Text("X") }),
		CharacterRender: func(origin content.Node, info CharacterInfo) content.Node {
			if info.Index == 2 {
				return content.Text("plain")
			}
			return origin
		},
	}
	renderer, err := NewRenderer("/rate/refresh", props, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, wire, err := renderRate(t, renderer.Rate())
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, "data-antgo-rate-rendered") || len(seen) != 3 || wire.Renderer == nil || wire.Renderer.Bank != "live-render" || wire.Renderer.Version != "v1" || wire.Renderer.Binding.Kind != "query" || !strings.Contains(body, `data-antgo-region="live-render"`) {
		t.Fatalf("bad character source: %d %#v", len(seen), wire.Renderer)
	}
	v := 2.5
	frame := renderer.source
	frame.request = &rendererRequest{Version: "v1", Value: &v, Focused: true, Disabled: true}
	seen = nil
	body, wire, err = renderRate(t, newRate(props, &frame))
	if err != nil {
		t.Fatal(err)
	}
	if len(seen) != 3 || !wire.Renderer.Focused || !wire.Renderer.Disabled || !strings.Contains(body, "plain") || !strings.Contains(body, `data-antgo-rate-rendered="true"`) {
		t.Fatal("missing updated renderer state")
	}
	for i, info := range seen {
		n, err := info.Value.Float64()
		if err != nil || n != v || !info.Focused || !info.Disabled || info.Index != i || !info.AllowHalf {
			t.Fatalf("wrong character state %d: %#v", i, info)
		}
	}
}
func TestInteractiveRendererRejectsInvalidSourcesBeforeRendering(t *testing.T) {
	p := Props{Ref: NewRef("stars"), Character: CharacterFunc(func(CharacterInfo) content.Node { t.Fatal("rejected renderer invoked"); return content.Node{} })}
	for _, tc := range []struct {
		props   Props
		version string
	}{
		{Props{}, "v1"}, {Props{Ref: p.Ref}, "v1"}, {p, ""}, {p, strings.Repeat("x", 513)},
	} {
		if _, err := NewRenderer("/stars", tc.props, RendererConfig{Version: tc.version}); err == nil {
			t.Fatal("invalid renderer accepted")
		}
	}
}
