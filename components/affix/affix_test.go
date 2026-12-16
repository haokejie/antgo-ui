package affix_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"
)

func prepare(t *testing.T, defaults config.Props, component templ.Component) (string, string, protocol.AffixConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Nonce: "affix-test", Config: defaults}, component)
	if err != nil {
		return "", "", protocol.AffixConfig{}, err
	}
	var head, body bytes.Buffer
	if err = page.Head().Render(t.Context(), &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	tag := regexp.MustCompile(`<div[^>]*data-antgo-component="affix"[^>]*>`).FindString(body.String())
	encoded := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(tag)
	if len(encoded) != 2 {
		t.Fatal("missing Affix descriptor", body.String())
	}
	wire, err := protocol.Decode[protocol.AffixConfig]("AffixConfig", []byte(html.UnescapeString(encoded[1])))
	return head.String(), body.String(), wire, err
}
func TestAffixSSRPreservesContentAndNativePlaceholder(t *testing.T) {
	calls := 0
	attrs := templ.Attributes{"title": "original"}
	style := semantic.Style{"margin": "11px"}
	body := affix.New(affix.Props{Ref: affix.NewRef("pin"), Class: "outer", RootClass: "inner", Attrs: attrs, Style: style, OffsetTop: option.Some(-0.5), OffsetBottom: option.Some(0.0), Target: container.Element("later:目标")}, templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, "CONTENT")
		return err
	}))
	attrs["title"] = "mutated"
	style["margin"] = "100px"
	head, out, wire, err := prepare(t, config.Props{Affix: &config.AffixConfig{Class: "provider", Style: semantic.Style{"padding": "7px"}}}, body)
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || !strings.Contains(out, `id="pin"`) || !strings.Contains(out, `class="outer provider"`) || !strings.Contains(out, `id="pin-fixed"`) || !strings.Contains(out, `title="original"`) || !strings.Contains(out, "CONTENT") {
		t.Fatal(calls, out)
	}
	if strings.Contains(out, ` style=`) || strings.Contains(out, "data-antgo-affix-placeholder") || strings.Contains(out, `class="inner`) {
		t.Fatal("SSR must remain unfixed without inline style", out)
	}
	if wire.Target == nil || wire.Target.Kind != "element" || wire.Target.Id == nil || *wire.Target.Id != "later:目标" || wire.OffsetTop == nil || *wire.OffsetTop != -0.5 || wire.OffsetBottom == nil || *wire.OffsetBottom != 0 {
		t.Fatal(wire)
	}
	if !strings.Contains(head, "margin:11px;") || !strings.Contains(head, "padding:7px;") || strings.Contains(head, "100px") {
		t.Fatal(head)
	}
}
func TestAffixScrollTrackPreservesContentAndCustomLayout(t *testing.T) {
	for _, tt := range []struct {
		name     string
		provider config.Props
		props    affix.Props
		want     bool
	}{
		{"default window", config.Props{}, affix.Props{}, true},
		{"bottom", config.Props{}, affix.Props{Target: container.Element("scroll"), OffsetBottom: option.Some(12.0)}, true},
		{"inherited null", config.Props{TargetContainer: container.None()}, affix.Props{}, false},
		{"override null", config.Props{TargetContainer: container.None()}, affix.Props{Target: container.Window()}, true},
		{"two edges", config.Props{}, affix.Props{OffsetTop: option.Some(0.0), OffsetBottom: option.Some(12.0)}, false},
		{"custom fixed class", config.Props{}, affix.Props{RootClass: "pin"}, false},
		{"provider style", config.Props{Affix: &config.AffixConfig{Style: semantic.Style{"padding": "2px"}}}, affix.Props{}, false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			_, body, _, err := prepare(t, tt.provider, affix.New(tt.props, antgo.Text("single child")))
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(body, "data-antgo-affix-track") != tt.want ||
				strings.Count(body, "single child") != 1 || strings.Count(body, "data-antgo-affix-fixed") != 1 ||
				strings.Contains(body, "data-antgo-affix-placeholder") {
				t.Fatalf("unexpected Affix markup: %s", body)
			}
		})
	}
}

func TestAffixRejectsInvalidDeclarationsBeforeChildren(t *testing.T) {
	for name, props := range map[string]affix.Props{
		"null-top": {OffsetTop: option.Null[float64]()}, "nan-bottom": {OffsetBottom: option.Some(math.NaN())}, "unsafe": {OffsetTop: option.Some(1e20)}, "infinity": {OffsetTop: option.Some(math.Inf(1))},
		"empty-target": {Target: container.Element("")}, "invalid-target": {Target: container.Element("bad id")}, "ref-conflict": {ID: "one", Ref: affix.NewRef("two")}, "reserved": {Attrs: templ.Attributes{"data-antgo-props": "bad"}}, "bad-style": {Style: semantic.Style{"color": "red;}body{display:none"}},
	} {
		t.Run(name, func(t *testing.T) {
			calls := 0
			_, _, _, err := prepare(t, config.Props{}, affix.New(props, templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })))
			if err == nil || calls != 0 {
				t.Fatal(err, calls)
			}
		})
	}
	_, _, _, err := prepare(t, config.Props{}, antgo.Group(affix.New(affix.Props{ID: "pin"}), element.New("div", element.Props{ID: "pin-fixed"})))
	if err == nil {
		t.Fatal("internal fixed ID collision accepted")
	}
}
func TestAffixLocalTargetAndExplicitOffsetPresence(t *testing.T) {
	for _, target := range []container.Ref{container.Ref{}, container.Window(), container.None(), container.Element("scroll")} {
		_, _, wire, err := prepare(t, config.Props{TargetContainer: container.Element("parent")}, affix.New(affix.Props{Target: target}))
		if err != nil {
			t.Fatal(err)
		}
		if target.IsSet() != (wire.Target != nil) {
			t.Fatal("target inheritance prematurely resolved", target, wire)
		}
		if wire.OffsetTop != nil || wire.OffsetBottom != nil {
			t.Fatal("default top must be resolved at measurement", wire)
		}
	}
}
func TestAffixRefCommandAndTypedChangeBinding(t *testing.T) {
	ref := affix.NewRef("pin")
	data, err := ref.UpdatePosition().JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	command, err := protocol.Decode[protocol.Command]("Command", data)
	if err != nil || command.Type != "affix.position" || command.Target != "pin" || string(command.Data) != "null" {
		t.Fatal(command, err)
	}
	ep, err := event.NewEndpoint[affix.Change]("/affix-change", func(context.Context, affix.Change) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		t.Fatal(err)
	}
	_, _, wire, err := prepare(t, config.Props{}, affix.New(affix.Props{Ref: ref, OnChange: ep.Binding()}))
	if err != nil || wire.OnChange == nil || wire.OnChange.Kind != "mutation" {
		t.Fatal(wire, err)
	}
}
