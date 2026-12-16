package descriptions

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"math"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func rowSpans(profile protocol.DescriptionsProfile) [][]float64 {
	result := make([][]float64, len(profile.Rows))
	for i, row := range profile.Rows {
		for _, cell := range row.Items {
			result[i] = append(result[i], cell.Span)
		}
	}
	return result
}

func TestRowsPreserveNativeSpanCountingAndFillEveryRow(t *testing.T) {
	cases := []struct {
		name   string
		column any
		spans  []any
		want   [][]float64
		exceed bool
	}{
		{"default", nil, []any{nil, nil, nil, nil}, [][]float64{{1, 1, 1}, {3}}, false},
		{"overflow-and-filled", 3, []any{2, 2, Filled, nil}, [][]float64{{2, 1}, {3}, {3}}, true},
		{"consecutive-filled", 3, []any{1, Filled, Filled}, [][]float64{{1, 2}, {3}}, false},
		{"zero-not-normalized", 3, []any{0, 1, 1}, [][]float64{{0, 1, 1}}, false},
		{"fraction-filled", 2.5, []any{.5, 1, Filled}, [][]float64{{.5, 1, 1}}, false},
		{"fraction-tail", 3, []any{.5, .5}, [][]float64{{.5, 2.5}}, false},
		{"negative-span", 3, []any{-1, 2}, [][]float64{{-1, 4}}, false},
		{"zero-column", 0, []any{1, 2}, [][]float64{{0}, {0}}, true},
		{"negative-column", -2, []any{1, 2}, [][]float64{{-2}, {-2}}, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			items := make([]Item, len(tc.spans))
			for i, span := range tc.spans {
				items[i].Span = span
			}
			profiles, _, err := layoutProfiles(Props{Column: tc.column, Items: items})
			if err != nil {
				t.Fatal(err)
			}
			if got := rowSpans(profiles[0]); !reflect.DeepEqual(got, tc.want) || profiles[0].Exceed != tc.exceed {
				t.Fatalf("rows=%v exceed=%v; want %v/%v", got, profiles[0].Exceed, tc.want, tc.exceed)
			}
			index := float64(0)
			for _, row := range profiles[0].Rows {
				for _, cell := range row.Items {
					if cell.Index != index {
						t.Fatal("source item identity changed", profiles)
					}
					index++
				}
			}
		})
	}
}

func TestResponsiveProfilesUseEmptySSRScreensAndCumulativeMinQueries(t *testing.T) {
	p := Props{Column: grid.Responsive[int]{grid.XS: 7, grid.MD: 4}, Items: []Item{{Span: Responsive[float64]{XS: 2, MD: 1.5}}, {Span: Filled}}}
	profiles, items, err := layoutProfiles(p)
	if err != nil {
		t.Fatal(err)
	}
	want := []float64{3, 3, 7, 2, 7, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4}
	if len(profiles) != 15 {
		t.Fatal(profiles)
	}
	for i, profile := range profiles {
		if profile.Key != profileKeys[i] || profile.Column != want[i] {
			t.Fatal(profiles)
		}
		if items[i][1].Span != Filled {
			t.Fatal("semantic filled marker was lost", items)
		}
	}
	if items[0][0].Span != nil || items[1][0].Span != nil || items[3][0].Span != nil || items[4][0].Span != float64(2) || items[5][0].Span != 1.5 {
		t.Fatal(items)
	}
	defaults, _, err := layoutProfiles(Props{})
	if err != nil {
		t.Fatal(err)
	}
	if defaults[0].Column != 3 || defaults[13].Column != 4 || defaults[3].Column != 2 {
		t.Fatal(defaults)
	}
	for _, p := range defaults {
		if p.Rows == nil || len(p.Rows) != 0 {
			t.Fatal("empty items must produce an empty tbody", p)
		}
	}
}

