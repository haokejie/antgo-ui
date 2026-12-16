package segmented

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func dynamic(t *testing.T, raw string) value.Value {
	t.Helper()
	var result value.Value
	if err := json.Unmarshal([]byte(raw), &result); err != nil {
		t.Fatal(err)
	}
	return result
}

func TestPrimitiveAndExplicitOptionNormalization(t *testing.T) {
	opts, wire, err := normalizeOptions(Values("", "alpha"))
	if err != nil {
		t.Fatal(err)
	}
	if len(opts) != 2 || opts[0].Label.Kind() != "text" || opts[0].Label.TextValue() != "" || opts[1].Label.TextValue() != "alpha" {
		t.Fatal(opts)
	}
	if title := optionTitle(opts[0]); title == nil || *title != "" {
		t.Fatal(title)
	}
	_, numbers, err := normalizeOptions(Values(0, 1))
	if err != nil {
		t.Fatal(err)
	}
	if equalValue(wire[0].Value, numbers[0].Value) {
		t.Fatal("string and numeric identity collapsed")
	}
	explicit, _, err := normalizeOptions([]Option[string]{{Value: "alpha"}})
	if err != nil {
		t.Fatal(err)
	}
	if explicit[0].Label.IsSet() || optionTitle(explicit[0]) != nil {
		t.Fatal("an absent labelled-option label must not fall back to value", explicit)
	}
	for _, bad := range []value.Value{dynamic(t, `{"kind":"boolean","scalar":true}`), dynamic(t, `{"kind":"null"}`), dynamic(t, `{"kind":"undefined"}`)} {
		if _, _, err := normalizeOptions([]Option[value.Value]{{Value: bad}}); err == nil {
			t.Fatal("invalid option value accepted", bad.Kind())
		}
	}
}

func TestStringIdentityAndNumericZeroUseNativeEquality(t *testing.T) {
	pairs := []struct {
		a, b  string
		equal bool
	}{
		{`{"kind":"number","number":"-0"}`, `{"kind":"number","number":"0"}`, true},
		{`{"kind":"number","number":"NaN"}`, `{"kind":"number","number":"NaN"}`, false},
		{`{"kind":"string","scalar":"\ud800"}`, `{"kind":"string","scalar":"�"}`, false},
		{`{"kind":"string","scalar":"\ud83d\ude00"}`, `{"kind":"string","scalar":"😀"}`, true},
		{`{"kind":"string","scalar":"\u0061\n"}`, `{"kind":"string","scalar":"a\n"}`, true},
	}
	for _, pair := range pairs {
		a, err := scalarValue(dynamic(t, pair.a))
		if err != nil {
			t.Fatal(err)
		}
		b, err := scalarValue(dynamic(t, pair.b))
		if err != nil {
			t.Fatal(err)
		}
		if equalValue(a, b) != pair.equal {
			t.Fatal(pair)
		}
	}
}

func TestInitialSelectionDoesNotConfuseAbsenceWithZeroOrUnknown(t *testing.T) {
	_, options, err := normalizeOptions(Values("first", "last"))
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		props         Props[string]
		propKind, def string
		controlled    bool
	}{
		{Props[string]{}, "undefined", "first", false},
		{Props[string]{DefaultValue: option.Some("last")}, "undefined", "last", false},
		{Props[string]{DefaultValue: option.Null[string]()}, "undefined", "first", false},
		{Props[string]{Value: option.Some("unknown")}, "string", "first", true},
		{Props[string]{Value: option.Null[string]()}, "null", "first", true},
	} {
		selection, err := prepareSelection(context.Background(), tc.props, options)
		if err != nil {
			t.Fatal(err)
		}
		def, err := scalarText(selection.defaultValue)
		if err != nil {
			t.Fatal(err)
		}
		if selection.value.Kind != tc.propKind || def != tc.def || selection.controlled != tc.controlled {
			t.Fatal(tc, selection)
		}
	}
	empty, err := prepareSelection(context.Background(), Props[int]{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if empty.value.Kind != "undefined" || empty.defaultValue.Kind != "undefined" {
		t.Fatal("empty options became numeric zero", empty)
	}
	if _, err := prepareSelection(context.Background(), Props[string]{Value: option.Some("a"), DefaultValue: option.Some("b")}, options); err == nil {
		t.Fatal("multiple owners accepted")
	}
}

func TestIconTruthAndExplicitTitleDoNotUseTextFallback(t *testing.T) {
	for _, tc := range []struct {
		item  Option[string]
		title *string
	}{
		{Option[string]{Label: content.Number(0)}, ptr("0")},
		{Option[string]{Label: content.Bool(false)}, ptr("false")},
		{Option[string]{Label: content.Text("label"), Icon: content.Number(0)}, ptr("label")},
		{Option[string]{Label: content.Text("label"), Icon: content.Bool(true)}, nil},
		{Option[string]{Label: content.Text("label"), Title: option.Null[string]()}, nil},
		{Option[string]{Label: content.Text("label"), Title: option.Some("")}, ptr("")},
	} {
		if got := optionTitle(tc.item); !reflect.DeepEqual(got, tc.title) {
			t.Fatal(tc, got)
		}
	}
}
func ptr(s string) *string { return &s }

func prepare(t *testing.T, options antgo.Options, child templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(options)
	if err != nil {
		return "", "", err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, child)
	if err != nil {
		return "", "", err
	}
	var body, head bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", "", err
	}
	err = page.Head().Render(t.Context(), &head)
	return body.String(), head.String(), err
}
func descriptor(t *testing.T, body string) protocol.SegmentedConfig {
	t.Helper()
	matches := regexp.MustCompile(`data-antgo-component="segmented"[^>]*data-antgo-props="([^"]+)"`).FindStringSubmatch(body)
	if len(matches) != 2 {
		t.Fatal(body)
	}
	result, err := protocol.Decode[protocol.SegmentedConfig]("SegmentedConfig", []byte(html.UnescapeString(matches[1])))
	if err != nil {
		t.Fatal(err)
	}
	return result
}

