package progress_test

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"math"

	"github.com/haokejie/antgo-ui/internal/docsite/demos"

	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"github.com/a-h/templ"
	"io"

	"os"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func render(t *testing.T, c templ.Component) (string, error) {
	t.Helper()
	r, e := demos.DocContentRegistry()
	if e != nil {
		return "", e
	}
	app, e := antgo.New(antgo.Options{Contents: r})
	if e != nil {
		return "", e
	}
	p, e := app.Prepare(t.Context(), antgo.PageProps{}, c)
	if e != nil {
		return "", e
	}
	var b bytes.Buffer
	e = p.Body().Render(t.Context(), &b)
	return b.String(), e
}

type nativeNode struct {
	Tag      string
	Attrs    map[string]string
	Text     string
	Children []*nativeNode
}

var inert = regexp.MustCompile(`(?s)<template\b[^>]*>.*?</template>`)

func tree(t *testing.T, html string) *nativeNode {
	t.Helper()
	html = inert.ReplaceAllString(html, "")
	d := xml.NewDecoder(strings.NewReader(html))
	d.Strict = false
	d.AutoClose = xml.HTMLAutoClose
	d.Entity = xml.HTMLEntity
	var root *nativeNode
	var stack []*nativeNode
	for {
		tok, err := d.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		switch v := tok.(type) {
		case xml.StartElement:
			attrs := map[string]string{}
			for _, a := range v.Attr {
				attrs[strings.ToLower(a.Name.Local)] = a.Value
			}
			if root == nil && attrs["id"] != "native-progress-root" {
				continue
			}
			n := &nativeNode{Tag: v.Name.Local, Attrs: map[string]string{}}
			for k, x := range attrs {
				if k == "id" && x != "native-progress-root" && x != "native-progress-inner" {
					continue
				}
				if k == "mask" {
					x = "url(#gradient-conic)"
				}
				if k == "stroke" && strings.HasPrefix(x, "url(#") {
					x = "url(#gradient)"
				}
				if strings.HasPrefix(k, "data-antgo-") || k == "style" || k == "xmlns" {
					continue
				}
				if k == "class" {
					cs := []string{}
					for _, cl := range strings.Fields(x) {
						if cl == "native-progress-scope" || cl == "antgo" || strings.HasPrefix(cl, "css-") {
							continue
						}
						cs = append(cs, cl)
					}
					slices.Sort(cs)
					x = strings.Join(cs, " ")
					if x == "" {
						continue
					}
				}
				n.Attrs[k] = x
			}
			if root == nil {
				root = n
			} else {
				stack[len(stack)-1].Children = append(stack[len(stack)-1].Children, n)
			}
			stack = append(stack, n)
		case xml.CharData:
			if len(stack) > 0 {
				stack[len(stack)-1].Text += string(v)
			}
		case xml.EndElement:
			if len(stack) > 0 {
				stack = stack[:len(stack)-1]
				if len(stack) == 0 {
					return root
				}
			}
		}
	}
	t.Fatal("missing native Progress root")
	return nil
}
func TestSSRMatchesIndependentNativeProgress(t *testing.T) {
	b, e := os.ReadFile("../../tests/conformance/progress.json")
	if e != nil {
		t.Fatal(e)
	}
	var fixture struct {
		SSR struct {
			Cases []struct {
				ID, RawHTML string
				Input       struct{ ReferenceOnly bool }
			}
		}
	}
	if e = json.Unmarshal(b, &fixture); e != nil {
		t.Fatal(e)
	}
	if len(fixture.SSR.Cases) != 235 {
		t.Fatal(len(fixture.SSR.Cases))
	}
	for _, c := range fixture.SSR.Cases {
		if c.Input.ReferenceOnly {
			continue
		}
		t.Run(c.ID, func(t *testing.T) {
			s, e := render(t, demos.ProgressNativeAudit(c.ID))
			if e != nil {
				t.Fatal(e)
			}
			actual, native := tree(t, s), tree(t, c.RawHTML)
			if !reflect.DeepEqual(actual, native) {
				a, _ := json.Marshal(actual)
				n, _ := json.Marshal(native)
				t.Errorf("actual %s\nnative %s", a, n)
			}
		})
	}
}

