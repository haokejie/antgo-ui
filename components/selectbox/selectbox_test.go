package selectbox_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"
)

func renderSelect(t *testing.T, component templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Nonce: "select83-test"}, component)
	if err != nil {
		return "", "", err
	}
	var head, body bytes.Buffer
	if err = page.Head().Render(t.Context(), &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	return head.String(), body.String(), nil
}

func selectConfig(t *testing.T, body string) map[string]any {
	t.Helper()
	match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatal("missing Select config")
	}
	var config map[string]any
	if err := json.Unmarshal([]byte(html.UnescapeString(match[1])), &config); err != nil {
		t.Fatal(err)
	}
	return config
}

func TestSSRTagLimitsUseNativeNumericSliceAndResponsiveInitialState(t *testing.T) {
	for _, tc := range []struct {
		name  string
		count any
		tags  int
		rest  string
	}{
		{"zero", 0, 0, "+ 3 ..."}, {"negative", -1, 2, "+ 1 ..."}, {"fraction", 1.75, 1, "+ 2 ..."},
		{"negative-fraction", -0.75, 0, "+ 3 ..."}, {"larger", 4, 3, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{ID: "limits", Mode: selectbox.Multiple, DefaultValue: option.Some([]string{"A", "B", "C"}), MaxTagCount: tc.count}))
			if err != nil {
				t.Fatal(err)
			}
			if got := strings.Count(body, `data-antgo-select-tag=`); got != tc.tags {
				t.Fatalf("tags=%d want %d", got, tc.tags)
			}
			if tc.rest != "" && !strings.Contains(body, tc.rest) {
				t.Fatal("missing rest", body)
			}
			if strings.Contains(body, `data-antgo-part="select-placeholder-holder"`) {
				t.Fatal("hidden selections are not empty")
			}
		})
	}
	for _, values := range [][]string{{"A", "B", "C"}, {}} {
		_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{ID: "responsive", Mode: selectbox.Multiple, DefaultValue: option.Some(values), MaxTagCount: selectbox.Responsive, Placeholder: "Choose"}))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(body, `data-antgo-select-tag=`) || !strings.Contains(body, `data-antgo-select-overflow-initial="suffix"`) {
			t.Fatal(body)
		}
		if len(values) > 0 {
			if !regexp.MustCompile(`<div[^>]*data-antgo-part="select-rest"[^>]*aria-hidden(?:="true")?`).MatchString(body) || !strings.Contains(body, "+ 2 ...") {
				t.Fatal(body)
			}
		} else if !strings.Contains(body, `data-antgo-select-overflow-initial="prefix"`) || strings.Contains(body, `data-antgo-part="select-rest"`) {
			t.Fatal(body)
		}
	}
}

func TestSSRTagTextLimitUsesUTF16AndOnlyStringOrNumber(t *testing.T) {
	for _, tc := range []struct {
		name  string
		label content.Node
		limit float64
		want  string
	}{
		{"emoji-boundary", content.Text("A😀B"), 2, "A�..."},
		{"emoji-whole", content.Text("A😀B"), 3, "A😀..."},
		{"fraction", content.Text("abcd"), 1.75, "a..."},
		{"negative", content.Text("abcd"), -1, "abc..."},
		{"empty-negative", content.Text(""), -1, "..."},
		{"zero-number", content.Number(0), 0, "..."},
		{"boolean", content.Bool(false), -1, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{ID: "truncate", Mode: selectbox.Multiple, DefaultValue: option.Some([]string{"a"}), Options: []selectbox.Option{{Value: "a", Label: tc.label}}, MaxTagTextLength: option.Some(tc.limit)}))
			if err != nil {
				t.Fatal(err)
			}
			match := regexp.MustCompile(`(?s)<span[^>]*class="[^"]*selection-item-content[^"]*"[^>]*>(.*?)</span>`).FindStringSubmatch(body)
			if len(match) != 2 || strings.TrimSpace(html.UnescapeString(match[1])) != tc.want {
				t.Fatalf("label=%q want %q", match, tc.want)
			}
		})
	}
	// A JS slice may retain a lone UTF-16 surrogate. SSR must encode valid
	// Unicode/HTML, so emoji-boundary deliberately asserts U+FFFD, not JS bytes.
}

