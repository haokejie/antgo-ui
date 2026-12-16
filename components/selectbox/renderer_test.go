package selectbox

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"net/http/httptest"
	"reflect"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func rendererValue(t *testing.T, raw string) value.Value {
	t.Helper()
	v, err := rendererJSONValue(json.RawMessage(raw))
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func renderLabelStringEqual(t *testing.T, label RenderLabel, raw string) bool {
	t.Helper()
	v, err := label.Value()
	if err != nil {
		t.Fatal(err)
	}
	got, err := v.JSON()
	if err != nil {
		t.Fatal(err)
	}
	return v.Kind() == "string" && rendererStringKey(got) == rendererStringKey([]byte(raw))
}

func rendererHTTP[T any](t *testing.T, r *Renderer[T], request rendererRequest) *httptest.ResponseRecorder {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	raw, err := r.state.binding.JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", raw)
	if err != nil {
		t.Fatal(err)
	}
	regions := map[string]int{}
	contexts := map[string]string{}
	layouts := map[string]protocol.LayoutContext{}
	for _, id := range r.state.banks {
		regions[id] = 1
		contexts[id] = "antgo-theme-root"
		layouts[id] = protocol.LayoutContext{}
	}
	data, err := json.Marshal(request)
	if err != nil {
		t.Fatal(err)
	}
	envelope := protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "renderer-page", Request: "render-request", Instance: r.state.ref.RootID(), Event: "render:" + request.Role, Schema: *binding.Schema, Sequence: 1, Regions: regions, Data: data,
		Context: &protocol.ThemeContext{Layouts: layouts, Registry: (*theme.Registry)(nil).Stamp(), Origin: "antgo-theme-root", Regions: contexts, Revisions: map[string]int{"antgo-theme-root": 1}, Scopes: []protocol.ThemeDefinition{{Id: "antgo-theme-root", Spec: protocol.ThemeSpec{}}}}}
	encoded, err := json.Marshal(envelope)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("POST", r.Path(), bytes.NewReader(encoded))
	req.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	app.EventHandler(r).ServeHTTP(response, req)
	return response
}

