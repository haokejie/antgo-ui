package mentions

import (
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func TestMentionsCountReusesInputGraphemesAndWarnings(t *testing.T) {
	props := Props{ID: "count", DefaultValue: option.Some("é🌍👪"), Count: &input.CountConfig{
		Max: option.Some(2.0), Strategy: expr.Call("length", expr.Graphemes(expr.Value())), Show: true,
	}}
	wire, body, err := direct(t, props)
	if err != nil {
		t.Fatal(err)
	}
	if wire["showCount"] != true || !strings.Contains(body, `data-count="3 / 2"`) || !strings.Contains(body, "rc-textarea-out-of-range") || strings.Count(body, "<textarea") != 1 {
		t.Fatalf("invalid counter: %v, %s", wire, body)
	}
	props.Count.Show = false
	_, body, err = direct(t, props)
	if err != nil || strings.Contains(body, "rc-textarea-affix-wrapper") || !strings.Contains(body, "rc-textarea-out-of-range") {
		t.Fatalf("count display changed limit semantics: %v, %s", err, body)
	}
	props.Count.Show = input.CountText(expr.Get(expr.Value(), expr.Literal("value")))
	props.DefaultValue = option.Some("<img>")
	_, body, err = direct(t, props)
	if err != nil || strings.Contains(body, "<img>") || !strings.Contains(body, "&lt;img&gt;") {
		t.Fatalf("count markup was not escaped: %v", err)
	}
	props.Count.Strategy = expr.Values()
	if _, _, err = direct(t, props); err == nil {
		t.Fatal("accepted out-of-scope count strategy")
	}
}