func TestChildrenAreNeverExecuted(t *testing.T) {
	called := false
	_, e := render(t, progress.New(progress.Props{}, templ.ComponentFunc(func(context.Context, io.Writer) error { called = true; return nil })))
	if e != nil || called {
		t.Fatal(e, called)
	}
}

func TestFormatContractAndSingleContentPreparation(t *testing.T) {
	for _, kind := range []progress.Type{progress.Line, progress.Circle, progress.Dashboard} {
		for _, size := range []int{20, 120} {
			calls, renders := 0, 0
			node := progress.New(progress.Props{Type: kind, Size: size, Percent: option.Some(float64(120)), Success: &progress.SuccessOptions{Percent: option.Some(float64(-20))}, Format: func(p, s float64) content.Node {
				calls++
				if p != 100 || s != 0 {
					t.Fatalf("unclamped callback %v/%v", p, s)
				}
				return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
					renders++
					return input.New(input.Props{ID: "owned-format-child", DefaultValue: option.Some("draft")}).Render(ctx, w)
				}))
			}})
			html, e := render(t, node)
			if e != nil || calls != 1 || renders != 1 || strings.Count(html, `id="owned-format-child"`) != 1 {
				t.Fatal(kind, size, e, calls, renders)
			}
		}
	}
	called := false
	if _, e := render(t, progress.New(progress.Props{ShowInfo: option.Some(false), Format: func(float64, float64) content.Node { called = true; return content.Text("never") }})); e != nil || called {
		t.Fatal(e, called)
	}
}
func TestSemanticPropsKeepNativeDefaultsAndRawValues(t *testing.T) {
	called := 0
	_, e := render(t, progress.New(progress.Props{Percent: option.Some(float64(170)), ResolveSemantic: func(i semantic.Info) semantic.Slots {
		p, ok := i.Props.(progress.Props)
		if !ok {
			t.Fatal(i)
		}
		called++
		if p.Type != progress.Line || p.Size != "medium" || p.Percent.Or(0) != 170 || !p.ShowInfo.Or(false) || p.PercentPosition != (progress.PercentPosition{}) || p.Status != "" {
			t.Fatalf("incorrect semantic props %+v", p)
		}
		return semantic.Slots{}
	}}))
	if e != nil || called != 1 {
		t.Fatal(e, called)
	}
}
func TestInvalidProgressContractAndLocalGoCallbackBoundary(t *testing.T) {
	n := state.New("progress-number", float64(25))
	nullable := state.New("progress-null-number", struct {
		Value *float64 `json:"value"`
	}{})
	cases := []progress.Props{{Type: "bad"}, {Size: "large"}, {Percent: option.Null[float64]()}, {Percent: option.Some(math.NaN())}, {Steps: option.Some(float64(5)), StepOptions: &progress.StepOptions{Count: 5}}, {Type: progress.Circle, Steps: option.Some(2.5)}, {StrokeColor: map[string]string{"0%": "red"}}, {StrokeColor: progress.Gradient{{Position: "0%", Color: "red"}, {Position: "0%", Color: "blue"}}}, {Styles: semantic.Styles{"bad": {"color": "red"}}}, {Style: semantic.Style{"color": "red;display:none"}}, {ID: "a", Ref: progress.NewRef("b")}, {Bind: state.Field[float64](nullable, state.Path("value"))}, {Bind: state.Bind(n), Percent: option.Some(float64(1))}, {Bind: state.Bind(n), Format: func(float64, float64) content.Node { return content.Text("bad") }}, {Bind: state.Bind(n), Rounding: math.Floor}, {Bind: state.Bind(n), ResolveSemantic: func(semantic.Info) semantic.Slots { return semantic.Slots{} }}}
	for i, p := range cases {
		if _, e := render(t, progress.New(p)); e == nil {
			t.Errorf("case %d accepted", i)
		}
	}
	for _, p := range []progress.Props{{Percent: option.Some(1e21)}, {Type: progress.Circle, Size: progress.SizePair{Width: "0x10"}}, {Size: progress.SizePair{Width: "0b10000"}, Steps: option.Some(float64(3))}, {StrokeColor: progress.Gradient{{Position: "\ufeff25%", Color: "red"}, {Position: "100%", Color: "blue"}}}, {Bind: state.Bind(n), FormatTemplate: option.Some("{percent}%")}} {
		if _, e := render(t, progress.New(p)); e != nil {
			t.Fatal(e)
		}
	}
}
func TestProviderProgressWholeObjectAndCallbackBindingAdmission(t *testing.T) {
	n := state.New("progress-provider-number", float64(25))
	registry, e := semantic.NewRegistry(semantic.Definition{Name: "go:progress-callback@1", Component: "Progress", Resolve: func(semantic.Info) semantic.Slots { return semantic.Slots{} }})
	if e != nil {
		t.Fatal(e)
	}
	ref, e := registry.Ref("go:progress-callback@1")
	if e != nil {
		t.Fatal(e)
	}
	app, e := antgo.New(antgo.Options{Semantics: registry})
	if e != nil {
		t.Fatal(e)
	}
	if _, e = app.Prepare(t.Context(), antgo.PageProps{}, config.Provider(config.Props{Progress: &semantic.Config{Resolve: ref}}, progress.New(progress.Props{Bind: state.Bind(n)}))); e == nil {
		t.Fatal("provider callback cannot execute on local numeric updates")
	}
	html, e := render(t, config.Provider(config.Props{Progress: &semantic.Config{Class: "outer-progress"}}, config.Provider(config.Props{Progress: &semantic.Config{}}, progress.New(progress.Props{}))))
	if e != nil || strings.Contains(html, "outer-progress") {
		t.Fatal(e, html)
	}
}

