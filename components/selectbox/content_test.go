package selectbox_test

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"regexp"
	"strings"
	"testing"
)

func TestPreparedGoLabelRendersOncePerActualPlacementAndCollectsResources(t *testing.T) {
	calls := 0
	label := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return input.New(input.Props{DefaultValue: option.Some("nested label")}).Render(ctx, w)
	})
	selected := "a"
	head, body, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{
		ID: "prepared", PrepareContent: true, Virtual: option.Some(false), DefaultValue: option.Some(&selected),
		Options: []selectbox.Option{{Value: "a", Label: content.View(label)}},
	}))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 2 {
		t.Fatalf("content executed %d times; expected option and selection once each", calls)
	}
	for _, want := range []string{`data-antgo-select-source-role="option"`, `data-antgo-select-source-role="selection"`, `data-antgo-select-custom-selection="prepared-root-label-0"`, `nested label`} {
		if !strings.Contains(body, want) {
			t.Fatalf("missing prepared content %q", want)
		}
	}
	if !regexp.MustCompile(`href="[^\"]*/input-[a-f0-9]+\.css"`).MatchString(head) {
		t.Fatal("nested input resource omitted")
	}
	if strings.Contains(body, ` style=`) {
		t.Fatal("prepared content bypassed nonce CSS ownership")
	}
}

func TestPreparedLabelsDoNotRewriteDuplicateExplicitChildIDs(t *testing.T) {
	_, _, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{PrepareContent: true, Virtual: option.Some(false), Options: []selectbox.Option{{Value: "a", Label: content.View(input.New(input.Props{ID: "shared-child"}))}}}))
	if err == nil || !strings.Contains(err.Error(), "duplicate") {
		t.Fatalf("expected ordinary ID admission failure; got %v", err)
	}
}

func TestSingleLabelClassUsesNativeStringPresenceInsteadOfRenderedText(t *testing.T) {
	selected := "a"
	for _, tc := range []struct {
		label content.Node
		has   bool
	}{
		{content.Bool(false), true}, {content.Number(0), true}, {content.Text(" \ufeff\u00a0"), false},
	} {
		_, body, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{DefaultValue: option.Some(&selected), Options: []selectbox.Option{{Value: "a", Label: tc.label}}}))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(body, "ant-select-content-has-value") != tc.has {
			t.Fatalf("class mismatch for label kind %s", tc.label.Kind())
		}
	}
}

func TestPreparedGoGroupHasOnlyItsOptionPlacement(t *testing.T) {
	calls := 0
	group := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, "<strong>Group</strong>")
		return err
	}))
	_, body, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{PrepareContent: true, Virtual: option.Some(false), Options: []selectbox.Option{{Label: group, Options: []selectbox.Option{{Value: "a", Label: content.Text("Alpha")}}}}}))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || strings.Count(body, `data-antgo-select-source-role=`) != 1 {
		t.Fatalf("group prepared an unused selection placement: %d", calls)
	}
}

func TestGoLabelsRequireExplicitFiniteNonVirtualStrategy(t *testing.T) {
	for _, p := range []selectbox.Props[*string]{
		{Virtual: option.Some(false)}, {PrepareContent: true},
	} {
		p.Options = []selectbox.Option{{Value: "a", Label: content.View(templ.Raw("<b>Alpha</b>"))}}
		if _, _, err := renderSelect(t, selectbox.New(p)); err == nil {
			t.Fatal("silently prepared Go content without an explicit non-virtual strategy")
		}
	}
}

func TestPreparedGoContentFailureIsReturnedWithoutFallback(t *testing.T) {
	want := errors.New("label failure")
	label := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return want }))
	_, _, err := renderSelect(t, selectbox.New(selectbox.Props[*string]{PrepareContent: true, Virtual: option.Some(false), Options: []selectbox.Option{{Value: "a", Label: label}}}))
	if !errors.Is(err, want) {
		t.Fatalf("got %v", err)
	}
}