func TestXSOnlyMapRemainsActiveAtAMinQueryBoundary(t *testing.T) {
	profiles, items, err := layoutProfiles(Props{Column: Responsive[int]{XS: 5}, Items: []Item{{Span: Responsive[int]{XS: 2}}, {}}})
	if err != nil {
		t.Fatal(err)
	}
	byKey := map[string]int{}
	for i, p := range profiles {
		byKey[p.Key] = i
	}
	for _, key := range []string{"sm-xs", "md-xs", "lg-xs", "xl-xs", "xxl-xs", "xxxl-xs"} {
		i := byKey[key]
		if profiles[i].Column != 5 || items[i][0].Span != float64(2) || !reflect.DeepEqual(rowSpans(profiles[i]), [][]float64{{2, 3}}) {
			t.Fatal(key, profiles[i], items[i])
		}
	}
	if profiles[byKey["sm"]].Column != 2 || items[byKey["sm"]][0].Span != nil {
		t.Fatal(profiles, items)
	}
}

func TestNumericInputsRejectWrongShapesAndNonfiniteValues(t *testing.T) {
	for _, raw := range []any{true, "3", math.NaN(), math.Inf(1), map[string]int{"bad": 3}, map[string]any{"md": nil}, map[string]any{"md": "2"}, &[]int{3}, []int{3}} {
		if _, err := numericInput(raw, false); err == nil {
			t.Fatalf("accepted invalid Column %#v", raw)
		}
	}
	if _, err := numericInput(Filled, false); err == nil {
		t.Fatal("Column cannot be filled")
	}
	if _, err := numericInput("unknown", true); err == nil {
		t.Fatal("unknown Span marker accepted")
	}
}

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

func configFromBody(t *testing.T, body string) protocol.DescriptionsConfig {
	t.Helper()
	match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatal(body)
	}
	var wire protocol.DescriptionsConfig
	if err := json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire); err != nil {
		t.Fatal(err)
	}
	return wire
}

func TestVisibleGoSourcesRenderOnceAcrossAllLayouts(t *testing.T) {
	for _, bordered := range []bool{false, true} {
		for _, layout := range []Layout{Horizontal, Vertical} {
			t.Run(fmt.Sprint(bordered, "/", layout), func(t *testing.T) {
				calls := map[string]int{}
				node := func(name string) content.Node {
					return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
						calls[name]++
						_, err := io.WriteString(w, name)
						return err
					}))
				}
				component := New(Props{ID: "normal", Bordered: bordered, Layout: layout, Title: node("title"), Extra: node("extra"), Items: []Item{{Label: node("label"), Content: node("content")}}})
				body, _, err := prepare(t, antgo.Options{}, component)
				if err != nil {
					t.Fatal(err)
				}
				for _, name := range []string{"title", "extra", "label", "content"} {
					if calls[name] != 1 {
						t.Fatal("content must not execute per profile", calls)
					}
				}
				wire := configFromBody(t, body)
				if len(wire.Profiles) != 15 || len(wire.Semantics) != 15 || wire.Profiles[0].Column != 3 {
					t.Fatal(wire)
				}
				rows, cells := 1, 1
				if layout == Vertical {
					rows, cells = 2, 2
				} else if bordered {
					cells = 2
				}
				if strings.Count(body, `class="ant-descriptions-row"`) != rows || len(regexp.MustCompile(`<(?:td|th) `).FindAllString(body, -1)) != cells {
					t.Fatal(body)
				}
				if strings.Contains(body, ` style=`) {
					t.Fatal("inline component styles", body)
				}
			})
		}
	}
	failure := errors.New("description content failed")
	_, _, err := prepare(t, antgo.Options{}, New(Props{Items: []Item{{Content: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return failure }))}}}))
	if !errors.Is(err, failure) {
		t.Fatal(err)
	}
}

