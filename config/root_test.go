package config_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/result"
	tagcomponent "github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"net/http/httptest"
	"regexp"
	"strings"
	"sync"
	"testing"
)

func TestAnchorDefaultsSnapshotReplacementAndValidation(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:anchor-default@1", Component: "Anchor", Resolve: func(semantic.Info) semantic.Slots {
		t.Fatal("validation executed a semantic resolver")
		return semantic.Slots{}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:anchor-default@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Semantics: registry})
	if err != nil {
		t.Fatal(err)
	}
	for _, local := range []bool{false, true} {
		original := config.Props{Anchor: &semantic.Config{Resolve: ref, Class: "anchor-default", Style: semantic.Style{"padding": "3px"}, ClassNames: semantic.ClassNames{"itemTitle": "title"}, Styles: semantic.Styles{"indicator": {"color": "red"}}}}
		reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Anchor == nil || current.Anchor.Resolve != ref || current.Anchor.ClassNames["itemTitle"] != "title" || current.Anchor.Style["padding"] != "3px" || current.Anchor.Styles["indicator"]["color"] != "red" {
				t.Fatal("Anchor defaults lost or mutated")
			}
			current.Anchor.ClassNames["itemTitle"], current.Anchor.Style["padding"], current.Anchor.Styles["indicator"]["color"] = "changed", "99px", "blue"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.Anchor.ClassNames["itemTitle"] != "title" || next.Anchor.Style["padding"] != "3px" || next.Anchor.Styles["indicator"]["color"] != "red" {
				t.Fatal("returned Anchor config was not detached")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Anchor == nil || current.Anchor.Class != "" || current.Anchor.Resolve.IsSet() || len(current.Anchor.Style) != 0 || len(current.Anchor.ClassNames) != 0 || len(current.Anchor.Styles) != 0 {
				t.Fatal("empty Anchor object failed to replace inherited defaults")
			}
			return nil
		})
		body := antgo.Group(reader, config.Provider(config.Props{Anchor: &semantic.Config{}}, empty))
		page := antgo.PageProps{Config: original}
		if local {
			page.Config = config.Props{}
			body = config.Provider(original, body)
			original.Anchor.Style["padding"] = "changed after construction"
		}
		if _, err = app.Prepare(t.Context(), page, body); err != nil {
			t.Fatal(err)
		}
	}
	wrong := ref
	wrong.Component = "Radio"
	for _, defaults := range []*semantic.Config{{ClassNames: semantic.ClassNames{"itemIcon": "bad"}}, {Resolve: wrong}} {
		calls := 0
		business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
		if _, err = app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Anchor: defaults}, Head: business}, business); err == nil || calls != 0 {
			t.Fatal("invalid Anchor defaults reached business rendering", err, calls)
		}
	}
}