func TestRendererConstructorCapturesTheImmutableTrustedSource(t *testing.T) {
	data := map[string]any{"value": "a", "label": "Alpha", "business": map[string]any{"rev": 1}}
	options := []Option{{Data: data}}
	r, err := NewRenderer("/select/render", Props[*string]{Ref: NewRef("render"), Options: options}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	data["label"] = "mutated"
	data["business"].(map[string]any)["rev"] = 2
	options[0].Data = map[string]any{"value": "other"}
	source := r.state.byPath["0"].record
	if string(source["label"]) != `"Alpha"` || string(source["business"]) != `{"rev":1}` || r.Path() != "/select/render" {
		t.Fatal(source, r.Path())
	}
	for _, tc := range []struct {
		path    string
		props   Props[*string]
		version string
	}{
		{"relative", Props[*string]{Ref: NewRef("r")}, "v"}, {"/bad/../path", Props[*string]{Ref: NewRef("r")}, "v"},
		{"/render", Props[*string]{}, "v"}, {"/render", Props[*string]{Ref: NewRef("r")}, ""},
		{"/render", Props[*string]{Ref: NewRef("r"), ID: "other"}, "v"}, {"/render", Props[*string]{Ref: NewRef("r"), PrepareContent: true}, "v"},
	} {
		if _, err := NewRenderer(tc.path, tc.props, RendererConfig{Version: tc.version}); err == nil {
			t.Fatal("invalid renderer configuration accepted", tc)
		}
	}
}

func TestRendererWindowHTTPExecutesOnlyTheRequestedGoSourceOnce(t *testing.T) {
	calls, views := 0, 0
	options := make([]Option, 100)
	for i := range options {
		index := i
		options[i] = Option{Value: fmt.Sprint(i), Label: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			views++
			return input.New(input.Props{ID: fmt.Sprintf("window-input-%d", index), Bind: state.Bind(state.New(fmt.Sprintf("window-model-%d", index), "initial"))}).Render(ctx, w)
		}))}
	}
	r, err := NewRenderer("/select/window", Props[*string]{Ref: NewRef("window"), Options: options}, RendererConfig{Version: "v1", Option: func(ctx context.Context, info OptionRenderInfo) (content.Node, error) {
		calls++
		if render.RegionID(ctx) != "window-root-render-window" || info.Index != 7 {
			t.Fatal("wrong callback context/index", render.RegionID(ctx), info.Index)
		}
		return info.DefaultLabel, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	if calls != 0 || views != 0 {
		t.Fatal("constructor executed Go content")
	}
	request := rendererRequest{Version: "v1", Role: "window", Slots: []rendererSlot{{Key: "option:7:7", Kind: "option", Index: pointer(7), Path: []int{7}, Value: rendererValue(t, `"7"`), Omitted: []rendererSlot{}}}}
	response := rendererHTTP(t, r, request)
	if response.Code != 200 {
		t.Fatal(response.Code, response.Body.String())
	}
	wire, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || views != 1 || len(wire.Fragments) != 1 || wire.Fragments[0].Region != r.state.banks["window"] || strings.Count(wire.Fragments[0].Html, `id="window-input-7"`) != 1 || len(wire.Fragments[0].Models) != 1 || wire.Fragments[0].Models[0].Name != "window-model-7" {
		t.Fatal(calls, views, wire)
	}
	found := false
	for _, resource := range wire.Resources {
		if resource.Id == "input" {
			found = true
		}
	}
	if !found {
		t.Fatal("Go child resource was not carried by the fragment", wire.Resources)
	}
}

func TestRendererRejectsVersionSourceAndMarkerForgeryBeforeCallbacks(t *testing.T) {
	calls := 0
	r, err := NewRenderer("/select/validate", Props[*string]{Ref: NewRef("validate"), Options: []Option{{Value: "a", Label: content.View(templ.Raw("trusted"))}, {Value: "b", Label: content.Text("Bee")}}}, RendererConfig{Version: "v1", Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
		calls++
		return info.DefaultLabel, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	valid := rendererRequest{Version: "v1", Role: "selection", Slots: []rendererSlot{{Key: "selection:0", Kind: "label", Index: pointer(0), Path: []int{0}, Value: rendererValue(t, `"a"`), Label: rendererValue(t, `{"content":"validate-root-label-0"}`), Omitted: []rendererSlot{}}}}
	if err := r.state.validateRequest(valid); err != nil {
		t.Fatal(err)
	}
	for _, mutate := range []func(*rendererRequest){
		func(q *rendererRequest) { q.Version = "stale" },
		func(q *rendererRequest) { q.Slots[0].Path = []int{99} },
		func(q *rendererRequest) { q.Slots[0].Value = rendererValue(t, `"b"`) },
		func(q *rendererRequest) { q.Slots[0].Label = rendererValue(t, `{"content":"forged"}`) },
		func(q *rendererRequest) {
			q.Slots[0].Label = rendererValue(t, `{"content":"validate-root-label-0","extra":true}`)
		},
		func(q *rendererRequest) { q.Slots[0].Label = rendererValue(t, `[{"content":"validate-root-label-0"}]`) },
		func(q *rendererRequest) { q.Slots = append(q.Slots, q.Slots[0]) },
	} {
		request := valid
		request.Slots = append([]rendererSlot{}, valid.Slots...)
		mutate(&request)
		response := rendererHTTP(t, r, request)
		if response.Code < 400 || calls != 0 {
			t.Fatal("untrusted request executed a callback", response.Code, calls, response.Body.String())
		}
	}
}

func TestRendererTagAndRestKeepTheNativeCallbackChain(t *testing.T) {
	labels, tags, rest := 0, 0, 0
	r, err := NewRenderer("/select/tags", Props[[]string]{Ref: NewRef("tags"), Mode: Multiple, MaxTagTextLength: option.Some(2.0), Options: []Option{{Value: "a", Label: content.Text("Alpha")}, {Value: "b", Label: content.Text("Bee")}}}, RendererConfig{Version: "v1",
		Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
			labels++
			return content.Text("😀tail"), nil
		},
		MaxTagPlaceholder: func(_ context.Context, info RestRenderInfo) (content.Node, error) {
			rest++
			if len(info.Omitted) != 1 || info.Omitted[0].DefaultLabel.TextValue() != "😀tail" {
				t.Fatal(info)
			}
			return content.Text("REST"), nil
		},
		Tag: func(ctx context.Context, info TagRenderInfo) (content.Node, error) {
			tags++
			if info.IsMaxTag {
				if info.Index.IsSet() || !info.Value.IsUndefined() || !info.Key.IsUndefined() || !info.Title.IsUndefined() || !info.Option.IsUndefined() || info.OnClose != nil || info.Disabled || info.Closable || !renderLabelStringEqual(t, info.Label, `"REST"`) {
					t.Fatal("rest invented ordinary tag arguments", info)
				}
			} else {
				if index, ok := info.Index.Get(); !ok || index != 0 || !renderLabelStringEqual(t, info.Label, `"😀..."`) || info.OnClose == nil {
					t.Fatal(info)
				}
				raw, err := info.OnClose.JSON(ctx)
				if err != nil || !bytes.Contains(raw, []byte(`"action":"remove","value":{"kind":"string","scalar":"a"}`)) {
					t.Fatal(string(raw), err)
				}
			}
			return info.Label.Content(), nil
		}})
	if err != nil {
		t.Fatal(err)
	}
	a := rendererSlot{Key: "selection:0", Kind: "tag", Index: pointer(0), Path: []int{0}, Value: rendererValue(t, `"a"`), Label: rendererValue(t, `"Alpha"`), Closable: true, Omitted: []rendererSlot{}}
	b := rendererSlot{Key: "selection:1", Kind: "label", Index: pointer(1), Path: []int{1}, Value: rendererValue(t, `"b"`), Label: rendererValue(t, `"Bee"`), Closable: true, Omitted: []rendererSlot{}}
	request := rendererRequest{Version: "v1", Role: "selection", Slots: []rendererSlot{a, {Key: "rest", Kind: "rest", IsMaxTag: true, Omitted: []rendererSlot{b}}}}
	response := rendererHTTP(t, r, request)
	if response.Code != 200 || labels != 2 || tags != 2 || rest != 1 || !strings.Contains(response.Body.String(), "😀...") {
		t.Fatal(response.Code, labels, tags, rest, response.Body.String())
	}
}

func TestRendererPopupMayOmitOriginAndRejectsTwoLiveOrigins(t *testing.T) {
	for _, mode := range []string{"null", "footer", "origin", "duplicate"} {
		t.Run(mode, func(t *testing.T) {
			calls := 0
			r, err := NewRenderer("/select/popup", Props[*string]{Ref: NewRef("popup")}, RendererConfig{Version: "v1", Popup: func(_ context.Context, info PopupRenderInfo) (content.Node, error) {
				calls++
				switch mode {
				case "null":
					return content.Null(), nil
				case "footer":
					return content.Text("footer only"), nil
				case "origin":
					return content.View(info.Origin()), nil
				default:
					return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
						if err := info.Origin().Render(ctx, w); err != nil {
							return err
						}
						return info.Origin().Render(ctx, w)
					})), nil
				}
			}})
			if err != nil {
				t.Fatal(err)
			}
			response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "popup", Search: "find", Slots: []rendererSlot{{Key: "popup", Kind: "popup", Omitted: []rendererSlot{}}}})
			if calls != 1 {
				t.Fatal(calls)
			}
			if mode == "duplicate" {
				if response.Code < 400 {
					t.Fatal("two origins accepted")
				}
				return
			}
			if response.Code != 200 {
				t.Fatal(response.Code, response.Body.String())
			}
			wire, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
			if err != nil {
				t.Fatal(err)
			}
			count := strings.Count(wire.Fragments[0].Html, "data-antgo-select-render-origin")
			if mode == "origin" && count != 1 || mode != "origin" && count != 0 {
				t.Fatal("origin was duplicated or silently restored", wire.Fragments[0].Html)
			}
		})
	}
}