func TestSSRPresentationSlotsPreserveFalsyAndSingleRenderSources(t *testing.T) {
	removeCalls := 0
	remove := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		removeCalls++
		_, err := io.WriteString(w, "<b>remove</b>")
		return err
	}))
	_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{ID: "slots", Mode: selectbox.Multiple, DefaultValue: option.Some([]string{"a", "b"}), Prefix: content.Number(0), SuffixIcon: content.Number(0), RemoveIcon: remove, AllowClear: selectbox.ClearOptions{ClearIcon: content.Bool(false)}}))
	if err != nil {
		t.Fatal(err)
	}
	if removeCalls != 1 {
		t.Fatalf("remove prepared %d times", removeCalls)
	}
	if !strings.Contains(body, `data-antgo-part="select-prefix"`) || !strings.Contains(body, `data-antgo-select-slot-source="remove"`) {
		t.Fatal(body)
	}
	config := selectConfig(t, body)
	slots := config["presentation"].(map[string]any)
	if slots["prefix"].(map[string]any)["number"] != float64(0) || slots["suffix"].(map[string]any)["number"] != float64(0) || slots["clear"].(map[string]any)["kind"] != "element" || !strings.Contains(body, `data-icon="close-circle"`) {
		t.Fatal(slots)
	}
	_, body, err = renderSelect(t, selectbox.New(selectbox.Props[*string]{ID: "no-arrow", SuffixIcon: content.Null()}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, `data-antgo-part="select-suffix"`) {
		t.Fatal("null suffix should remove the Affix")
	}
	_, body, err = renderSelect(t, selectbox.New(selectbox.Props[*string]{ID: "fragment", SuffixIcon: content.Bool(false), ShowArrow: option.Some(false)}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, `data-antgo-part="select-suffix"`) {
		t.Fatal("false suffix without showArrow should not render an Affix")
	}
	_, _, err = renderSelect(t, selectbox.New(selectbox.Props[[]string]{ID: "repeat-id", Mode: selectbox.Multiple, DefaultValue: option.Some([]string{"a", "b"}), RemoveIcon: content.View(templ.Raw(`<b id="repeated-remove">remove</b>`))}))
	if err == nil {
		t.Fatal("accepted repeated active ID-bearing slot")
	}
}

func TestRepeatedPresentationIDsIgnoreAttributeValuesAndComments(t *testing.T) {
	for _, tc := range []struct {
		name, body string
		reject     bool
	}{
		{"double-quoted-id", `<b id="remove-id">remove</b>`, true},
		{"single-quoted-id", `<b ID='remove-id'>remove</b>`, true},
		{"unquoted-id", `<b iD=remove-id>remove</b>`, true},
		{"numeric-id", `<b id=0>remove</b>`, true},
		{"double-quoted-title", `<b title=" id=foo">remove</b>`, false},
		{"single-quoted-title", `<b title=' id=foo'>remove</b>`, false},
		{"greater-than-in-title", `<b title='> id=foo'>remove</b>`, false},
		{"comment", `<!-- <b id="comment-only"> --><b>remove</b>`, false},
		{"closing-and-declaration", `<!DOCTYPE b id=not-an-attribute><b>remove</b></b id=ignored>`, false},
		{"empty-quoted-id", `<b id="">remove</b>`, false},
		{"empty-unquoted-id", `<b id= >remove</b>`, false},
		{"boolean-id", `<b id>remove</b>`, false},
		{"first-empty-id-wins", `<b id='' ID=ignored>remove</b>`, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			node := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, err := io.WriteString(w, tc.body); return err }))
			_, _, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{ID: "slot-ids", Mode: selectbox.Multiple, DefaultValue: option.Some([]string{"a", "b"}), RemoveIcon: node}))
			if (err != nil) != tc.reject {
				t.Fatalf("rejected=%v want %v: %v", err != nil, tc.reject, err)
			}
			if calls != 1 {
				t.Fatalf("prepared body %d times", calls)
			}
		})
	}
}