func TestExplicitNilAriaValuePreservesOverrideOwnership(t *testing.T) {
	n := state.New("aria-number", float64(25))
	html, e := render(t, progress.New(progress.Props{ID: "nil-aria", Bind: state.Bind(n), Attrs: templ.Attributes{"aria-valuenow": nil}}))
	if e != nil {
		t.Fatal(e)
	}
	if strings.Contains(html, ` aria-valuenow=`) || !strings.Contains(html, `&#34;ariaNowOverride&#34;:true`) {
		t.Fatal("nil ARIA must omit markup and retain explicit override ownership")
	}
}

func TestBoundGeometryProjectsInitialSegmentsAndChecksOwners(t *testing.T) {
	count := state.Bind(state.New("circle-count", 5.0))
	gap := state.Bind(state.New("circle-gap", 7.0))
	placement := state.Bind(state.New("dashboard-placement", "bottom"))
	body, err := render(t, progress.New(progress.Props{
		Type: progress.Dashboard, BindStepCount: count, BindStepGap: gap,
		BindGapPlacement: placement, BindGapDegree: state.Bind(state.New("dashboard-degree", 50.0)),
	}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(body, "ant-progress-circle-path") != 5 || !strings.Contains(body, "dashboard-degree") || !strings.Contains(body, "circle-gap") {
		t.Fatal("SSR did not use initial segment values and binding paths")
	}
	for name, p := range map[string]progress.Props{
		"duplicate owner":      {Type: progress.Circle, Steps: option.Some(3.0), BindStepCount: count},
		"fraction":             {Type: progress.Circle, BindStepCount: state.Bind(state.New("fraction", 3.5))},
		"null":                 {Type: progress.Circle, BindStepCount: state.Field[float64](state.New("settings", struct{ Count *float64 }{}), state.Path("Count"))},
		"gap without segments": {Type: progress.Circle, BindStepGap: gap},
		"duplicate position":   {Type: progress.Dashboard, GapPlacement: "left", BindGapPlacement: placement},
		"unsupported position": {Type: progress.Dashboard, BindGapPlacement: state.Bind(state.New("bad-placement", "center"))},
		"line":                 {BindStepCount: count},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := render(t, progress.New(p)); err == nil {
				t.Fatal("invalid binding was accepted")
			}
		})
	}
}