func TestRendererInitialSSRDoesNotRenderWindowOrHiddenSelectionBodies(t *testing.T) {
	labels, tags, optionCalls, popupCalls, rendered := 0, 0, 0, 0, 0
	r, err := NewRenderer("/select/initial", Props[[]string]{Ref: NewRef("initial"), Mode: Multiple, DefaultValue: option.Some([]string{"a", "b"}), MaxTagCount: 1, Options: []Option{{Value: "a", Label: content.Text("Alpha")}, {Value: "b", Label: content.Text("Bee")}}}, RendererConfig{Version: "v1",
		Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
			labels++
			return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
				rendered++
				_, err := io.WriteString(w, "actual label")
				return err
			})), nil
		},
		Tag: func(_ context.Context, info TagRenderInfo) (content.Node, error) {
			tags++
			return info.Label.Content(), nil
		},
		Option: func(_ context.Context, info OptionRenderInfo) (content.Node, error) {
			optionCalls++
			return info.DefaultLabel, nil
		},
		Popup: func(_ context.Context, info PopupRenderInfo) (content.Node, error) {
			popupCalls++
			return content.View(info.Origin()), nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	var initial rendererInitial
	component := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		fields, _ := (FieldNames{}).resolved()
		raw, _ := json.Marshal(r.state.data.Records)
		selection, err := prepareSelection(ctx, raw, r.state.data.Metadata, fields, json.RawMessage(`["a","b"]`), false, "", true, "", resolvedSearch{filter: true}, nil, nil, false, plainFixtureCodec(t, json.RawMessage(`["a","b"]`)))
		if err != nil {
			return err
		}
		initial, err = r.state.prepareInitial(ctx, selection, true, json.RawMessage(`1`), false, "", nil)
		if err != nil {
			return err
		}
		if err = initial.Selection[0].TagContent.Render(ctx, w); err != nil {
			return err
		}
		if err = initial.Rest.Render(ctx, w); err != nil {
			return err
		}
		return initial.Banks.Render(ctx, w)
	})
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if labels != 2 || tags != 2 || optionCalls != 0 || popupCalls != 0 || rendered != 1 || len(initial.Selection) != 1 || strings.Count(body.String(), "actual label") != 1 || strings.Count(body.String(), "data-antgo-select-render-frame=") != 3 || strings.Count(body.String(), "data-antgo-select-render-input=") != 2 {
		t.Fatal(labels, tags, optionCalls, popupCalls, rendered, body.String())
	}
	if !reflect.DeepEqual(initial.Selection[0].SourcePath, []int{0}) {
		t.Fatal(initial.Selection[0])
	}
}