func TestSSROnceContentAndTooltipUseTheActualLabel(t *testing.T) {
	calls := map[string]int{}
	node := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls[name]++
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	body, _, err := prepare(t, antgo.Options{}, New(Props[string]{ID: "once", Options: []Option[string]{{Value: "a", Label: node("label"), Icon: node("icon"), Tooltip: tooltip.Props{Title: node("tip")}}}}))
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"label", "icon", "tip"} {
		if calls[name] != 1 {
			t.Fatal(calls)
		}
	}
	if strings.Contains(body, ` value=`) || !strings.Contains(body, `<label `) || !strings.Contains(body, `data-antgo-tooltip-trigger="once-tooltip-0"`) {
		t.Fatal(body)
	}
	if strings.Contains(body, `</span> <span`) || strings.Contains(body, `> <input`) || strings.Contains(body, `> <div class="ant-segmented-item-label`) {
		t.Fatal("generated separator whitespace", body)
	}
	if strings.Contains(body, `ant-segmented-thumb`) {
		t.Fatal("SSR must not create motion thumb", body)
	}
	failure := errors.New("segmented label failure")
	_, _, err = prepare(t, antgo.Options{}, New(Props[string]{Options: []Option[string]{{Value: "a", Label: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return failure }))}}}))
	if !errors.Is(err, failure) {
		t.Fatal(err)
	}
}

func TestSSRProviderDisabledIsIgnoredAndRawSemanticPropsAreKept(t *testing.T) {
	var seen Props[string]
	component := New(Props[string]{
		ID:      "raw",
		Options: []Option[string]{{Value: "first", Label: content.Text("First"), Disabled: true}, {Value: "second", Label: content.Text("Second")}},
		ResolveSemantic: func(info semantic.Info) semantic.Slots {
			seen = info.Props.(Props[string])
			return semantic.Slots{Styles: semantic.Styles{"item": {"color": "purple"}}}
		},
	})
	body, head, err := prepare(t, antgo.Options{}, config.Provider(config.Props{ComponentDisabled: option.Some(true), ComponentSize: config.Large, Segmented: &semantic.Config{Class: "provider"}}, component))
	if err != nil {
		t.Fatal(err)
	}
	wire := descriptor(t, body)
	if wire.Disabled || seen.Disabled.IsSet() || seen.Size != "" || seen.Shape != Default || seen.Value.IsSet() {
		t.Fatal(wire, seen)
	}
	if !strings.Contains(body, "ant-segmented-lg") || !strings.Contains(body, "provider") || !strings.Contains(head, "purple") {
		t.Fatal(body, head)
	}
	inputs := regexp.MustCompile(`<input\b[^>]*>`).FindAllString(body, -1)
	if len(inputs) != 2 || !strings.Contains(inputs[0], " checked") || !strings.Contains(inputs[0], " disabled") || strings.Contains(inputs[1], " disabled") {
		t.Fatal(inputs)
	}
}

