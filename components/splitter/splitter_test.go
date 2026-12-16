package splitter

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"math"
	"reflect"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func renderSplitter(t *testing.T, component templ.Component) (string, protocol.SplitterConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", protocol.SplitterConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		return "", protocol.SplitterConfig{}, err
	}
	var out bytes.Buffer
	if err = page.Body().Render(t.Context(), &out); err != nil {
		return "", protocol.SplitterConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="splitter"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(out.String())
	if len(match) != 2 {
		t.Fatal("missing Splitter descriptor")
	}
	wire, err := protocol.Decode[protocol.SplitterConfig]("SplitterConfig", []byte(html.UnescapeString(match[1])))
	return out.String(), wire, err
}

func TestSSRContentRolesAndInitialUnmeasuredLayout(t *testing.T) {
	calls := map[string]int{}
	node := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role, ok := ContentRole(ctx)
		if !ok || role.Owner != "splitter-roles" {
			t.Fatal("missing content role", role)
		}
		calls[role.Kind]++
		_, err := io.WriteString(w, "role-"+role.Kind)
		return err
	}))
	items := []PanelProps{{DefaultSize: 0, Collapsible: true, DestroyOnHidden: option.Some(true), Content: node}, {DefaultSize: "25%", Collapsible: true, Content: node}, {Collapsible: true, Content: node}}
	component := New(Props{ID: "splitter-roles", Items: items, DraggerIcon: node, Collapsible: &CollapseConfig{Icon: &CollapseIcons{Start: node, End: node}}})
	items[1].DefaultSize = "75%"
	output, wire, err := renderSplitter(t, component)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(calls, map[string]int{"panel": 3, "dragger": 2, "collapse.start": 2, "collapse.end": 2}) {
		t.Fatal("content roles rendered more than once", calls)
	}
	if strings.Contains(output, "data-antgo-splitter-collapse=") || !strings.Contains(output, `data-antgo-splitter-panel-source="0"`) {
		t.Fatal("unmeasured SSR must defer collapse buttons and retain the hidden panel source")
	}
	if len(wire.Panels) != 3 || !wire.CustomDraggerIcon || !wire.CustomStartIcon || string(wire.Panels[1].DefaultSize.Scalar) != `"25%"` {
		t.Fatal("declarations were not snapshotted")
	}
	if strings.Contains(output, `tabindex=`) || strings.Contains(output, `value="`) {
		t.Fatal("separator must not invent keyboard sizing or an input value")
	}
}

func TestPanelChildrenAndEmptyItemsPriority(t *testing.T) {
	calls := 0
	child := Panel(PanelProps{DefaultSize: "40%"}, templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, "panel-child")
		return err
	}))
	output, wire, err := renderSplitter(t, New(Props{}, Fragment(child), Panel(PanelProps{})))
	if err != nil || calls != 1 || len(wire.Panels) != 2 || !strings.Contains(output, "panel-child") {
		t.Fatal("panel declarations lost", calls, err)
	}
	_, wire, err = renderSplitter(t, New(Props{Items: []PanelProps{}}, child))
	if err != nil || calls != 1 || len(wire.Panels) != 0 {
		t.Fatal("explicit empty Items must ignore children", calls, err)
	}
	_, _, err = renderSplitter(t, New(Props{}, templ.Raw("not-a-panel")))
	if err == nil || !strings.Contains(err.Error(), "Panel or Fragment") {
		t.Fatal("ordinary children were accepted", err)
	}
}

func TestDimensionPresenceAndBinding(t *testing.T) {
	model := state.New("splitter-bound-sizes", []float64{120, 240})
	_, wire, err := renderSplitter(t, New(Props{Bind: state.Bind(model), Items: []PanelProps{{}, {}}}))
	if err != nil || wire.Binding == nil || wire.ValueCodec == nil || wire.ValueCodec.Kind != "array" || wire.Panels[0].Size.Kind != "number" {
		t.Fatal("actual numeric source codec missing", err)
	}
	var null value.Value
	if err := json.Unmarshal([]byte(`{"kind":"null"}`), &null); err != nil {
		t.Fatal(err)
	}
	_, _, err = renderSplitter(t, New(Props{Bind: state.Bind(model), Items: []PanelProps{{Size: null}, {}}}))
	if err == nil || !strings.Contains(err.Error(), "exclusive") {
		t.Fatal("explicit null size and Bind must remain exclusive", err)
	}
	_, wire, err = renderSplitter(t, New(Props{Items: []PanelProps{{Size: null}, {}}}))
	if err != nil || wire.Panels[0].Size.Kind != "null" || wire.Panels[1].Size.Kind != "undefined" {
		t.Fatal("null and omitted size collapsed", err)
	}
	for _, invalid := range []any{math.Inf(1), math.NaN(), true, []int{1}, map[string]int{"size": 1}} {
		_, _, err = renderSplitter(t, New(Props{Items: []PanelProps{{Size: invalid}}}))
		if err == nil {
			t.Fatalf("invalid size accepted: %T", invalid)
		}
	}
}

func TestProviderDraggerShorthandIsFrozenAndApplied(t *testing.T) {
	defaults := &semantic.Config{ClassNames: semantic.ClassNames{"dragger": "provider-handle"}}
	component := config.Provider(config.Props{Splitter: defaults}, New(Props{Items: []PanelProps{{}, {}}}))
	defaults.ClassNames["dragger"] = "changed-after-construction"
	output, wire, err := renderSplitter(t, component)
	if err != nil {
		t.Fatal(err)
	}
	if wire.Semantics[0].ClassNames["dragger.default"] != "provider-handle" ||
		!regexp.MustCompile(`<div class="[^"]*provider-handle[^"]*"[^>]*data-antgo-splitter-dragger="0"`).MatchString(output) {
		t.Fatal("Provider dragger shorthand did not reach the actual separator")
	}
}