func TestRendererReusesOneDisplayLabelAcrossShownAndOmittedSlots(t *testing.T) {
	labels := 0
	r, err := NewRenderer("/select/shared-label", Props[[]string]{Ref: NewRef("shared-label"), Mode: Multiple, Options: []Option{{Value: "a", Label: content.Text("Alpha")}}}, RendererConfig{Version: "v1", Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
		labels++
		if info.Closable {
			t.Fatal("Label callback received a Tag-only close interaction")
		}
		return content.Bool(false), nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	shown := rendererSlot{Key: "selection:0", Kind: "label", Index: pointer(0), Path: []int{0}, Value: rendererValue(t, `"a"`), Label: rendererValue(t, `"Alpha"`), Closable: true, Omitted: []rendererSlot{}}
	omitted := shown
	omitted.Closable = false
	request := rendererRequest{Version: "v1", Role: "selection", Slots: []rendererSlot{shown, {Key: "rest", Kind: "rest", Label: rendererValue(t, `"+ 1 ..."`), IsMaxTag: true, Omitted: []rendererSlot{omitted}}}}
	response := rendererHTTP(t, r, request)
	if response.Code != 200 || labels != 1 {
		t.Fatal(response.Code, labels, response.Body.String())
	}
	wire, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	metadata := regexp.MustCompile(`data-antgo-select-render-label="([^"]+)"`).FindStringSubmatch(wire.Fragments[0].Html)
	if len(metadata) != 2 {
		t.Fatal("missing display metadata", wire.Fragments[0].Html)
	}
	label, err := protocol.Decode[protocol.ContentNode]("ContentNode", []byte(html.UnescapeString(metadata[1])))
	if err != nil || label.Kind != "bool" || label.Boolean == nil || *label.Boolean {
		t.Fatal("false display metadata was lost", wire.Fragments[0].Html)
	}
	omitted.Label = rendererValue(t, `"other snapshot"`)
	request.Slots[1].Omitted = []rendererSlot{omitted}
	if err = r.state.validateRequest(request); err == nil {
		t.Fatal("inconsistent snapshots shared one display cache entry")
	}
}

func TestRendererInitialOptionOnlyKeepsPlainSelectionAndIsolatesBanks(t *testing.T) {
	r, err := NewRenderer("/select/option-only", Props[*string]{Ref: NewRef("option-only"), Options: []Option{{Value: "a", Label: content.Text("Alpha")}}}, RendererConfig{Version: "v1", Option: func(_ context.Context, info OptionRenderInfo) (content.Node, error) { return info.DefaultLabel, nil }})
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	var initial rendererInitial
	component := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = compact.With(control.WithStatus(ctx, &control.Status{ID: "outer-status", HasFeedback: true}), &protocol.CompactContext{Size: "small", Orientation: "horizontal", First: true, Last: true})
		fields, _ := (FieldNames{}).resolved()
		raw, _ := json.Marshal(r.state.data.Records)
		selection, err := prepareSelection(ctx, raw, r.state.data.Metadata, fields, json.RawMessage(`"a"`), false, "", false, "", resolvedSearch{filter: true}, nil, nil, false, plainFixtureCodec(t, json.RawMessage(`"a"`)))
		if err != nil {
			return err
		}
		initial, err = r.state.prepareInitial(ctx, selection, false, nil, false, "", nil)
		if err != nil {
			return err
		}
		return initial.Banks.Render(ctx, w)
	})
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if len(initial.Selection) != 1 || initial.Selection[0].Content != nil || initial.Selection[0].RenderKey != "" || strings.Contains(body.String(), "data-antgo-select-render-slot=") || strings.Contains(body.String(), "compact") {
		t.Fatal("ordinary selection or bank inherited an unrelated renderer/layout", initial, body.String())
	}
}

func TestRendererIntegratedSSRUsesOneActualBodyAndOnlyMetadataSources(t *testing.T) {
	calls := 0
	selected := "a"
	r, err := NewRenderer("/select/body-once", Props[*string]{Ref: NewRef("body-once"), DefaultValue: option.Some(&selected), Options: []Option{{Value: "a", Label: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		if compact.Current(ctx) != nil || control.CurrentStatus(ctx) != nil || render.RegionID(ctx) != "body-once-root-render-selection" {
			t.Fatal("Go label did not receive native isolated bank context")
		}
		_, err := io.WriteString(w, `<b id="one-actual-body">label</b>`)
		return err
	}))}}}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	wire, body := modelWire(t, r.Select())
	if calls != 1 || wire.Renderer == nil || wire.Renderer.Version != "v1" || wire.PreparedContent || strings.Count(body, `id="one-actual-body"`) != 1 || strings.Count(body, "data-antgo-select-render-slot=") != 1 || !strings.Contains(body, `data-antgo-select-render-key="selection:0"`) {
		t.Fatal(calls, wire.Renderer, body)
	}
}

func TestRendererLabelReceivesRawNullishAndOnlyNullishResultsFallback(t *testing.T) {
	type labelled struct {
		Value string      `json:"value"`
		Label value.Value `json:"label"`
	}
	for _, rawKind := range []string{"undefined", "null"} {
		for _, tc := range []struct {
			name                  string
			returned              content.Node
			text                  string
			hasValue, truncatable bool
		}{
			{"undefined result", content.Node{}, "missing", true, true},
			{"null result", content.Null(), "missing", true, true},
			{"false result", content.Bool(false), "", true, false},
			{"zero result", content.Number(0), "0", true, true},
			{"empty result", content.Text(""), "", false, true},
		} {
			t.Run(rawKind+"/"+tc.name, func(t *testing.T) {
				selection, _, _ := modelSelection(t, labelled{Value: "missing", Label: computedModelValue(t, `{"kind":"`+rawKind+`"}`)}, true, false)
				calls := 0
				r, err := NewRenderer("/select/nullish", Props[*string]{Ref: NewRef("nullish")}, RendererConfig{Version: "v1", Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
					calls++
					want := ""
					if rawKind == "null" {
						want = "null"
					}
					if info.DefaultLabel.Kind() != want {
						t.Fatal("labelRender received fallback value instead of original nullish label", info.DefaultLabel.Kind(), want)
					}
					return tc.returned, nil
				}})
				if err != nil {
					t.Fatal(err)
				}
				initial, err := r.state.prepareInitial(t.Context(), selection, false, nil, false, "", nil)
				if err != nil {
					t.Fatal(err)
				}
				if calls != 1 || len(initial.Selection) != 1 || initial.Selection[0].Text != tc.text || initial.Selection[0].HasValue != tc.hasValue || initial.Selection[0].Truncatable != tc.truncatable || initial.Selection[0].Title != tc.text || initial.Selection[0].TitleSet != tc.truncatable {
					t.Fatal(calls, initial.Selection)
				}
				var body bytes.Buffer
				if err = initial.Selection[0].Content.Render(t.Context(), &body); err != nil {
					t.Fatal(err)
				}
				if body.String() != tc.text {
					t.Fatal("display body differs from native nullish/scalar result", body.String(), tc.text)
				}
			})
		}
	}
}