func TestAnchorRegionAndTooltipAdmissionPrecedesBusinessCallbacks(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	prepared, err := app.Prepare(t.Context(), antgo.PageProps{}, antgo.Text("page"))
	if err != nil {
		t.Fatal(err)
	}
	var scripts bytes.Buffer
	if err = prepared.Scripts().Render(t.Context(), &scripts); err != nil {
		t.Fatal(err)
	}
	rawConfig := regexp.MustCompile(`(?s)<script[^>]*id="antgo-config"[^>]*>(.*?)</script>`).FindSubmatch(scripts.Bytes())
	if len(rawConfig) != 2 {
		t.Fatal("missing page config")
	}
	page, err := protocol.Decode[protocol.PageConfig]("PageConfig", rawConfig[1])
	if err != nil {
		t.Fatal(err)
	}
	frame := func(owner string) *protocol.AnchorContext {
		return &protocol.AnchorContext{Owner: owner, Direction: "vertical", Semantics: protocol.SemanticState{Key: "static", ClassNames: map[string]string{"itemTitle": "title"}, Styles: []protocol.SemanticStyle{}}}
	}
	calls, rendered := 0, 0
	body := func(inside bool) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, out io.Writer) error {
			rendered++
			anchor := anchorcontext.Current(ctx)
			if inside && (anchor == nil || anchor.Owner != "target-anchor") || !inside && anchor != nil {
				t.Fatal("restored Anchor leaked or was lost")
			}
			return antgo.Text("replaced").Render(ctx, out)
		})
	}
	endpoint, err := event.NewEndpoint[struct{}]("/anchor-context-admission", func(context.Context, struct{}) (event.Result, error) {
		calls++
		return event.Result{Fragments: []event.Fragment{event.Replace("inside", body(true)), event.Replace("outside", body(false))}}, nil
	}, event.WithRegions("inside", "outside"))
	if err != nil {
		t.Fatal(err)
	}
	rawBinding, err := endpoint.Binding().JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", rawBinding)
	if err != nil {
		t.Fatal(err)
	}
	for index, mutate := range []func(*protocol.LayoutContext){nil,
		func(layout *protocol.LayoutContext) { layout.Anchor.Owner = "" },
		func(layout *protocol.LayoutContext) { layout.Anchor.Direction = "invalid" },
		func(layout *protocol.LayoutContext) { layout.Anchor.Semantics.ClassNames["itemIcon"] = "invalid" },
		func(layout *protocol.LayoutContext) { layout.Anchor.Semantics.Key = "invalid" },
		func(layout *protocol.LayoutContext) { layout.TooltipProvider.Anchor.Owner = "" },
	} {
		root := page.Themes[0].Definition
		layout := protocol.LayoutContext{Anchor: frame("target-anchor"), TooltipUnique: "provider", TooltipProvider: &protocol.TooltipProviderContext{Theme: root.Id, Anchor: frame("provider-anchor")}}
		if mutate != nil {
			mutate(&layout)
		}
		restored := &protocol.ThemeContext{Registry: page.ThemeRuntime.Stamp, Origin: root.Id, Scopes: []protocol.ThemeDefinition{root}, Regions: map[string]string{"inside": root.Id, "outside": root.Id}, Layouts: map[string]protocol.LayoutContext{"inside": layout, "outside": {}}, Revisions: map[string]int{root.Id: 1}}
		payload, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: page.Build, Scope: page.Scope, Request: "anchor-request", Instance: "anchor-origin", Event: "click", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"inside": 1, "outside": 1}, Data: json.RawMessage(`{}`), Context: restored})
		if err != nil {
			t.Fatal(err)
		}
		request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(payload))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		app.EventHandler(endpoint).ServeHTTP(response, request)
		want := 400
		if index == 0 {
			want = 200
		}
		if response.Code != want || calls != 1 || rendered != 2 {
			t.Fatalf("Anchor admission case=%d status=%d calls=%d rendered=%d body=%s", index, response.Code, calls, rendered, response.Body.String())
		}
	}
}

