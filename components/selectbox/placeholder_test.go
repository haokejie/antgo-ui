package selectbox_test

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func TestPlaceholderPreservesScalarContentAndEmptyNativeContainer(t *testing.T) {
	for _, tc := range []struct {
		name  string
		value any
		text  string
	}{
		{"unset", nil, ""},
		{"legacy-string", " <city>& ", " <city>& "},
		{"empty-string", "", ""},
		{"undefined", content.Node{}, ""},
		{"null", content.Null(), ""},
		{"false", content.Bool(false), ""},
		{"true", content.Bool(true), ""},
		{"zero", content.Number(0), "0"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{Placeholder: tc.value}))
			if err != nil {
				t.Fatal(err)
			}
			match := regexp.MustCompile(`<div[^>]*data-antgo-part="select-placeholder"[^>]*>(.*?)</div>`).FindStringSubmatch(body)
			if len(match) != 2 || html.UnescapeString(match[1]) != tc.text {
				t.Fatalf("placeholder text/container changed: %q", match)
			}
		})
	}
}

func TestPlaceholderGoContentRendersOnceWithVirtualListsAndActualPlacements(t *testing.T) {
	for _, tc := range []struct {
		name               string
		multiple, selected bool
		search             string
		placeholder        bool
	}{
		{"single-empty", false, false, "", true},
		{"single-search-hidden", false, false, "query", true},
		{"single-selected", false, true, "", false},
		{"multiple-empty", true, false, "", true},
		{"multiple-search-unmounted", true, false, "query", false},
		{"multiple-selected", true, true, "", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			placeholder := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				calls++
				return input.New(input.Props{ID: "placeholder-child", DefaultValue: option.Some("initial")}).Render(ctx, w)
			}))
			choices := []selectbox.Option{{Value: "chosen", Label: content.Text("Chosen")}}
			var component templ.Component
			if tc.multiple {
				p := selectbox.Props[[]string]{ID: "placeholder", Mode: selectbox.Multiple, Placeholder: placeholder, Options: choices, SearchValue: option.Some(tc.search), Open: option.Some(true)}
				if tc.selected {
					p.DefaultValue = option.Some([]string{"chosen"})
				}
				component = selectbox.New(p)
			} else {
				p := selectbox.Props[*string]{ID: "placeholder", Placeholder: placeholder, Options: choices, ShowSearch: true, SearchValue: option.Some(tc.search)}
				if tc.selected {
					selected := "chosen"
					p.DefaultValue = option.Some(&selected)
				}
				component = selectbox.New(p)
			}
			head, body, err := renderSelect(t, component)
			if err != nil {
				t.Fatal(err)
			}
			if calls != 1 {
				t.Fatalf("Go placeholder executed %d times", calls)
			}
			if strings.Contains(body, `data-antgo-part="select-placeholder"`) != tc.placeholder {
				t.Fatal("placeholder placement disagrees with native selection/search state")
			}
			if !regexp.MustCompile(`href="[^\"]*/input-[a-f0-9]+\.css"`).MatchString(head) {
				t.Fatal("Go placeholder did not collect its child resource")
			}
		})
	}
}

func TestPlaceholderRejectsUnsupportedValuesAndPreservesGoErrors(t *testing.T) {
	for _, invalid := range []any{0, false, map[string]string{"text": "invalid"}, func() string { return "invalid" }} {
		if _, _, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{Placeholder: invalid})); err == nil || !strings.Contains(err.Error(), "Placeholder") {
			t.Fatalf("unsupported placeholder %T was accepted: %v", invalid, err)
		}
	}
	want := errors.New("placeholder render failed")
	broken := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return want }))
	selected := "chosen"
	_, _, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{Placeholder: broken, DefaultValue: option.Some(&selected)}))
	if !errors.Is(err, want) {
		t.Fatalf("inactive prepared placeholder swallowed its render error: %v", err)
	}
}