func TestRendererSourceMatchingPreservesJavaScriptUTF16StringIdentity(t *testing.T) {
	r, err := NewRenderer("/select/utf16", Props[*string]{Ref: NewRef("utf16"), Options: []Option{
		{Data: json.RawMessage(`{"value":"\ud800","label":"lone surrogate"}`)},
		{Data: json.RawMessage(`{"value":"\ufffd","label":"replacement"}`)},
		{Data: json.RawMessage(`{"value":"\u0061","label":"escaped a"}`)},
	}}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		raw  string
		path int
	}{{`"\ud800"`, 0}, {`"�"`, 1}, {`"a"`, 2}} {
		source, exists, err := r.state.source(rendererSlot{Value: rendererValue(t, tc.raw)}, false)
		if err != nil || !exists || !reflect.DeepEqual(source.path, []int{tc.path}) {
			t.Fatal(tc, source.path, exists, err)
		}
	}
	original, err := rendererJSONValue(r.state.byPath["0"].record["value"])
	if err != nil {
		t.Fatal(err)
	}
	raw, err := original.JSON()
	if err != nil || string(raw) != `"\ud800"` {
		t.Fatal("source callback string was decoded through lossy Go runes", string(raw), err)
	}
}

func TestRendererReturningDefaultArrayKeepsArrayDisplaySemantics(t *testing.T) {
	type labelled struct {
		Value string      `json:"value"`
		Label value.Value `json:"label"`
	}
	for _, tc := range []struct {
		raw, text string
		hasValue  bool
	}{{`[]`, "", false}, {`[null]`, "", false}, {`[""]`, "", false}, {`[false]`, "", true}, {`["a",["b"]]`, "ab", true}} {
		t.Run(tc.raw, func(t *testing.T) {
			selection, _, _ := modelSelection(t, labelled{Value: "missing", Label: rendererValue(t, tc.raw)}, true, false)
			calls := 0
			r, err := NewRenderer("/select/default-array", Props[*string]{Ref: NewRef("default-array")}, RendererConfig{Version: "v1", Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
				calls++
				return info.DefaultLabel, nil
			}})
			if err != nil {
				t.Fatal(err)
			}
			initial, err := r.state.prepareInitial(t.Context(), selection, false, nil, false, "", nil)
			if err != nil {
				t.Fatal(err)
			}
			if calls != 1 || len(initial.Selection) != 1 || initial.Selection[0].Text != tc.text || initial.Selection[0].HasValue != tc.hasValue || initial.Selection[0].Truncatable || initial.Selection[0].TitleSet {
				t.Fatal("default array was replaced by element display semantics", calls, initial.Selection)
			}
			var body bytes.Buffer
			if err = initial.Selection[0].Content.Render(t.Context(), &body); err != nil {
				t.Fatal(err)
			}
			if body.String() != tc.text {
				t.Fatal(body.String(), tc.text)
			}
			node, err := rendererNode(rendererValue(t, tc.raw))
			if err != nil {
				t.Fatal(err)
			}
			raw, err := rendererDisplayJSON(node)
			if err != nil {
				t.Fatal(err)
			}
			var metadata struct {
				Kind  string      `json:"kind"`
				Value value.Value `json:"value"`
			}
			if err = json.Unmarshal(raw, &metadata); err != nil || metadata.Kind != "array" {
				t.Fatal(string(raw), err)
			}
			plain, err := metadata.Value.JSON()
			if err != nil || string(plain) != tc.raw {
				t.Fatal("array metadata lost the original display value", string(plain), tc.raw, err)
			}
		})
	}
}

