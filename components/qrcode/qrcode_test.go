package qrcode

import (
	"bytes"
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"
)

func prepare(t *testing.T, node templ.Component) (string, protocol.QRCodeConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", protocol.QRCodeConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
	if err != nil {
		return "", protocol.QRCodeConfig{}, err
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", protocol.QRCodeConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="qrcode"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		return body.String(), protocol.QRCodeConfig{}, nil
	}
	wire, err := protocol.Decode[protocol.QRCodeConfig]("QRCodeConfig", []byte(html.UnescapeString(match[1])))
	return body.String(), wire, err
}
func TestSSRValuePresenceAndSegmentSnapshots(t *testing.T) {
	for _, value := range []any{nil, ""} {
		body, _, err := prepare(t, New(Props{Value: value}))
		if err != nil || strings.Contains(body, "<canvas") || strings.Contains(body, "<svg") {
			t.Fatal("empty scalar must omit QRCode", err)
		}
	}
	values := []string{"123456789", "lower"}
	style := semantic.Style{"width": "180px"}
	node := New(Props{ID: "segments", Type: SVG, RenderMode: Server, Value: values, Style: style, Attrs: templ.Attributes{"aria-label": "encoded", "title": "root title", "data-business": "root"}})
	values[0] = "mutated"
	style["width"] = "1px"
	body, wire, err := prepare(t, node)
	if err != nil {
		t.Fatal(err)
	}
	if string(wire.Input.Value) != `["123456789","lower"]` || wire.Semantics[0].Styles[0].Properties["width"] != "180px" {
		t.Fatal("constructor did not detach source")
	}
	if !strings.Contains(body, `<svg`) || strings.Count(body, `shape-rendering="crispEdges"`) != 2 || !strings.Contains(body, `aria-label="encoded"`) {
		t.Fatal("real SVG matrix or ARIA target missing")
	}
	// title and business data stay on the outer root; ARIA moves to the code.
	start := strings.Index(body, "<svg")
	if start < 0 || strings.Contains(body[:start], `aria-label="encoded"`) || !strings.Contains(body[:start], `title="root title"`) || !strings.Contains(body[:start], `data-business="root"`) {
		t.Fatal("native attribute routing changed")
	}
	empty, _, err := prepare(t, New(Props{Value: []string{}, RenderMode: Server}))
	if err != nil || !strings.Contains(empty, "<svg") {
		t.Fatal("an empty segment array is truthy", err)
	}
}

func TestQRCodeRenderModes(t *testing.T) {
	for _, test := range []struct {
		name     string
		mode     RenderMode
		format   Type
		wantMode RenderMode
		wantType Type
	}{
		{"default", "", "", Browser, Canvas},
		{"browser-canvas", Browser, Canvas, Browser, Canvas},
		{"browser-svg", "", SVG, Browser, SVG},
		{"explicit-browser-svg", Browser, SVG, Browser, SVG},
		{"server", Server, "", Server, SVG},
		{"server-svg", Server, SVG, Server, SVG},
	} {
		t.Run(test.name, func(t *testing.T) {
			body, wire, err := prepare(t, New(Props{Value: "https://example.com", Icon: "/logo.png", Type: test.format, RenderMode: test.mode}))
			if err != nil {
				t.Fatal(err)
			}
			if wire.RenderMode == nil || *wire.RenderMode != string(test.wantMode) || wire.Type != string(test.wantType) {
				t.Fatalf("wrong initial mode or type: %v / %s", wire.RenderMode, wire.Type)
			}
			if !strings.Contains(body, "<"+wire.Type+" ") {
				t.Fatal("missing code element")
			}
			server := test.wantMode == Server
			if strings.Contains(body, `viewBox="0 0 `) != server || strings.Contains(body, ` d="M`) != server {
				t.Fatal("only server rendering should emit encoded SVG geometry")
			}
			if test.wantType == SVG && !strings.Contains(body, `<image href="/logo.png"`) {
				t.Fatal("missing SVG icon")
			}
		})
	}
	for _, props := range []Props{
		{Value: "x", RenderMode: Server, Type: Canvas},
		{Value: "x", RenderMode: "unknown"},
	} {
		if _, _, err := prepare(t, New(props)); err == nil {
			t.Fatal("invalid render mode accepted")
		}
	}
}