func TestSSRStyledSelectionAndPresentationPropsAreSnapshots(t *testing.T) {
	style := semantic.Style{"color": "red"}
	popup := semantic.Style{"color": "purple"}
	clear := &selectbox.ClearOptions{Label: option.Some("Original")}
	component := selectbox.New(selectbox.Props[*string]{ID: "snapshot", DefaultValue: option.Some(ptrString("a")), AllowClear: clear, PopupStyle: popup, Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha"), Class: "custom-option", Style: style}}, Styles: semantic.Styles{"itemContent": {"color": "green"}}})
	style["color"] = "blue"
	popup["color"] = "orange"
	clear.Label = option.Some("Changed")
	head, body, err := renderSelect(t, component)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `data-antgo-part="select-value"`) || !strings.Contains(body, "content-has-option-style") || !strings.Contains(body, `aria-label="Original"`) || strings.Contains(body, ` style=`) {
		t.Fatal(body)
	}
	if !strings.Contains(head, "color:red;") || strings.Contains(head, "color:blue;") {
		t.Fatal("option style changed after New")
	}
	config := selectConfig(t, body)
	if config["popupStyle"].(map[string]any)["color"] != "purple" {
		t.Fatal(config)
	}
	_, body, err = renderSelect(t, selectbox.New(selectbox.Props[*string]{ID: "empty-style", DefaultValue: option.Some(ptrString("a")), Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha"), Style: semantic.Style{}}}}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `data-antgo-part="select-value"`) {
		t.Fatal("explicit empty option style lost wrapper")
	}
	_, body, err = renderSelect(t, selectbox.New(selectbox.Props[*string]{ID: "filtered-style", DefaultValue: option.Some(ptrString("a")), SearchValue: option.Some("missing"), ShowSearch: option.Some(true), Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha"), Style: semantic.Style{}}}}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, `data-antgo-part="select-value"`) {
		t.Fatal("style came from an option excluded from flattened search results")
	}
}
func ptrString(v string) *string { return &v }

func TestPresentationNumericWidthsAndInvalidInputs(t *testing.T) {
	for _, width := range []any{false, true, 0, 123.25, option.Some(false), option.Some(125.5), option.Null[bool]()} {
		_, body, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{ID: "width", PopupMatchSelectWidth: width}))
		if err != nil {
			t.Fatalf("%T %v: %v", width, width, err)
		}
		got := selectConfig(t, body)["popupMatchSelectWidth"]
		switch v := width.(type) {
		case bool:
			if got != v {
				t.Fatal(got, v)
			}
		case int:
			if got != float64(v) {
				t.Fatal(got, v)
			}
		case float64:
			if got != v {
				t.Fatal(got, v)
			}
		}
	}
	for name, p := range map[string]selectbox.Props[*string]{
		"width-string": {PopupMatchSelectWidth: "100"}, "width-json": {PopupMatchSelectWidth: json.RawMessage(`false`)}, "width-inf": {PopupMatchSelectWidth: math.Inf(1)}, "width-unsafe": {PopupMatchSelectWidth: int64(9007199254740992)},
		"count-false": {MaxTagCount: false}, "count-nan": {MaxTagCount: math.NaN()}, "count-object": {MaxTagCount: map[string]any{"count": 2}}, "text-inf": {MaxTagTextLength: option.Some(math.Inf(-1))}, "clear-string": {AllowClear: "true"},
	} {
		t.Run(name, func(t *testing.T) {
			if _, _, err := renderSelect(t, selectbox.New(p)); err == nil {
				t.Fatal("accepted invalid presentation declaration")
			}
		})
	}
}
func TestSSRSingleSelectionIsPresentBeforeClientMount(t *testing.T) {
	value := "a"
	head, body, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{ID: "pick", Value: option.Some(&value), AllowClear: true, Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha")}}}))
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`role="combobox"`, `id="pick"`, `id="pick-root"`, `aria-expanded="false"`, `data-antgo-component="selectbox"`} {
		if !strings.Contains(body, want) {
			t.Fatalf("missing %s in %s", want, body)
		}
	}
	if !regexp.MustCompile(`>Alpha<input\b`).MatchString(body) {
		t.Fatal("selected label must precede the input")
	}
	if strings.Contains(body, ` style=`) || strings.Contains(body, `role="option"`) {
		t.Fatal("SSR must not inline styles or eagerly render the option list")
	}
	if !strings.Contains(head, "--ant-select-option-height") || !strings.Contains(head, "antgo-selectbox-style-") {
		t.Fatal("Select token and structural styles missing")
	}
}
func TestSSRMultipleUsesExistingModelAndPreservesNumericSelection(t *testing.T) {
	_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]int]{ID: "number-pick", Mode: selectbox.Multiple, Bind: state.Bind(state.New("selected", []int{1})), Options: []selectbox.Option{{Value: "1", Label: content.Text("String one")}, {Value: 1, Label: content.Text("Number one")}}}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, ">Number one</span>") || strings.Contains(body, ">String one</span>") || !strings.Contains(html.UnescapeString(body), `"model":"selected"`) {
		t.Fatal(body)
	}
}
func TestSelectRejectsInvalidDeclarations(t *testing.T) {
	for name, p := range map[string]selectbox.Props[*string]{
		"mode": {Mode: "combobox"}, "null-search": {ShowSearch: option.Null[bool]()},
		"two-open-owners": {Open: option.Some(false), DefaultOpen: option.Some(true)},
		"dimensions":      {ListHeight: option.Some(math.Inf(1))}, "unsafe-option": {Options: []selectbox.Option{{Value: int64(9007199254740992)}}},
		"value-owners": {Value: option.Null[*string](), DefaultValue: option.Null[*string]()},
	} {
		t.Run(name, func(t *testing.T) {
			if _, _, err := renderSelect(t, selectbox.New(p)); err == nil {
				t.Fatal("accepted invalid declaration")
			}
		})
	}
}