func TestRendererRejectsComputedArrayAllocationBeyondTheRequestBudget(t *testing.T) {
	calls := 0
	r, err := NewRenderer("/select/budget", Props[*string]{Ref: NewRef("budget")}, RendererConfig{Version: "v1", Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
		calls++
		return info.DefaultLabel, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	request := rendererRequest{Version: "v1", Role: "selection", Slots: []rendererSlot{{Key: "selection:0", Kind: "label", Index: pointer(0), Value: rendererValue(t, `"missing"`), Label: computedModelValue(t, `{"kind":"array","array":{"length":4294967295,"items":{}}}`), Omitted: []rendererSlot{}}}}
	if err = r.state.validateRequest(request); err == nil || !strings.Contains(err.Error(), "size limit") || calls != 0 {
		t.Fatal("small DTO authorized an unbounded logical array", err, calls)
	}
}

func TestRendererSyntheticTagsUseNativeMappedOwnFields(t *testing.T) {
	for _, fields := range []FieldNames{{}, {Value: "id", Label: "text"}} {
		for _, tc := range []struct{ name, rawValue, rawLabel, expectedLabel string }{
			{"new search", "\"new\"", "\"new\"", "\"new\""},
			{"selected numeric", "0", "\"zero label\"", "\"zero label\""},
			{"selected undefined", "", "", ""},
			{"selected null", "null", "null", "null"},
			{"selected array label", "\"array\"", "[\"A\",[\"B\"],false,null]", "[\"A\",[\"B\"],false,null]"},
		} {
			t.Run(fields.Value+"/"+tc.name, func(t *testing.T) {
				v, err := rendererJSONValue(json.RawMessage(tc.rawValue))
				if err != nil {
					t.Fatal(err)
				}
				label, err := rendererJSONValue(json.RawMessage(tc.rawLabel))
				if err != nil {
					t.Fatal(err)
				}
				wantLabel, err := rendererJSONValue(json.RawMessage(tc.expectedLabel))
				if err != nil {
					t.Fatal(err)
				}
				resolved, _ := fields.resolved()
				calls := 0
				r, err := NewRenderer("/select/synthetic-tags", Props[[]value.Value]{Ref: NewRef("synthetic-tags"), Mode: Tags, FieldNames: fields, Options: []Option{{Value: "captured", Label: content.Text("Captured")}}}, RendererConfig{Version: "v1", Option: func(_ context.Context, info OptionRenderInfo) (content.Node, error) {
					calls++
					gotValue, ownValue, e := info.Option.Lookup(resolved.Value)
					if e != nil || !ownValue {
						t.Fatal("native value property was omitted", ownValue, e)
					}
					gotLabel, ownLabel, e := info.Option.Lookup(resolved.Label)
					if e != nil || !ownLabel {
						t.Fatal("native label property was omitted", ownLabel, e)
					}
					gotRaw, _ := gotValue.MarshalJSON()
					wantRaw, _ := v.MarshalJSON()
					if !bytes.Equal(gotRaw, wantRaw) {
						t.Fatal("synthetic value changed", string(gotRaw), string(wantRaw))
					}
					gotRaw, _ = gotLabel.MarshalJSON()
					wantRaw, _ = wantLabel.MarshalJSON()
					if !bytes.Equal(gotRaw, wantRaw) {
						t.Fatal("synthetic merged label changed", string(gotRaw), string(wantRaw))
					}
					for _, name := range []string{"key", "title", "disabled"} {
						if _, own, e := info.Option.Lookup(name); e != nil || own {
							t.Fatal("synthetic option invented a field", name, own, e)
						}
					}
					if !info.Title.IsUndefined() || info.Index != 7 {
						t.Fatal(info)
					}
					keyRaw, _ := info.Key.MarshalJSON()
					if resolved.Value == "value" && !v.IsUndefined() {
						wantRaw, _ = v.MarshalJSON()
					} else {
						wantRaw = []byte(`{"kind":"string","scalar":"rc-index-key-7"}`)
					}
					if !bytes.Equal(keyRaw, wantRaw) {
						t.Fatal("native literal key/value fallback changed", string(keyRaw), string(wantRaw))
					}
					return info.DefaultLabel, nil
				}})
				if err != nil {
					t.Fatal(err)
				}
				response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "window", Search: "new", Slots: []rendererSlot{{Key: "option:tag:7", Kind: "option", Index: pointer(7), Value: v, Label: label, Omitted: []rendererSlot{}}}})
				if response.Code != 200 || calls != 1 {
					t.Fatal(response.Code, calls, response.Body.String())
				}
				wire, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
				if err != nil {
					t.Fatal(err)
				}
				if len(wire.Fragments) != 1 || wire.Fragments[0].Region != r.state.banks["window"] {
					t.Fatal(wire)
				}
			})
		}
	}
}

func TestRendererMissingSelectedTagKeepsItsSyntheticOptionAndLabelPipeline(t *testing.T) {
	labels, tags := 0, 0
	r, err := NewRenderer("/select/missing-tag", Props[[]value.Value]{Ref: NewRef("missing-tag"), Mode: Tags, FieldNames: FieldNames{Value: "id", Label: "text"}}, RendererConfig{Version: "v1",
		Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
			labels++
			v, own, e := info.Option.Lookup("id")
			if e != nil || !own || !v.IsUndefined() {
				t.Fatal(v, own, e)
			}
			label, own, e := info.Option.Lookup("text")
			if e != nil || !own || label.Kind() != "array" {
				t.Fatal(label, own, e)
			}
			return info.DefaultLabel, nil
		},
		Tag: func(_ context.Context, info TagRenderInfo) (content.Node, error) {
			tags++
			if info.IsMaxTag || info.OnClose == nil {
				t.Fatal(info)
			}
			return info.Label.Content(), nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "selection", Slots: []rendererSlot{{Key: "selection:0", Kind: "tag", Index: pointer(0), Label: rendererValue(t, `["tag",[" label"]]`), Closable: true, Omitted: []rendererSlot{}}}})
	if response.Code != 200 || labels != 1 || tags != 1 {
		t.Fatal(response.Code, labels, tags, response.Body.String())
	}
}

func TestRendererRejectsUntrustedSyntheticTagsBeforeCallbacks(t *testing.T) {
	for _, mode := range []Mode{Single, Multiple, Tags} {
		calls := 0
		r, err := NewRenderer("/select/reject-synthetic", Props[[]value.Value]{Ref: NewRef("reject-synthetic"), Mode: mode, Options: []Option{{Value: "captured", Label: content.View(templ.Raw("trusted Go source"))}}}, RendererConfig{Version: "v1", Option: func(_ context.Context, info OptionRenderInfo) (content.Node, error) {
			calls++
			return info.DefaultLabel, nil
		}})
		if err != nil {
			t.Fatal(err)
		}
		base := rendererSlot{Key: "option:tag:3", Kind: "option", Index: pointer(3), Value: rendererValue(t, `"missing"`), Label: rendererValue(t, `"label"`), Omitted: []rendererSlot{}}
		variants := []rendererSlot{}
		if mode != Tags {
			variants = append(variants, base)
		}
		for _, raw := range []string{`{"content":"reject-synthetic-root-label-0"}`, `[{"content":"reject-synthetic-root-label-0"}]`, `{"ordinary":"object"}`} {
			slot := base
			slot.Label = rendererValue(t, raw)
			variants = append(variants, slot)
		}
		badPath := base
		badPath.Path = []int{99}
		variants = append(variants, badPath)
		mismatch := base
		mismatch.Path = []int{0}
		variants = append(variants, mismatch)
		captured := base
		captured.Value = rendererValue(t, `"captured"`)
		variants = append(variants, captured)
		for _, slot := range variants {
			response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "window", Slots: []rendererSlot{slot}})
			if response.Code < 400 || calls != 0 {
				t.Fatal("untrusted tag executed Go", mode, response.Code, calls, response.Body.String())
			}
		}
	}
}