func TestRenderableScalarsPreserveZeroButOmitEmptyTextAndFalse(t *testing.T) {
	body, _, err := prepare(t, antgo.Options{}, New(Props{Title: content.Number(0), Extra: content.Text(""), Colon: option.Some(false), Items: []Item{{Label: content.Number(0), Content: content.Number(0)}, {Label: content.Text(""), Content: content.Bool(false)}, {Label: content.Null(), Content: content.Bool(true)}}}))
	if err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{"title", "item-0-label", "item-0-content", "item-2-content"} {
		if !strings.Contains(body, `data-antgo-semantic-part="`+part+`"`) {
			t.Fatal(part, body)
		}
	}
	for _, part := range []string{"extra", "item-1-label", "item-1-content", "item-2-label"} {
		if strings.Contains(body, `data-antgo-semantic-part="`+part+`"`) {
			t.Fatal(part, body)
		}
	}
	if !strings.Contains(body, "ant-descriptions-item-no-colon") {
		t.Fatal(body)
	}
}

func TestNewSnapshotsInputAndSemanticProfilesKeepItemStylePriority(t *testing.T) {
	column := Responsive[int]{SM: 4}
	span := grid.Responsive[int]{grid.SM: 2}
	items := []Item{{Label: content.Text("name"), Content: content.Text("value"), Span: span, Style: semantic.Style{"color": "orange"}, LabelStyle: semantic.Style{"color": "green"}, Styles: semantic.Styles{"label": {"color": "purple"}}}}
	seen := []Props{}
	component := New(Props{ID: "snapshot", Bordered: true, Column: column, Items: items, LabelStyle: semantic.Style{"color": "red"}, Styles: semantic.Styles{"label": {"color": "blue"}}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(Props)
		seen = append(seen, cloneProps(p))
		p.Items[0].Styles["label"]["color"] = "black"
		return semantic.Slots{}
	}})
	column[SM] = 9
	span[grid.SM] = 9
	items[0].Styles["label"]["color"] = "yellow"
	body, _, err := prepare(t, antgo.Options{}, component)
	if err != nil {
		t.Fatal(err)
	}
	wire := configFromBody(t, body)
	if wire.Profiles[3].Column != 4 || len(seen) != 15 || seen[3].Column != float64(4) || seen[3].Items[0].Span != float64(2) {
		t.Fatal(wire, seen)
	}
	for _, state := range wire.Semantics {
		for _, style := range state.Styles {
			if style.Part == "label" || style.Part == "content" {
				t.Fatal("unexpanded public style", state)
			}
			if style.Part == "item-0-label" && style.Properties["color"] != "purple" {
				t.Fatal(state)
			}
		}
	}
}

func TestDeclaredSizeProviderAndStrictAPIErrors(t *testing.T) {
	for _, tc := range []struct {
		provider config.Size
		local    config.Size
		class    string
	}{{"", "", ""}, {config.Small, "", "ant-descriptions-small"}, {config.Medium, "", "ant-descriptions-medium"}, {config.Small, config.Large, ""}, {"", "default", ""}} {
		body, _, err := prepare(t, antgo.Options{}, config.Provider(config.Props{ComponentSize: tc.provider}, New(Props{Size: tc.local})))
		if err != nil {
			t.Fatal(err)
		}
		if tc.class != "" && !strings.Contains(body, tc.class) || tc.class == "" && (strings.Contains(body, "ant-descriptions-small") || strings.Contains(body, "ant-descriptions-medium")) {
			t.Fatal(tc, body)
		}
	}
	for _, props := range []Props{{ID: "a", Ref: NewRef("b")}, {Layout: "diagonal"}, {Size: "huge"}, {Colon: option.Null[bool]()}, {Attrs: templ.Attributes{"style": "color:red"}}, {Styles: semantic.Styles{"unknown": {"color": "red"}}}, {Items: []Item{{Styles: semantic.Styles{"root": {"color": "red"}}}}}} {
		if _, _, err := prepare(t, antgo.Options{}, New(props)); err == nil {
			t.Fatalf("accepted invalid props %#v", props)
		}
	}
}
