package input_test

import (
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func countField(name string) expr.Expression { return expr.Get(expr.Value(), expr.Literal(name)) }

func TestCountSSRContractsAndConstructorSnapshot(t *testing.T) {
	cases := []struct {
		name      string
		count     *input.CountConfig
		legacy    any
		max       option.Value[int]
		text      string
		show, out bool
	}{
		{"utf16", nil, true, option.Some(5), "4 / 5", true, false},
		{"max-zero-shadows-native", &input.CountConfig{Max: option.Some(0.0)}, true, option.Some(3), "4", true, false},
		{"negative-warns-without-denominator", &input.CountConfig{Max: option.Some(-1.0)}, true, option.Value[int]{}, "4", true, true},
		{"count-max-has-priority", &input.CountConfig{Max: option.Some(2.5)}, true, option.Some(9), "4 / 2.5", true, true},
		{"null-falls-back-to-native", &input.CountConfig{Max: option.Null[float64]()}, true, option.Some(3), "4 / 3", true, true},
		{"hide-overrides-legacy", &input.CountConfig{Show: false}, input.ShowCountOptions{Formatter: input.CountText(expr.Literal("legacy"))}, option.Value[int]{}, "", false, false},
		{"falsey-formatter-keeps-wrapper", &input.CountConfig{Show: input.CountText(expr.Literal(false))}, nil, option.Value[int]{}, "", true, false},
		{"undefined-formatter-keeps-wrapper", &input.CountConfig{Show: input.CountText(expr.Undefined())}, nil, option.Value[int]{}, "", true, false},
		{"zero-formatter-is-content", &input.CountConfig{Show: input.CountText(expr.Literal(0))}, nil, option.Value[int]{}, "0", true, false},
		{"codepoints", &input.CountConfig{Strategy: expr.Call("length", expr.CodePoints(expr.Value())), Show: true}, false, option.Value[int]{}, "3", true, false},
		{"fractional-negative-strategy", &input.CountConfig{Strategy: expr.Call("subtract", expr.Literal(0.5), expr.Literal(2)), Show: true}, false, option.Some(1), "-1.5 / 1", true, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s, wire, err := prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{ID: "count-contract", DefaultValue: option.Some("A😀B"), Count: tc.count, ShowCount: tc.legacy, MaxLength: tc.max}))
			if err != nil {
				t.Fatal(err)
			}
			if wire.ShowCount != tc.show || wire.Affix != tc.show {
				t.Fatalf("show/affix: %+v", wire)
			}
			if strings.Contains(s, `data-antgo-input-out-of-range="true"`) != tc.out {
				t.Fatal(s)
			}
			if tc.show && !strings.Contains(s, `>`+tc.text+`</span>`) {
				t.Fatalf("missing exact count %q: %s", tc.text, s)
			}
		})
	}
	c := &input.CountConfig{Max: option.Some(2.0), Show: true, ExceedFormatter: expr.Literal("cut")}
	component := input.New(input.Props{ID: "snapshot-count", DefaultValue: option.Some("long value"), Count: c})
	c.Max = option.Some(50.0)
	c.Show = false
	s, wire, err := prepare(t, antgo.Options{}, config.Props{}, component)
	if err != nil {
		t.Fatal(err)
	}
	if wire.Count.Max == nil || *wire.Count.Max != 2 || !wire.ShowCount || !strings.Contains(s, `value="long value"`) || !strings.Contains(s, `>10 / 2</span>`) {
		t.Fatal("snapshot or forbidden SSR trimming", s)
	}
}

func TestCountComposableContentUnicodeAndEscaping(t *testing.T) {
	formatter := input.CountElement("b", map[string]expr.Expression{"title": countField("value"), "data-count-kind": expr.Literal("graphemes")}, input.CountText(expr.Array(expr.Literal("<"), countField("count"), expr.Literal(">"))))
	s, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{Count: &input.CountConfig{Max: option.Some(3.0), Strategy: expr.Call("length", expr.Graphemes(expr.Value())), Show: formatter}, DefaultValue: option.Some("é👨‍👩‍👧‍👦🇨🇳")}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(s, `data-count-kind="graphemes"`) || !strings.Contains(s, `>&lt;3&gt;</b>`) {
		t.Fatal(s)
	}
	escaped := input.CountElement("em", map[string]expr.Expression{"title": expr.Literal(`"><img src=x onerror=alert(1)>`)}, input.CountText(expr.Literal("<script>")))
	s, _, err = prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{ShowCount: input.ShowCountOptions{Formatter: escaped}}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(s, "<img") || strings.Contains(s, "<script>") || !strings.Contains(s, "&lt;script&gt;") {
		t.Fatal(s)
	}
	for _, name := range []string{"onload", "style", "id", "data-antgo-component"} {
		_, _, err = prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{ShowCount: input.CountElement("span", map[string]expr.Expression{name: expr.Literal("bad")})}))
		if err == nil {
			t.Fatalf("accepted reserved/unsafe attribute %s", name)
		}
	}
	for _, f := range []input.CountFormatter{input.CountElement("script", nil), input.CountText(expr.Object(map[string]expr.Expression{"invalid": expr.Literal(1)})), input.CountText(expr.Previous()), input.CountText(expr.Expression{})} {
		if _, _, err = prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{ShowCount: f})); err == nil {
			t.Fatal("invalid formatter accepted")
		}
	}
}

func TestCountSSRVirtualMachinesAreIsolated(t *testing.T) {
	for n := range 16 {
		t.Run(fmt.Sprint(n), func(t *testing.T) {
			t.Parallel()
			text := fmt.Sprintf("request-%d", n)
			s, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{DefaultValue: option.Some(text), Count: &input.CountConfig{Show: input.CountText(countField("value"))}}))
			if err != nil {
				t.Fatal(err)
			}
			if !strings.Contains(s, `>`+text+`</span>`) {
				t.Fatal("other request state leaked", s)
			}
		})
	}
}

func TestCountCombinedOutputIsBoundedBeforeHTMLMaterialization(t *testing.T) {
	// A small, valid AST can repeat a legal individual string. The combined
	// output must be bounded as well, in the shared browser/SSR renderer.
	format := input.CountText(expr.Map(expr.Call("split", countField("value"), expr.Literal("")), expr.Literal(strings.Repeat("x", 600000))))
	_, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{DefaultValue: option.Some("AB"), Count: &input.CountConfig{Show: format}}))
	if err == nil || !strings.Contains(err.Error(), "count output limit") {
		t.Fatal(err)
	}
	joined := input.CountText(expr.Call("join", expr.Map(expr.Call("split", countField("value"), expr.Literal("")), expr.Literal(strings.Repeat("x", 600000))), expr.Literal("")))
	_, _, err = prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{DefaultValue: option.Some("AB"), Count: &input.CountConfig{Show: joined}}))
	if err == nil || !strings.Contains(err.Error(), "expr: string size limit") {
		t.Fatal(err)
	}
	clones := input.CountText(expr.Map(expr.Call("split", countField("value"), expr.Literal("")), expr.Literal(make([]int, 60000))))
	_, _, err = prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{DefaultValue: option.Some("AB"), Count: &input.CountConfig{Show: clones}}))
	if err == nil || !strings.Contains(err.Error(), "expr: evaluation limit") {
		t.Fatal(err)
	}
}