func TestSSRUnspecifiedMultipleAndTagsStartWithoutAValue(t *testing.T) {
	for _, mode := range []selectbox.Mode{selectbox.Multiple, selectbox.Tags} {
		_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{ID: "empty", Mode: mode}))
		if err != nil {
			t.Fatal(mode, err)
		}
		if strings.Contains(body, `data-antgo-select-tag=`) {
			t.Fatalf("%s inserted a phantom selection", mode)
		}
	}
}

func TestSSRSearchValueAndConditionalClearMatchTheInitialState(t *testing.T) {
	_, empty, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{ID: "empty-clear", AllowClear: true}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(empty, "<button") {
		t.Fatal("an empty Select must not render a hidden clear button")
	}
	_, searching, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{ID: "searching", AllowClear: true, ShowSearch: option.Some(true), SearchValue: option.Some("query")}))
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`value="query"`, `data-antgo-select-placeholder-hidden="true"`, `data-antgo-part="select-clear"`} {
		if !strings.Contains(searching, want) {
			t.Fatalf("initial search omitted %s", want)
		}
	}
}

func TestSelectStyleNamespaces(t *testing.T) {
	pick := func(id, icon string) templ.Component {
		return config.Provider(config.Props{ID: id, PrefixCls: "site", IconPrefixCls: icon, Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("brand"), Key: "brand-theme"}}}, selectbox.New(selectbox.Props[*string]{ID: id + "-select", PrefixCls: "pick"}))
	}
	head, body, err := renderSelect(t, antgo.Group(pick("one", "glyph"), pick("two", "symbol"), pick("three", "glyph")))
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`[class^="pick"]`, `[class*=" pick"]`, ".pick-suffix .glyph", ".pick-suffix .symbol", ".site-typography", ".site-input-search", ".site-input-filled", ".site-slide-down-enter", ".site-move-up-leave", ".site-move-down-enter", "--site-select-height:", "var(--site-select-height)", "var(--brand-color-text)"} {
		if !strings.Contains(head, want) {
			t.Errorf("missing %q in Select styles", want)
		}
	}
	for _, icon := range []string{"glyph", "symbol"} {
		if !strings.Contains(body, icon+"-down") || strings.Count(head, ".pick-suffix ."+icon+"{") != 1 {
			t.Errorf("expected one shared stylesheet matching %s icons", icon)
		}
	}
}
