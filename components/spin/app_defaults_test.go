package spin_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"math"
	"net/http/httptest"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

func appIndicators(t *testing.T, calls *atomic.Int32) (*content.Registry, map[string]content.Ref) {
	t.Helper()
	defs := []content.Definition{}
	for _, name := range []string{"app", "provider", "local"} {
		defs = append(defs, content.Definition{Name: "go:default-" + name + "@1", Root: func(attrs templ.Attributes, _ templ.Component) templ.Component {
			if name == "app" && calls != nil {
				calls.Add(1)
			}
			attrs["data-selected"] = name
			return element.HTML("span")(attrs, antgo.Text(name))
		}})
	}
	r, err := content.NewRegistry(defs...)
	if err != nil {
		t.Fatal(err)
	}
	refs := map[string]content.Ref{}
	for _, name := range []string{"app", "provider", "local"} {
		refs[name], err = r.Ref("go:default-" + name + "@1")
		if err != nil {
			t.Fatal(err)
		}
	}
	return r, refs
}
func spinAppHTML(t *testing.T, a *antgo.App, page config.Props, body templ.Component) string {
	t.Helper()
	p, err := a.Prepare(t.Context(), antgo.PageProps{Config: page}, body)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = p.Body().Render(t.Context(), &out); err != nil {
		t.Fatal(err)
	}
	return inert.ReplaceAllString(out.String(), "")
}
func TestAppSpinIndicatorPriorityAndScalarBlocking(t *testing.T) {
	var calls atomic.Int32
	r, refs := appIndicators(t, &calls)
	a, err := antgo.New(antgo.Options{Contents: r, SpinIndicator: content.Use(refs["app"])})
	if err != nil {
		t.Fatal(err)
	}
	if calls.Load() != 0 {
		t.Fatal("App creation executed unused indicator")
	}
	cases := []struct {
		name     string
		props    spin.Props
		provider *config.SpinConfig
		want     string
		empty    bool
	}{
		{name: "app", want: "app"}, {name: "provider", provider: &config.SpinConfig{Indicator: content.Use(refs["provider"])}, want: "provider"},
		{name: "empty provider still app", provider: &config.SpinConfig{}, want: "app"},
		{name: "local", props: spin.Props{Indicator: content.Use(refs["local"])}, provider: &config.SpinConfig{Indicator: content.Use(refs["provider"])}, want: "local"},
		{name: "local null", props: spin.Props{Indicator: content.Null()}, provider: &config.SpinConfig{Indicator: content.Use(refs["provider"])}, want: "provider"},
		{name: "local null app", props: spin.Props{Indicator: content.Null()}, want: "app"},
		{name: "local empty valid element", props: spin.Props{EmptyIndicator: true}, provider: &config.SpinConfig{Indicator: content.Use(refs["provider"])}, empty: true},
	}
	for _, n := range []content.Node{content.Bool(false), content.Bool(true), content.Number(0), content.Number(23), content.Text(""), content.Text("text")} {
		cases = append(cases, struct {
			name     string
			props    spin.Props
			provider *config.SpinConfig
			want     string
			empty    bool
		}{name: fmt.Sprintf("scalar %s %v", n.Kind(), n), props: spin.Props{Indicator: n}, provider: &config.SpinConfig{Indicator: content.Use(refs["provider"])}})
	}
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			before := calls.Load()
			p := tt.props
			p.ID = "case-spin"
			html := spinAppHTML(t, a, config.Props{}, config.Provider(config.Props{Spin: tt.provider}, spin.New(p)))
			if tt.want != "" {
				if !strings.Contains(html, `data-selected="`+tt.want+`"`) {
					t.Fatalf("missing %s", tt.want)
				}
				if strings.Contains(html, `data-antgo-spin-holder=`) {
					t.Fatal("custom indicator fell back to dots")
				}
			} else {
				if strings.Contains(html, `data-selected=`) {
					t.Fatal("scalar/empty did not block lower defaults")
				}
				if strings.Contains(html, `data-antgo-spin-holder=`) == tt.empty {
					t.Fatal("wrong built-in vs empty indicator")
				}
			}
			wantCalls := int32(0)
			if tt.want == "app" {
				wantCalls = 1
			}
			if calls.Load()-before != wantCalls {
				t.Fatal("unselected App factory ran")
			}
		})
	}
	// A non-nil empty child clears the root Provider object, not the App default.
	html := spinAppHTML(t, a, config.Props{Spin: &config.SpinConfig{Indicator: content.Use(refs["provider"])}}, config.Provider(config.Props{Spin: &config.SpinConfig{}}, spin.New(spin.Props{ID: "reset"})))
	if !strings.Contains(html, `data-selected="app"`) {
		t.Fatal("empty Provider erased App default")
	}
}
func TestEmptyAndScalarAppSpinDefaults(t *testing.T) {
	r, refs := appIndicators(t, nil)
	for _, n := range []content.Node{{}, content.Null(), content.Bool(false), content.Bool(true), content.Text(""), content.Text("text"), content.Number(0), content.Number(17)} {
		t.Run(fmt.Sprint(n), func(t *testing.T) {
			a, err := antgo.New(antgo.Options{Contents: r, SpinIndicator: n})
			if err != nil {
				t.Fatal(err)
			}
			html := spinAppHTML(t, a, config.Props{}, spin.New(spin.Props{}))
			if !strings.Contains(html, `data-antgo-spin-holder=`) || strings.Contains(html, `data-selected=`) {
				t.Fatal("non-element App default must use built-in dots")
			}
		})
	}
	a, err := antgo.New(antgo.Options{Contents: r, EmptySpinIndicator: true})
	if err != nil {
		t.Fatal(err)
	}
	html := spinAppHTML(t, a, config.Props{}, spin.New(spin.Props{}))
	if strings.Contains(html, `data-antgo-spin-holder=`) || strings.Contains(html, `data-selected=`) {
		t.Fatal("valid empty App default did not remain empty")
	}
	html = spinAppHTML(t, a, config.Props{Spin: &config.SpinConfig{Indicator: content.Use(refs["provider"])}}, spin.New(spin.Props{}))
	if !strings.Contains(html, `data-selected="provider"`) {
		t.Fatal("App empty default overrode Provider")
	}
}
func TestInvalidAppSpinDefaultsRejectBeforeAnyFactory(t *testing.T) {
	var calls atomic.Int32
	r, refs := appIndicators(t, &calls)
	opaque, err := content.NewRegistry(content.Definition{Name: "go:opaque@1", Content: templ.NopComponent})
	if err != nil {
		t.Fatal(err)
	}
	opaqueRef, err := opaque.Ref("go:opaque@1")
	if err != nil {
		t.Fatal(err)
	}
	for _, opts := range []antgo.Options{
		{Contents: r, SpinIndicator: content.Use(refs["app"]), EmptySpinIndicator: true},
		{Contents: r, SpinIndicator: content.Null(), EmptySpinIndicator: true},
		{SpinIndicator: content.Use(refs["app"])}, {Contents: opaque, SpinIndicator: content.Use(refs["app"])},
		{Contents: opaque, SpinIndicator: content.Use(opaqueRef)},
		{SpinIndicator: content.View(templ.NopComponent)}, {SpinIndicator: content.Builtin("empty.simple")}, {SpinIndicator: content.Number(math.NaN())},
	} {
		if _, err := antgo.New(opts); err == nil {
			t.Fatal("invalid App default accepted")
		}
	}
	if calls.Load() != 0 {
		t.Fatal("invalid App executed factory")
	}
}
func TestAppSpinDefaultKeepsRawSemanticPropsAndForwardsPercent(t *testing.T) {
	r, refs := appIndicators(t, nil)
	a, err := antgo.New(antgo.Options{Contents: r, SpinIndicator: content.Use(refs["app"])})
	if err != nil {
		t.Fatal(err)
	}
	states := 0
	html := spinAppHTML(t, a, config.Props{}, spin.New(spin.Props{Percent: option.Some(float64(137)), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		states++
		p := info.Props.(spin.Props)
		if p.Indicator.IsSet() || p.EmptyIndicator {
			t.Error("resolved default leaked into caller props")
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"indicator": "indicator-semantic"}}
	}}))
	if states != 2 || !strings.Contains(html, `percent="137"`) || !strings.Contains(html, "indicator-semantic") {
		t.Fatal("App root attrs/percent/semantic state lost")
	}
}
func TestAppSpinDefaultsAreIsolatedAndClearOuterContext(t *testing.T) {
	r, refs := appIndicators(t, nil)
	a, err := antgo.New(antgo.Options{Contents: r, SpinIndicator: content.Use(refs["app"])})
	if err != nil {
		t.Fatal(err)
	}
	plain, err := antgo.New(antgo.Options{Contents: r})
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := range 16 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			target := a
			want := true
			if i%2 == 0 {
				target = plain
				want = false
			}
			html := spinAppHTML(t, target, config.Props{}, spin.New(spin.Props{}))
			if strings.Contains(html, `data-selected="app"`) != want {
				t.Error("App default leaked between requests")
			}
		}()
	}
	wg.Wait()
	nested := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p, err := plain.Prepare(ctx, antgo.PageProps{}, spin.New(spin.Props{ID: "inner"}))
		if err != nil {
			return err
		}
		return p.Body().Render(ctx, w)
	})
	html := spinAppHTML(t, a, config.Props{}, nested)
	if strings.Contains(html, `data-selected="app"`) || !strings.Contains(html, `data-antgo-spin-holder=`) {
		t.Fatal("inner App inherited outer private default")
	}
}