func TestRendererSearchTagKeepsSyntheticDataWhenCapturedValueWasFilteredOut(t *testing.T) {
	for _, disabled := range []bool{false, true} {
		calls := 0
		r, err := NewRenderer("/select/search-tag", Props[[]string]{Ref: NewRef("search-tag"), Mode: Tags, FieldNames: FieldNames{Value: "id", Label: "text"}, Options: []Option{{Data: map[string]any{"id": "x", "text": "Beta", "disabled": disabled, "business": "captured-only"}}}}, RendererConfig{Version: "v1", Option: func(_ context.Context, info OptionRenderInfo) (content.Node, error) {
			calls++
			label, own, e := info.Option.Lookup("text")
			if e != nil || !own {
				t.Fatal(own, e)
			}
			var text string
			if e = label.Decode(&text); e != nil || text != "x" {
				t.Fatal("synthetic search tag was replaced by the captured option", text, e)
			}
			if _, own, e = info.Option.Lookup("business"); e != nil || own {
				t.Fatal("captured business data escaped into synthetic tag", own, e)
			}
			return info.DefaultLabel, nil
		}})
		if err != nil {
			t.Fatal(err)
		}
		slot := rendererSlot{Key: "option:tag:0", Kind: "option", Index: pointer(0), Value: rendererValue(t, `"x"`), Label: rendererValue(t, `"x"`), Omitted: []rendererSlot{}}
		response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "window", Search: "x", Slots: []rendererSlot{slot}})
		if disabled {
			if response.Code < 400 || calls != 0 {
				t.Fatal("disabled captured option created an eligible search tag", response.Code, calls)
			}
		} else if response.Code != 200 || calls != 1 {
			t.Fatal(response.Code, calls, response.Body.String())
		}
		for _, change := range []func(*rendererSlot){func(s *rendererSlot) { s.Label = rendererValue(t, `{"content":"forged"}`) }, func(s *rendererSlot) { s.Label = rendererValue(t, `"different"`) }} {
			bad := slot
			change(&bad)
			before := calls
			response = rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "window", Search: "x", Slots: []rendererSlot{bad}})
			if response.Code < 400 || calls != before {
				t.Fatal("invalid captured-value synthetic executed Go", response.Code, calls, before)
			}
		}
	}
}

