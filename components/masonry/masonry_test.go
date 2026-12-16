package masonry

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"html"
	"io"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func preparedBody(t *testing.T, component templ.Component) (string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		return "", err
	}
	var body bytes.Buffer
	err = page.Body().Render(t.Context(), &body)
	return body.String(), err
}
func readWire(t *testing.T, body string) map[string]json.RawMessage {
	t.Helper()
	match := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatal("missing Masonry payload")
	}
	var wire map[string]json.RawMessage
	if err := json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire); err != nil {
		t.Fatal(err)
	}
	return wire
}

func TestSSRUsesOneInertSourcePerGoChildAndRequiresAsset(t *testing.T) {
	calls, ignored := 0, 0
	child := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		role, ok := ContentRole(ctx)
		if !ok || role.Owner != "masonry-once" || role.Part != "children" || role.Index != 0 {
			t.Fatal("missing content role", role)
		}
		_, err := io.WriteString(w, `<input id="masonry-draft" value="draft">`)
		return err
	}))
	p := Props[string]{ID: "masonry-once", Items: []Item[string]{{Key: key.String("first"), Children: child, Height: option.Some(999.0), Data: "record"}}}
	body, err := preparedBody(t, New(p, templ.ComponentFunc(func(context.Context, io.Writer) error { ignored++; return nil })))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || ignored != 0 || strings.Count(body, `id="masonry-draft"`) != 1 {
		t.Fatal("Go source occurrence changed", calls, ignored)
	}
	bank := strings.Index(body, `<template data-antgo-masonry-sources="masonry-once"`)
	if bank < 0 || strings.Contains(body[:bank], `masonry-draft`) {
		t.Fatal("SSR item escaped inert source bank")
	}
	if strings.Contains(body[:bank], "ant-masonry-css-var") {
		t.Fatal("added a CSS-var carrier absent in Native")
	}
	wire := readWire(t, body)
	if string(wire["rendererColumns"]) != "[0]" {
		t.Fatal("initial renderer columns changed")
	}
	empty, err := preparedBody(t, New(Props[string]{ID: "masonry-empty", Items: []Item[string]{}}))
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"items", "events", "rendererColumns"} {
		if string(readWire(t, empty)[name]) != "[]" {
			t.Fatal("required empty array changed", name)
		}
	}
}

func TestNullishChildrenAndRendererUseActualColumnWithoutMutatingOriginalRecord(t *testing.T) {
	visits := [][2]float64{}
	p := Props[int]{Ref: NewRef("masonry-render"), Items: []Item[int]{
		{Key: key.Int(0), Children: content.Bool(false)},
		{Key: key.Int(1), Children: content.Number(0)},
		{Key: key.Int(2), Children: content.Text("")},
		{Key: key.Int(3), Children: content.Null()},
		{Key: key.Int(4)},
	}}
	renderItem := func(_ context.Context, info ItemInfo[int]) (content.Node, error) {
		visits = append(visits, [2]float64{float64(info.Index), info.Column})
		return content.Text("rendered"), nil
	}
	r, err := NewRenderer("/test/masonry-render", p, RendererConfig[int]{Version: "v1", ItemRender: renderItem})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = preparedBody(t, r.Masonry()); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(visits, [][2]float64{{3, 0}, {4, 0}}) {
		t.Fatal("initial finite Go source preparation changed", visits)
	}
	visits = nil
	props := r.props
	source := *r.source
	source.request = &rendererRequest{Version: "v1", Columns: []float64{0, 1, 2, 1, 2}}
	props.renderer = &source
	body, err := preparedBody(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(visits, [][2]float64{{3, 1}, {4, 2}}) {
		t.Fatal("nullish renderer dispatch changed", visits)
	}
	var items []struct {
		Data json.RawMessage `json:"data"`
	}
	if err = json.Unmarshal(readWire(t, body)["items"], &items); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(items[4].Data), `"children"`) {
		t.Fatal("ItemRender result was written into the original item record")
	}
	calls := 0
	_, err = preparedBody(t, New(Props[int]{Items: []Item[int]{{}}, ItemRender: func(ItemInfo[int]) content.Node { calls++; return content.Text("invalid") }}))
	if err == nil || !strings.Contains(err.Error(), "NewRenderer") || calls != 0 {
		t.Fatal("dynamic Go renderer ran without an endpoint", err, calls)
	}
}

func TestResponsiveInputSnapshotAndInvalidCycleReturnError(t *testing.T) {
	columns := map[string]float64{"xs": 1, "lg": 4}
	gutters := []any{map[string]float64{"sm": 8}, 12.0}
	frozen := cloneProps(Props[int]{Columns: columns, Gutter: gutters})
	columns["lg"] = 9
	gutters[0].(map[string]float64)["sm"] = 99
	c, g, err := inputs(frozen.Columns, frozen.Gutter)
	if err != nil {
		t.Fatal(err)
	}
	if c.(map[string]any)["lg"] != 4.0 || g.([]any)[0].(map[string]any)["sm"] != 8.0 {
		t.Fatal("responsive input was not detached")
	}
	invalid := make([]any, 1)
	invalid[0] = invalid
	frozen = cloneProps(Props[int]{Gutter: invalid})
	if _, _, err = inputs(frozen.Columns, frozen.Gutter); err == nil {
		t.Fatal("cyclic invalid gutter accepted")
	}
}