func TestAppSpinDefaultRestoresThroughCurrentEventHandler(t *testing.T) {
	r, refs := appIndicators(t, nil)
	a, err := antgo.New(antgo.Options{Contents: r, SpinIndicator: content.Use(refs["app"])})
	if err != nil {
		t.Fatal(err)
	}
	b, err := antgo.New(antgo.Options{Contents: r, SpinIndicator: content.Use(refs["local"])})
	if err != nil {
		t.Fatal(err)
	}
	page, err := a.Prepare(t.Context(), antgo.PageProps{}, antgo.Region("target", spin.New(spin.Props{ID: "event-spin"})))
	if err != nil {
		t.Fatal(err)
	}
	var scripts bytes.Buffer
	if err = page.Scripts().Render(t.Context(), &scripts); err != nil {
		t.Fatal(err)
	}
	raw := regexp.MustCompile(`(?s)<script[^>]*id="antgo-config"[^>]*>(.*?)</script>`).FindSubmatch(scripts.Bytes())
	if len(raw) != 2 {
		t.Fatal("missing PageConfig")
	}
	wire, err := protocol.Decode[protocol.PageConfig]("PageConfig", raw[1])
	if err != nil {
		t.Fatal(err)
	}
	root := wire.Themes[0].Definition
	if root.Config.Spin != nil {
		t.Fatal("App fallback incorrectly merged into Provider object")
	}
	ctx := protocol.ThemeContext{Registry: wire.ThemeRuntime.Stamp, Origin: root.Id, Regions: map[string]string{"target": root.Id}, Layouts: map[string]protocol.LayoutContext{"target": {}}, Revisions: map[string]int{root.Id: 1}, Scopes: []protocol.ThemeDefinition{root}}
	calls := 0
	endpoint, err := event.NewEndpoint[input.Change]("/app-default-spin", func(context.Context, input.Change) (event.Result, error) {
		calls++
		return event.Result{Fragments: []event.Fragment{event.Replace("target", config.Provider(config.Props{Spin: &config.SpinConfig{}}, spin.New(spin.Props{ID: "event-spin"})))}}, nil
	}, event.WithRegions("target"))
	if err != nil {
		t.Fatal(err)
	}
	bindingRaw, err := endpoint.Binding().JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", bindingRaw)
	if err != nil {
		t.Fatal(err)
	}
	payload, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: wire.Build, Scope: wire.Scope, Request: "r1", Instance: "origin", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"same"}`), Context: &ctx})
	if err != nil {
		t.Fatal(err)
	}
	for i, app := range []*antgo.App{a, b} {
		request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(payload))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		app.EventHandler(endpoint).ServeHTTP(response, request)
		if response.Code != 200 {
			t.Fatalf("event status %d: %s", response.Code, response.Body.String())
		}
		var result struct {
			Fragments []struct {
				HTML string `json:"html"`
			} `json:"fragments"`
		}
		if err = json.Unmarshal(response.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		want := "app"
		if i == 1 {
			want = "local"
		}
		if len(result.Fragments) != 1 || !strings.Contains(result.Fragments[0].HTML, `data-selected="`+want+`"`) {
			t.Fatal("current App private default was not restored")
		}
	}
	// A client cannot inject an independent third default into display context.
	var forged map[string]any
	if err = json.Unmarshal(payload, &forged); err != nil {
		t.Fatal(err)
	}
	forged["context"].(map[string]any)["spinDefaultIndicator"] = map[string]any{"kind": "ref", "ref": refs["provider"]}
	malformed, err := json.Marshal(forged)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(malformed))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	a.EventHandler(endpoint).ServeHTTP(response, request)
	if response.Code != 400 || calls != 2 {
		t.Fatalf("client injected App default: %d/%d", response.Code, calls)
	}
}