func TestRendererSyntheticTagKeyUsesLiteralFieldsAfterMapping(t *testing.T) {
	calls := 0
	r, err := NewRenderer("/select/tag-literal-key", Props[[]string]{Ref: NewRef("tag-literal-key"), Mode: Tags, FieldNames: FieldNames{Value: "id", Label: "value"}}, RendererConfig{Version: "v1", Option: func(_ context.Context, info OptionRenderInfo) (content.Node, error) {
		calls++
		var key string
		if err := info.Key.Decode(&key); err != nil || key != "literal-label-value" {
			t.Fatal("key incorrectly used mapped value", key, err)
		}
		var v string
		if err := info.Value.Decode(&v); err != nil || v != "tag" {
			t.Fatal(v, err)
		}
		return info.DefaultLabel, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "window", Slots: []rendererSlot{{Key: "option:tag:3", Kind: "option", Index: pointer(3), Value: rendererValue(t, `"tag"`), Label: rendererValue(t, `"literal-label-value"`), Omitted: []rendererSlot{}}}})
	if response.Code != 200 || calls != 1 {
		t.Fatal(response.Code, calls, response.Body.String())
	}
}

func exactMarkerValue(t *testing.T, body string, owner string) value.Value {
	t.Helper()
	match := regexp.MustCompile(`<span data-antgo-select-render-text="([^"]+)" data-antgo-select-render-text-value="([^"]+)"`).FindStringSubmatch(body)
	if len(match) != 3 || html.UnescapeString(match[1]) != owner {
		t.Fatal("missing or misowned exact text carrier", body)
	}
	var v value.Value
	if err := json.Unmarshal([]byte(html.UnescapeString(match[2])), &v); err != nil {
		t.Fatal(err)
	}
	if v.Kind() != "string" {
		t.Fatal(v.Kind())
	}
	return v
}

func TestRendererTagUTF16ValueAndContentAreExactThroughHTTPAndSSR(t *testing.T) {
	for _, tc := range []struct {
		name, rawLabel, want string
		max                  float64
	}{{"split-pair", `"L😀"`, `"L\ud83d..."`, 2}, {"raw-lone", `"\ud800"`, `"\ud800"`, 2}} {
		for _, customTag := range []bool{false, true} {
			t.Run(tc.name+fmt.Sprint(customTag), func(t *testing.T) {
				labelCalls, tagCalls := 0, 0
				cfg := RendererConfig{Version: "v1", Label: func(_ context.Context, info LabelRenderInfo) (content.Node, error) {
					labelCalls++
					return info.DefaultLabel, nil
				}}
				if customTag {
					cfg.Tag = func(_ context.Context, info TagRenderInfo) (content.Node, error) {
						tagCalls++
						if info.Label.Kind() != "text" || !renderLabelStringEqual(t, info.Label, tc.want) {
							v, e := info.Label.Value()
							raw, _ := v.MarshalJSON()
							t.Fatal("callback lost UTF16 before rendering", info.Label.Kind(), string(raw), e)
						}
						return info.Label.Content(), nil
					}
				}
				options := []Option{{Data: json.RawMessage(`{"value":"a","label":` + tc.rawLabel + `}`)}}
				r, err := NewRenderer("/select/exact-text", Props[[]string]{Ref: NewRef("exact-text"), Mode: Multiple, DefaultValue: option.Some([]string{"a"}), MaxTagTextLength: option.Some(tc.max), Options: options}, cfg)
				if err != nil {
					t.Fatal(err)
				}
				kind := "label"
				if customTag {
					kind = "tag"
				}
				response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "selection", Slots: []rendererSlot{{Key: "selection:0", Kind: kind, Index: pointer(0), Path: []int{0}, Value: rendererValue(t, `"a"`), Label: rendererValue(t, tc.rawLabel), Closable: true, Omitted: []rendererSlot{}}}})
				if response.Code != 200 {
					t.Fatal(response.Code, response.Body.String())
				}
				wire, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
				if err != nil {
					t.Fatal(err)
				}
				v := exactMarkerValue(t, wire.Fragments[0].Html, "exact-text-root")
				raw, e := v.JSON()
				if e != nil || rendererStringKey(raw) != rendererStringKey([]byte(tc.want)) {
					t.Fatal("HTTP content lost exact UTF16", string(raw), e)
				}
				metadata := regexp.MustCompile(`data-antgo-select-render-label="([^"]+)"`).FindStringSubmatch(wire.Fragments[0].Html)
				if len(metadata) != 2 {
					t.Fatal(wire.Fragments[0].Html)
				}
				var display struct {
					Kind string          `json:"kind"`
					Text json.RawMessage `json:"text"`
				}
				if err = json.Unmarshal([]byte(html.UnescapeString(metadata[1])), &display); err != nil || display.Kind != "text" || rendererStringKey(display.Text) != rendererStringKey([]byte(tc.rawLabel)) {
					t.Fatal("private exact text became element display metadata", display, err)
				}
				_, body := modelWire(t, r.Select())
				v = exactMarkerValue(t, body, "exact-text-root")
				raw, e = v.JSON()
				if e != nil || rendererStringKey(raw) != rendererStringKey([]byte(tc.want)) {
					t.Fatal("SSR content lost exact UTF16", string(raw), e)
				}
				wantTags := 0
				if customTag {
					wantTags = 2
				}
				if labelCalls != 2 || tagCalls != wantTags {
					t.Fatal("exact text reexecuted a renderer", labelCalls, tagCalls)
				}
			})
		}
	}
}

func TestRenderLabelPreservesScalarArrayAndGoElementKinds(t *testing.T) {
	array, err := rendererNode(rendererValue(t, `["A",null,false]`))
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		node            content.Node
		kind, valueKind string
		opaque          bool
	}{{content.Node{}, "", "undefined", false}, {content.Null(), "null", "null", false}, {content.Bool(false), "bool", "boolean", false}, {content.Number(0), "number", "number", false}, {content.Text("complete 😀"), "text", "string", false}, {array, "view", "array", false}, {content.View(templ.Raw("<b>Go</b>")), "view", "", true}} {
		label := RenderLabel{node: tc.node, owner: "owner"}
		if label.Kind() != tc.kind {
			t.Fatal(label.Kind(), tc.kind)
		}
		v, err := label.Value()
		if tc.opaque {
			if err == nil {
				t.Fatal("Go element invented a serialized JavaScript value")
			}
			continue
		}
		if err != nil || v.Kind() != tc.valueKind {
			t.Fatal(v.Kind(), tc.valueKind, err)
		}
		if label.Content().Kind() != tc.node.Kind() {
			t.Fatal("ordinary label changed its content kind")
		}
	}
}

func TestRendererPopupOriginReportsItsActualProviderContext(t *testing.T) {
	r, err := NewRenderer("/select/origin-context", Props[*string]{Ref: NewRef("origin-context")}, RendererConfig{Version: "v1", Popup: func(_ context.Context, info PopupRenderInfo) (content.Node, error) {
		return content.View(config.Provider(config.Props{ID: "nested-popup-theme", Theme: &theme.Config{Token: theme.Token{"fontSize": 18}}}, info.Origin())), nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "popup", Slots: []rendererSlot{{Key: "popup", Kind: "popup", Omitted: []rendererSlot{}}}})
	if response.Code != 200 {
		t.Fatal(response.Code, response.Body.String())
	}
	wire, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	body := wire.Fragments[0].Html
	match := regexp.MustCompile(`data-antgo-select-render-origin="origin-context-root" data-antgo-theme="([^"]+)" data-antgo-layout="([^"]+)"`).FindStringSubmatch(body)
	if len(match) != 3 || html.UnescapeString(match[1]) != "nested-popup-theme" {
		t.Fatal("Origin used the outer Select scope", body)
	}
	layout, err := protocol.Decode[protocol.LayoutContext]("LayoutContext", []byte(html.UnescapeString(match[2])))
	if err != nil || layout.Compact != nil {
		t.Fatal(layout, err)
	}
	if len(wire.Fragments[0].Themes) != 1 || wire.Fragments[0].Themes[0].Definition.Id != "nested-popup-theme" {
		t.Fatal(wire.Fragments[0].Themes)
	}
}