func TestNamesTabIndexAndUnknownValueKeepNativePresence(t *testing.T) {
	for _, tc := range []struct {
		name       option.Value[string]
		attrs      templ.Attributes
		wantName   *string
		defaultTab bool
	}{
		{option.Value[string]{}, nil, ptr("names-name"), true},
		{option.Some(""), templ.Attributes{"tabIndex": -1}, ptr(""), false},
		{option.Null[string](), nil, nil, true},
	} {
		body, _, err := prepare(t, antgo.Options{}, New(Props[string]{ID: "names", Name: tc.name, Attrs: tc.attrs, Options: Values("a", "b"), Value: option.Some("unknown")}))
		if err != nil {
			t.Fatal(err)
		}
		wire := descriptor(t, body)
		if !reflect.DeepEqual(wire.Name, tc.wantName) {
			t.Fatal(wire.Name, tc.wantName)
		}
		if strings.Contains(body, ` checked`) {
			t.Fatal("unknown value auto-selected first", body)
		}
		flag := `data-antgo-segmented-default-tabindex="false"`
		if tc.defaultTab {
			flag = `data-antgo-segmented-default-tabindex="true"`
		}
		if !strings.Contains(body, flag) {
			t.Fatal(body)
		}
		for _, input := range regexp.MustCompile(`<input\b[^>]*>`).FindAllString(body, -1) {
			if tc.wantName == nil && strings.Contains(input, " name=") || tc.wantName != nil && !strings.Contains(input, `name="`+html.EscapeString(*tc.wantName)+`"`) {
				t.Fatal(input)
			}
		}
	}
}

func TestFormNullableActualSourceCodecAndConsumerChangeCodecRemainDistinct(t *testing.T) {
	for _, present := range []bool{false, true} {
		initial := map[string]*value.Value{}
		if present {
			initial["city"] = nil
		}
		ref := form.NewRef("seg-form", option.Some(initial))
		first := dynamic(t, `{"kind":"string","scalar":"a"}`)
		component := form.New(form.Props[map[string]*value.Value]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("city")}, New(Props[value.Value]{ID: "city", Options: []Option[value.Value]{{Value: first, Label: content.Text("A")}}})))
		body, _, err := prepare(t, antgo.Options{}, component)
		if err != nil {
			t.Fatal(err)
		}
		wire := descriptor(t, body)
		if wire.Binding == nil || wire.ValueCodec.Nullable == nil || !*wire.ValueCodec.Nullable || wire.ChangeCodec.Nullable != nil && *wire.ChangeCodec.Nullable {
			t.Fatal(wire)
		}
		want := "undefined"
		if present {
			want = "null"
		}
		if wire.Value.Kind != want {
			t.Fatal(want, wire)
		}
		if strings.Contains(body, " checked") != !present {
			t.Fatal("missing uses first default; explicit null has no selection", body)
		}
	}
}

func TestNewSnapshotsOptionsStyleAndTooltipData(t *testing.T) {
	opts := Values("first", "second")
	styles := semantic.Styles{"label": {"color": "red"}}
	component := New(Props[string]{ID: "snapshot", Options: opts, Styles: styles})
	opts[0].Value = "changed"
	styles["label"]["color"] = "blue"
	body, head, err := prepare(t, antgo.Options{}, component)
	if err != nil {
		t.Fatal(err)
	}
	wire := descriptor(t, body)
	got, err := scalarText(wire.DefaultValue)
	if err != nil || got != "first" || !strings.Contains(head, "red") {
		t.Fatal(wire, head, err)
	}
	bad := []templ.Component{New(Props[bool]{Options: Values(true)}), New(Props[string]{Options: []Option[string]{{Value: "a", Tooltip: func() {}}}}), New(Props[string]{ID: "a", Ref: NewRef("b")}), New(Props[string]{Shape: "triangle"}), New(Props[string]{Vertical: option.Null[bool]()}), New(Props[string]{Styles: semantic.Styles{"unknown": {"color": "red"}}})}
	for _, component := range bad {
		if _, _, err := prepare(t, antgo.Options{}, component); err == nil {
			t.Fatal("invalid contract accepted")
		}
	}
}

func TestDisabledConditionIsResolvedForSSROnlyThroughItsExplicitBinding(t *testing.T) {
	model := state.New("disabled", true)
	body, _, err := prepare(t, antgo.Options{}, New(Props[string]{ID: "conditional", Options: Values("a", "b"), DisabledWhen: state.Truth(model)}))
	if err != nil {
		t.Fatal(err)
	}
	wire := descriptor(t, body)
	if wire.Disabled || wire.DisabledWhen == nil || !strings.Contains(body, `ant-segmented-disabled`) || strings.Contains(body, `tabindex="0"`) {
		t.Fatal(wire, body)
	}
	inputs := regexp.MustCompile(`<input\b[^>]*>`).FindAllString(body, -1)
	if len(inputs) != 2 || !strings.Contains(inputs[0], " disabled") || !strings.Contains(inputs[1], " disabled") {
		t.Fatal(inputs)
	}
}
