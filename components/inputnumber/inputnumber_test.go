package inputnumber

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func TestChangeAndBindingPreserveNativeNullAndStringMode(t *testing.T) {
	number, err := codec.For[*float64]()
	if err != nil {
		t.Fatal(err)
	}
	text, err := codec.For[*string]()
	if err != nil {
		t.Fatal(err)
	}
	lossless, err := codec.For[value.Value]()
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		c     string
		mode  bool
		valid bool
	}{{"number", false, true}, {"string", true, true}, {"number", true, false}, {"string", false, false}, {"lossless", false, true}, {"lossless", true, true}} {
		c := number
		if test.c == "string" {
			c = text
		} else if test.c == "lossless" {
			c = lossless
		}
		if got := valueContract(c, test.mode) == nil; got != test.valid {
			t.Fatalf("%s/stringMode=%t valid=%t", test.c, test.mode, got)
		}
	}
	plain, err := codec.For[float64]()
	if err != nil {
		t.Fatal(err)
	}
	if valueContract(plain, false) == nil {
		t.Fatal("nonnullable model accepted native null")
	}
	_, raw, err := codec.Encode(Change[*float64]{Value: nil})
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != `{"value":null}` {
		t.Fatalf("null mapped to another scalar: %s", raw)
	}
	var empty value.Value
	if err = json.Unmarshal([]byte(`{"kind":"null"}`), &empty); err != nil {
		t.Fatal(err)
	}
	_, raw, err = codec.Encode(Change[value.Value]{Value: empty})
	if err != nil {
		t.Fatal(err)
	}
	var body map[string]map[string]any
	if err = json.Unmarshal(raw, &body); err != nil {
		t.Fatal(err)
	}
	if body["value"]["kind"] != "null" {
		t.Fatal("value.Value null envelope lost")
	}
}

func TestPreparedPageLoadsInputNumberAndPublishesItsTheme(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	prefix := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, err := io.WriteString(w, "prefix"); return err }))
	initial := 2.0
	ref := NewRef("resource-number")
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, New(Props[*float64]{Ref: ref, DefaultValue: option.Some(&initial), Prefix: prefix}))
	if err != nil {
		t.Fatal(err)
	}
	var body, head, scripts bytes.Buffer
	if err := page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if NativeElementID(Ref{}) != "" || NativeElementID(ref) != "resource-number-root" || ref.InputID() != "resource-number" ||
		!strings.Contains(body.String(), `<div id="`+NativeElementID(ref)+`"`) || !strings.Contains(body.String(), `id="`+ref.InputID()+`"`) {
		t.Fatalf("root and input IDs must name distinct nodes: %s", body.String())
	}
	if err = page.Head().Render(t.Context(), &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Scripts().Render(t.Context(), &scripts); err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`(?s)<script[^>]*id="antgo-config"[^>]*>(.*?)</script>`).FindSubmatch(scripts.Bytes())
	if len(match) != 2 {
		t.Fatal("missing actual page config")
	}
	var config struct {
		Resources []string `json:"resources"`
	}
	if err = json.Unmarshal(match[1], &config); err != nil {
		t.Fatal(err)
	}
	if !slices.Contains(config.Resources, "inputnumber") {
		t.Fatalf("missing InputNumber resource: %v", config.Resources)
	}
	if !strings.Contains(head.String(), "--ant-input-number-control-width:90px;") {
		t.Fatal("InputNumber theme variables were not published")
	}
	if calls != 1 {
		t.Fatalf("Go prefix rendered %d times", calls)
	}
}

func TestClearOptionsAndProviderSemantics(t *testing.T) {
	app, e := antgo.New(antgo.Options{})
	if e != nil {
		t.Fatal(e)
	}
	base := antgo.PageProps{Config: config.Props{InputNumber: &config.InputNumberConfig{
		AllowClear: ClearOptions{TabIndex: option.Some(-1), Label: option.Some("Reset number"), ClearIcon: content.Number(0)},
		Config:     semantic.Config{ClassNames: semantic.ClassNames{"clear": "my-clear"}},
	}}}
	n := 3.0
	for _, tc := range []struct {
		local            any
		readOnly, button bool
	}{{true, false, true}, {nil, true, true}, {false, false, false}, {ClearOptions{Disabled: option.Some(true)}, false, false}} {
		page, e := app.Prepare(t.Context(), base, New(Props[*float64]{ID: "number", AllowClear: tc.local, ReadOnly: tc.readOnly, DefaultValue: option.Some(&n)}))
		if e != nil {
			t.Fatal(e)
		}
		var body bytes.Buffer
		if e = page.Body().Render(t.Context(), &body); e != nil {
			t.Fatal(e)
		}
		button := regexp.MustCompile(`<button[^>]*data-antgo-inputnumber-clear=[^>]*>.*?</button>`).FindString(body.String())
		if (button != "") != tc.button {
			t.Fatalf("wrong clear presence for %v", tc)
		}
		if !tc.button {
			continue
		}
		for _, want := range []string{`tabindex="-1"`, `aria-label="Reset number"`, "my-clear", ">0</button>"} {
			if !strings.Contains(button, want) {
				t.Errorf("missing %s in %s", want, button)
			}
		}
		if strings.Contains(button, " disabled") != tc.readOnly {
			t.Fatalf("wrong clear disabled state: %s", button)
		}
	}
}