func rootDefaults(label string) config.Props {
	return config.Props{
		Radio:  &semantic.Config{Class: label + "-radio", ClassNames: semantic.ClassNames{"label": label + "-label"}, Styles: semantic.Styles{"label": {"font-weight": "600"}}},
		Result: &semantic.Config{Class: label + "-result", Style: semantic.Style{"padding": "19px"}, Styles: semantic.Styles{"title": {"color": "#123456"}}},
		Tag:    &config.TagConfig{Config: semantic.Config{Class: label + "-tag"}, Closable: option.Some(true), CloseIcon: content.Text(label + "-tag-close"), CloseAttrs: map[string]string{"aria-label": label + "-tag-label"}},
		Alert:  &config.AlertConfig{Config: semantic.Config{Class: label + "-alert"}, InfoIcon: content.Text(label + "-info"), Close: &config.AlertCloseConfig{Icon: content.Text(label + "-alert-close"), Attrs: map[string]string{"aria-label": label + "-alert-label"}}},
	}
}
func rootControls() templ.Component {
	return antgo.Group(radio.New(radio.Props{ID: "radio"}, antgo.Text("choice")), result.New(result.Props{ID: "result", Title: content.Text("title")}), tagcomponent.New(tagcomponent.Props{ID: "tag"}, antgo.Text("tag")), alert.New(alert.Props{ID: "alert", Title: content.Text("alert"), ShowIcon: option.Some(true)}))
}
func TestRootComponentDefaultsReachActualComponents(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, local := range []bool{false, true} {
		t.Run(fmt.Sprint(local), func(t *testing.T) {
			props := rootDefaults("sentinel")
			body := rootControls()
			page := antgo.PageProps{}
			if local {
				body = config.Provider(props, body)
			} else {
				page.Config = props
			}
			p, err := app.Prepare(context.Background(), page, body)
			if err != nil {
				t.Fatal(err)
			}
			var out bytes.Buffer
			if err = antgo.Group(p.Head(), p.Body()).Render(context.Background(), &out); err != nil {
				t.Fatal(err)
			}
			for _, want := range []string{"sentinel-radio", "sentinel-label", "sentinel-result", "sentinel-tag", "sentinel-alert", "sentinel-tag-close", "sentinel-tag-label", "sentinel-alert-close", "sentinel-alert-label", "sentinel-info", "font-weight:600", "padding:19px", "color:#123456"} {
				if !strings.Contains(out.String(), want) {
					t.Errorf("missing actual default %q", want)
				}
			}
		})
	}
}
func TestRootAndProviderDefaultsReplacementAndSnapshots(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, local := range []bool{false, true} {
		t.Run(fmt.Sprint(local), func(t *testing.T) {
			original := rootDefaults("before")
			var seen config.Resolved
			check := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
				current, err := config.CurrentConfig(ctx)
				if err != nil {
					return err
				}
				if current.Radio.Class != "before-radio" || current.Result.Style["padding"] != "19px" || current.Tag.CloseAttrs["aria-label"] != "before-tag-label" || current.Alert.Close.Attrs["aria-label"] != "before-alert-label" {
					t.Fatalf("defaults lost: %#v", current)
				}
				seen = current
				original.Radio.ClassNames["label"] = "mutated"
				original.Result.Style["padding"] = "999px"
				original.Tag.CloseAttrs["aria-label"] = "mutated"
				original.Alert.Close.Attrs["aria-label"] = "mutated"
				current.Radio.ClassNames["label"] = "changed snapshot"
				current.Result.Style["padding"] = "888px"
				current.Tag.CloseAttrs["aria-label"] = "changed snapshot"
				current.Alert.Close.Attrs["aria-label"] = "changed snapshot"
				next, err := config.CurrentConfig(ctx)
				if err != nil {
					return err
				}
				if next.Radio.ClassNames["label"] != "before-label" || next.Result.Style["padding"] != "19px" || next.Tag.CloseAttrs["aria-label"] != "before-tag-label" || next.Alert.Close.Attrs["aria-label"] != "before-alert-label" {
					t.Fatal("mutable defaults escaped request snapshot")
				}
				return nil
			})
			empty := config.Props{Radio: &semantic.Config{}, Result: &semantic.Config{}, Tag: &config.TagConfig{}, Alert: &config.AlertConfig{}}
			checkEmpty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
				v, err := config.CurrentConfig(ctx)
				if err != nil {
					return err
				}
				if v.Radio == nil || v.Radio.Class != "" || len(v.Radio.ClassNames) != 0 || len(v.Radio.Styles) != 0 || v.Result == nil || v.Result.Class != "" || len(v.Result.Style) != 0 || len(v.Result.Styles) != 0 || v.Tag.Class != "" || v.Tag.Closable.IsSet() || v.Tag.CloseIcon.IsSet() || len(v.Tag.CloseAttrs) != 0 || v.Alert.Class != "" || v.Alert.Close != nil || v.Alert.InfoIcon.IsSet() {
					t.Fatal("empty config merged instead of replacing inherited defaults")
				}
				return nil
			})
			body := antgo.Group(check, config.Provider(empty, checkEmpty))
			page := antgo.PageProps{Config: original}
			if local {
				page.Config = config.Props{}
				body = config.Provider(original, body)
				original.Radio.ClassNames["label"] = "changed after Provider construction"
				original.Result.Style["padding"] = "777px"
				original.Tag.CloseAttrs["aria-label"] = "changed after Provider construction"
				original.Alert.Close.Attrs["aria-label"] = "changed after Provider construction"
			}
			if _, err = app.Prepare(context.Background(), page, body); err != nil {
				t.Fatal(err)
			}
			if seen.Radio == nil {
				t.Fatal("child not rendered")
			}
		})
	}
}
func TestInvalidRootComponentDefaultsStopBeforeBusinessRender(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	cases := map[string]config.Props{
		"radio-part":     {Radio: &semantic.Config{ClassNames: semantic.ClassNames{"wrong": "x"}}},
		"result-css":     {Result: &semantic.Config{Styles: semantic.Styles{"title": {"color": "red;}body{color:blue"}}}},
		"tag-variant":    {Tag: &config.TagConfig{Variant: "wrong"}},
		"tag-attrs":      {Tag: &config.TagConfig{CloseAttrs: map[string]string{"onclick": "x"}}},
		"tag-opaque":     {Tag: &config.TagConfig{CloseIcon: content.View(templ.NopComponent)}},
		"alert-variant":  {Alert: &config.AlertConfig{Variant: "wrong"}},
		"alert-null":     {Alert: &config.AlertConfig{Closable: option.Null[bool]()}},
		"alert-conflict": {Alert: &config.AlertConfig{Closable: option.Some(false), Close: &config.AlertCloseConfig{}}},
		"alert-attrs":    {Alert: &config.AlertConfig{Close: &config.AlertCloseConfig{Attrs: map[string]string{"data-antgo-root": "x"}}}},
		"root-id":        {ID: "custom-root"}, "root-key": {Key: key.String("custom")},
	}
	for name, props := range cases {
		t.Run(name, func(t *testing.T) {
			calls := 0
			child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
			var out bytes.Buffer
			err := app.Document(antgo.PageProps{Config: props, Head: child}, child).Render(context.Background(), &out)
			if err == nil || calls != 0 || out.Len() != 0 {
				t.Fatalf("invalid root ran head/body: calls=%d len=%d err=%v", calls, out.Len(), err)
			}
		})
	}
}
func TestRootSemanticAndContentCapabilities(t *testing.T) {
	defs := []semantic.Definition{}
	for _, component := range []string{"Radio", "Result", "Tag", "Alert"} {
		defs = append(defs, semantic.Definition{Name: "go:" + strings.ToLower(component) + "@1", Component: component, Resolve: func(semantic.Info) semantic.Slots {
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": "registered-root"}}
		}})
	}
	registry, err := semantic.NewRegistry(defs...)
	if err != nil {
		t.Fatal(err)
	}
	contents, err := content.NewRegistry(content.Definition{Name: "go:root-close@1", Content: antgo.Text("registered-close")})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := contents.Ref("go:root-close@1")
	if err != nil {
		t.Fatal(err)
	}
	props := rootDefaults("capability")
	targets := []*semantic.Config{props.Radio, props.Result, &props.Tag.Config, &props.Alert.Config}
	for i, c := range []string{"radio", "result", "tag", "alert"} {
		targets[i].Resolve, err = registry.Ref("go:" + c + "@1")
		if err != nil {
			t.Fatal(err)
		}
	}
	props.Tag.CloseIcon = content.Use(ref)
	props.Alert.Close.Icon = content.Use(ref)
	app, err := antgo.New(antgo.Options{Semantics: registry, Contents: contents})
	if err != nil {
		t.Fatal(err)
	}
	p, err := app.Prepare(context.Background(), antgo.PageProps{Config: props}, rootControls())
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	_ = p.Body().Render(context.Background(), &out)
	if len(regexp.MustCompile(` class="[^"]*registered-root[^"]*"`).FindAllString(out.String(), -1)) != 4 || strings.Count(out.String(), "registered-close") != 2 {
		t.Fatal("registered root defaults did not render four actual root classes and two close contents")
	}
	// Restore the actual serialized root defaults through the public event handler.
	var scripts bytes.Buffer
	if err = p.Scripts().Render(context.Background(), &scripts); err != nil {
		t.Fatal(err)
	}
	rawConfig := regexp.MustCompile(`(?s)<script[^>]*id="antgo-config"[^>]*>(.*?)</script>`).FindSubmatch(scripts.Bytes())
	if len(rawConfig) != 2 {
		t.Fatal("missing page configuration")
	}
	page, err := protocol.Decode[protocol.PageConfig]("PageConfig", rawConfig[1])
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	endpoint, err := event.NewEndpoint[input.Change]("/root-config-restore", func(ctx context.Context, _ input.Change) (event.Result, error) {
		calls++
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return event.Result{}, err
		}
		if current.Radio.Resolve != props.Radio.Resolve || current.Result.Resolve != props.Result.Resolve || current.Tag.CloseIcon.Kind() != props.Tag.CloseIcon.Kind() || current.Alert.Close.Icon.Kind() != props.Alert.Close.Icon.Kind() {
			t.Error("restored root capability changed")
		}
		return event.Result{Fragments: []event.Fragment{event.Replace("target", rootControls())}}, nil
	}, event.WithRegions("target"))
	if err != nil {
		t.Fatal(err)
	}
	bindingRaw, err := endpoint.Binding().JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", bindingRaw)
	if err != nil {
		t.Fatal(err)
	}
	root := page.Themes[0].Definition
	restored := protocol.ThemeContext{Registry: page.ThemeRuntime.Stamp, Origin: root.Id, Regions: map[string]string{"target": root.Id}, Layouts: map[string]protocol.LayoutContext{"target": {}}, Revisions: map[string]int{root.Id: 1}, Scopes: []protocol.ThemeDefinition{root}}
	for _, invalid := range []bool{false, true} {
		copyRaw, err := json.Marshal(restored)
		if err != nil {
			t.Fatal(err)
		}
		var display protocol.ThemeContext
		if err = json.Unmarshal(copyRaw, &display); err != nil {
			t.Fatal(err)
		}
		if invalid {
			display.Scopes[0].Config.Radio.Resolve.Registry = strings.Repeat("0", 64)
		}
		payload, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: page.Build, Scope: page.Scope, Request: "root-request", Instance: "root-origin", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"next"}`), Context: &display})
		if err != nil {
			t.Fatal(err)
		}
		request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(payload))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		app.EventHandler(endpoint).ServeHTTP(response, request)
		wantStatus := 200
		if invalid {
			wantStatus = 400
		}
		if response.Code != wantStatus || calls != 1 {
			t.Fatalf("root restore invalid=%v status=%d calls=%d body=%s", invalid, response.Code, calls, response.Body.String())
		}
		if !invalid && !strings.Contains(response.Body.String(), "registered-close") {
			t.Fatal("registered content absent from restored fragment")
		}
	}

	without, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, cfg := range []config.Props{
		{Radio: props.Radio}, {Result: props.Result}, {Tag: &config.TagConfig{Config: props.Tag.Config}}, {Alert: &config.AlertConfig{Config: props.Alert.Config}},
		{Tag: &config.TagConfig{CloseIcon: content.Use(ref)}}, {Alert: &config.AlertConfig{InfoIcon: content.Use(ref)}}, {Tag: &config.TagConfig{CloseRenderer: ref}},
	} {
		calls := 0
		child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
		if _, err = without.Prepare(context.Background(), antgo.PageProps{Config: cfg, Head: child}, child); err == nil || calls != 0 {
			t.Fatalf("missing registry accepted or children ran: %v/%d", err, calls)
		}
	}
}
func TestRootDefaultsDoNotLeakAcrossConcurrentRequests(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := range 12 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			label := fmt.Sprintf("request-%d", i)
			p, err := app.Prepare(context.Background(), antgo.PageProps{Config: rootDefaults(label)}, rootControls())
			if err != nil {
				t.Error(err)
				return
			}
			var out bytes.Buffer
			err = p.Body().Render(context.Background(), &out)
			if err != nil {
				t.Error(err)
				return
			}
			for _, suffix := range []string{"-radio", "-result", "-tag-label", "-alert-label", "-info"} {
				if !strings.Contains(out.String(), label+suffix) {
					t.Errorf("request %d lost %s", i, suffix)
				}
			}
		}()
	}
	wg.Wait()
}

func TestRootRegisteredTagCloseRendererUsesNativeRoot(t *testing.T) {
	registry, err := content.NewRegistry(content.Definition{Name: "go:root-native-close@1", Root: func(attrs templ.Attributes, child templ.Component) templ.Component {
		attrs["data-root-close"] = "native"
		return element.HTML("button")(attrs, child)
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:root-native-close@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Contents: registry})
	if err != nil {
		t.Fatal(err)
	}
	props := config.Props{Tag: &config.TagConfig{Closable: option.Some(true), CloseRenderer: ref, CloseAttrs: map[string]string{"aria-label": "managed-close"}}}
	p, err := app.Prepare(context.Background(), antgo.PageProps{Config: props}, tagcomponent.New(tagcomponent.Props{ID: "native-root-tag"}, antgo.Text("native")))
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = p.Body().Render(context.Background(), &out); err != nil {
		t.Fatal(err)
	}
	if strings.Count(out.String(), `data-root-close="native"`) != 1 || !strings.Contains(out.String(), `aria-label="managed-close"`) {
		t.Fatal("root close renderer or forwarded attributes missing")
	}
}