func TestBrowserCapacityMatchesVersion40(t *testing.T) {
	// Maximum lengths for each mode in the pinned rc-qrcode encoder.
	for _, v := range []struct {
		level                 ErrorLevel
		numeric, alpha, bytes int
	}{
		{L, 7089, 4296, 2953}, {M, 5596, 3391, 2331}, {Q, 3993, 2420, 1663}, {H, 3057, 1852, 1273},
	} {
		for char, n := range map[string]int{"1": v.numeric, "A": v.alpha, "x": v.bytes, "汉": v.bytes / 3} {
			full := strings.Repeat(char, n)
			if !fitsCapacity([]string{full}, v.level) || fitsCapacity([]string{full + char}, v.level) {
				t.Errorf("wrong capacity for %s %q", v.level, char)
			}
		}
	}
	text := strings.Repeat("x", 2331)
	if !fitsCapacity([]string{"", text}, M) || fitsCapacity([]string{text[:1], text[1:]}, M) {
		t.Fatal("segment boundaries were lost")
	}
	for _, format := range []Type{Canvas, SVG} {
		if _, _, err := prepare(t, New(Props{Type: format, Value: text + "x"})); err == nil || !strings.Contains(err.Error(), "Data too long") {
			t.Fatalf("expected a capacity error for %s, got %v", format, err)
		}
	}
}
func TestStatusRenderRunsOnceOnlyForVisibleStatus(t *testing.T) {
	for _, status := range []Status{Active, Expired, Loading, Scanned} {
		calls, renders := 0, 0
		body, _, err := prepare(t, New(Props{Value: "test", Status: status, StatusRender: func(info StatusRenderInfo) content.Node {
			calls++
			if info.Status != status || info.Locale.Refresh == "" || info.OnRefresh.IsSet() {
				t.Fatal("incorrect status input")
			}
			return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
				renders++
				_, err := io.WriteString(w, "only-status")
				return err
			}))
		}}))
		if err != nil {
			t.Fatal(err)
		}
		want := 1
		if status == Active {
			want = 0
		}
		if calls != want || renders != want || strings.Count(body, "only-status") != want {
			t.Fatal("status source rendered more than once", status, calls, renders)
		}
	}
	failure := errors.New("status failed")
	_, _, err := prepare(t, New(Props{Value: "test", Status: Expired, StatusRender: func(StatusRenderInfo) content.Node {
		return content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return failure }))
	}}))
	if !errors.Is(err, failure) {
		t.Fatal("Go content error was replaced", err)
	}
}
func TestSemanticPropsAndRootSizePrecedence(t *testing.T) {
	calls := 0
	var seen Props
	component := New(Props{Value: "test", Type: SVG, Size: option.Some(180.0), Styles: semantic.Styles{"root": {"width": "9px", "color": "red"}}, Style: semantic.Style{"height": "132px"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		calls++
		seen = info.Props.(Props)
		return semantic.Slots{Styles: semantic.Styles{"root": {"width": "1px"}}}
	}})
	_, wire, err := prepare(t, config.Provider(config.Props{QRCode: &semantic.Config{Style: semantic.Style{"width": "2px"}}}, component))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || seen.Size.Or(0) != 180 || seen.Status != Active || seen.ErrorLevel != M || !seen.Bordered.Or(false) || seen.BgColor.Or("") != "transparent" || seen.Color.IsSet() {
		t.Fatal("semantic resolver did not receive native merged props")
	}
	root := wire.Semantics[0].Styles[0].Properties
	if root["width"] != "180px" || root["height"] != "132px" {
		t.Fatal("root dimensions must follow ordinary style then size", root)
	}
}
func TestInvalidQRCodeDeclarationsFail(t *testing.T) {
	for name, p := range map[string]Props{"value shape": {Value: []any{"x"}}, "size": {Value: "x", Size: option.Some(math.NaN())}, "icon size": {Value: "x", IconSize: "40px"}, "icon URL": {Value: "x", Icon: "javascript:alert(1)"}, "type": {Value: "x", Type: "other"}, "null": {Value: "x", BoostLevel: option.Null[bool]()}} {
		t.Run(name, func(t *testing.T) {
			var body bytes.Buffer
			if err := New(p).Render(t.Context(), &body); err == nil {
				t.Fatal("invalid value silently accepted")
			}
		})
	}
}

func TestLocalValueSizeAndErrorLevel(t *testing.T) {
	size := state.Bind(state.New("size", 180.0))
	text := state.Bind(state.New("text", "QR"))
	level := state.Bind(state.New("level", "H"))
	body, wire, err := prepare(t, New(Props{
		Type: SVG, BindSize: size, Bind: text, BindErrorLevel: level,
		Icon: "/icon.png", IconSizeRatio: option.Some(.25),
	}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `width="180"`) || string(wire.Input.Value) != `"QR"` || wire.Input.Level != "H" || wire.Input.IconWidth != 45 || wire.Input.IconHeight != 45 || wire.Binding == nil || wire.SizeBinding == nil || wire.LevelBinding == nil {
		t.Fatalf("unexpected initial QR configuration %#v", wire)
	}
	body, _, err = prepare(t, New(Props{Bind: state.Bind(state.New("empty", ""))}))
	if err != nil || !strings.Contains(body, "hidden") || !strings.Contains(body, "<canvas") {
		t.Fatal("empty bound value needs a mounted hidden canvas", err)
	}
	for name, p := range map[string]Props{
		"value":            {Bind: text, Value: "same"},
		"size":             {Value: "QR", BindSize: size, Size: option.Some(100.0)},
		"level":            {Value: "QR", BindErrorLevel: level, ErrorLevel: L},
		"icon":             {Value: "QR", IconSize: 48, IconSizeRatio: option.Some(.25)},
		"empty level":      {Value: "QR", BindErrorLevel: state.Bind(state.New("blank", ""))},
		"invalid level":    {Value: "QR", BindErrorLevel: state.Bind(state.New("invalid", "X"))},
		"nonpositive size": {Value: "QR", BindSize: state.Bind(state.New("bad-size", 0.0))},
	} {
		t.Run(name, func(t *testing.T) {
			if _, _, err := prepare(t, New(p)); err == nil {
				t.Fatal("invalid binding was accepted")
			}
		})
	}
}
