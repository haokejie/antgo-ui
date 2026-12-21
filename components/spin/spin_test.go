package spin_test

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"math"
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
			if root == nil && attrs["id"] != "native-spin-root" {
				continue
			}
			n := &nativeNode{Tag: v.Name.Local, Attrs: map[string]string{}}
			for k, x := range attrs {
				if strings.HasPrefix(k, "data-antgo-") || k == "style" {
					continue
				}
				if k == "class" {
					cs := []string{}
					for _, cl := range strings.Fields(x) {
						if cl == "native-spin" || cl == "antgo" || strings.HasPrefix(cl, "css-") {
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
	t.Fatal("missing native Spin root")
	return nil
}
func TestSSRMatchesIndependentNativeSpin(t *testing.T) {
	b, e := os.ReadFile("../../tests/conformance/spin.json")
	if e != nil {
		t.Fatal(e)
	}
	var fixture struct{ SSR []struct{ ID, HTML string } }
	if e = json.Unmarshal(b, &fixture); e != nil {
		t.Fatal(e)
	}
	if len(fixture.SSR) != 65 {
		t.Fatal(len(fixture.SSR))
	}
	for _, c := range fixture.SSR {
		t.Run(c.ID, func(t *testing.T) {
			s, e := render(t, demos.SpinNativeAudit(c.ID))
			if e != nil {
				t.Fatal(e)
			}
			actual, native := tree(t, s), tree(t, c.HTML)
			if !reflect.DeepEqual(actual, native) {
				a, _ := json.Marshal(actual)
				n, _ := json.Marshal(native)
				t.Errorf("actual %s\nnative %s", a, n)
			}
		})
	}
}
func TestInvalidContractRejectsBeforeLazyChildren(t *testing.T) {
	r, err := demos.DocContentRegistry()
	if err != nil {
		t.Fatal(err)
	}
	plain, err := r.Ref(demos.EmptyContentName)
	if err != nil {
		t.Fatal(err)
	}
	nullable := state.New("nullable-percent", struct {
		Value *float64 `json:"value"`
	}{})
	cases := []spin.Props{{Indicator: content.View(templ.NopComponent)}, {Indicator: content.Builtin("empty.simple")}, {Indicator: content.Use(plain)}, {BindPercent: state.Field[float64](nullable, state.Path("value"))}, {Spinning: option.Null[bool]()}, {Percent: option.Null[float64]()}, {Percent: option.Some(math.NaN())}, {Percent: option.Some(math.Inf(1))}, {Percent: option.Some(float64(1 << 54))}, {Spinning: option.Some(false), Bind: state.Bind(state.New("s", false))}, {AutoPercent: true, Percent: option.Some(float64(0))}, {AutoPercent: true, BindPercent: state.Bind(state.New("p", float64(0)))}, {Size: "invalid"}, {HasChildren: option.Null[bool]()}, {ClassNames: semantic.ClassNames{"bad": "x"}}, {Style: semantic.Style{"color": "red;display:none"}}, {ID: "a", Ref: spin.NewRef("b")}}
	for i, p := range cases {
		called := false
		c := spin.New(p, templ.ComponentFunc(func(context.Context, io.Writer) error { called = true; return nil }))
		if _, e := render(t, c); e == nil || called {
			t.Fatalf("case%d err%v childCalled%v", i, e, called)
		}
	}
}
func TestPreparationSingleRenderAndRootDefaults(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, e := io.WriteString(w, "once"); return e })
	c := spin.New(spin.Props{Spinning: option.Some(false), Description: content.View(child)}, child)
	s, e := render(t, c)
	if e != nil || calls != 2 || strings.Count(s, "once") != 2 {
		t.Fatal(e, calls, s)
	}
	registry, e := content.NewRegistry(content.Definition{Name: "go:spin-test@1", Root: demos.SpinRegisteredIndicator})
	if e != nil {
		t.Fatal(e)
	}
	ref, e := registry.Ref("go:spin-test@1")
	if e != nil {
		t.Fatal(e)
	}
	app, e := antgo.New(antgo.Options{Contents: registry})
	if e != nil {
		t.Fatal(e)
	}
	page, e := app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Spin: &config.SpinConfig{Indicator: content.Use(ref), Config: semantic.Config{Class: "root-default"}}}}, antgo.Group(spin.New(spin.Props{ID: "root-spin"}), config.Provider(config.Props{Spin: &config.SpinConfig{}}, spin.New(spin.Props{ID: "empty-spin"}))))
	if e != nil {
		t.Fatal(e)
	}
	var b bytes.Buffer
	if e = page.Body().Render(t.Context(), &b); e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(b.String(), "root-default") || strings.Count(b.String(), "original-indicator") != 2 || !strings.Contains(b.String(), "ant-spin-dot-item") {
		t.Fatal(b.String())
	}
}
func TestSpinTokensMatchIndependentNativeScopes(t *testing.T) {
	b, e := os.ReadFile("../../tests/conformance/spin.json")
	if e != nil {
		t.Fatal(e)
	}
	var f struct {
		Tokens struct {
			Cases []struct {
				Name          string
				Parent, Local json.RawMessage
				Expected      map[string]any
			}
		}
	}
	if e = json.Unmarshal(b, &f); e != nil {
		t.Fatal(e)
	}
	if len(f.Tokens.Cases) != 55 {
		t.Fatal(len(f.Tokens.Cases))
	}
	for _, c := range f.Tokens.Cases {
		t.Run(c.Name, func(t *testing.T) {
			var parent *theme.Resolved
			if len(c.Parent) > 0 && string(c.Parent) != "null" {
				var p theme.Config
				if e = json.Unmarshal(c.Parent, &p); e != nil {
					t.Fatal(e)
				}
				v, err := theme.Resolve(p, nil)
				if err != nil {
					t.Fatal(err)
				}
				parent = &v
			}
			var local theme.Config
			if e = json.Unmarshal(c.Local, &local); e != nil {
				t.Fatal(e)
			}
			actual, err := theme.Resolve(local, parent)
			if err != nil {
				t.Fatal(err)
			}
			expected := c.Expected
			a, _ := json.Marshal(actual.Components["Spin"])
			n, _ := json.Marshal(expected)
			if string(a) != string(n) {
				t.Fatalf("actual%s native%s", a, n)
			}
		})
	}
}

func TestSemanticCallbacksUseIndependentMergedDiscreteProps(t *testing.T) {
	providerCalls, localCalls := 0, 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:spin-semantic@1", Component: "Spin", Resolve: func(info semantic.Info) semantic.Slots {
		providerCalls++
		p := info.Props.(spin.Props)
		if p.Size != spin.Small || p.Percent.Or(-1) != 37 || p.Description.TextValue() != "legacy" || p.Tip.TextValue() != "legacy" {
			t.Errorf("unexpected normalized props%+v", p)
		}
		p.Style["color"] = "black"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider-state"}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:spin-semantic@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Semantics: registry})
	if err != nil {
		t.Fatal(err)
	}
	node := config.Provider(config.Props{Spin: &config.SpinConfig{Config: semantic.Config{Resolve: ref}}}, spin.New(spin.Props{ID: "semantic", Size: spin.Small, Delay: 80, Percent: option.Some(float64(37)), Description: content.Null(), Tip: content.Text("legacy"), Body: content.Bool(false), Style: semantic.Style{"color": "green"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		localCalls++
		p := info.Props.(spin.Props)
		if p.Style["color"] != "green" {
			t.Error("provider mutated local snapshot")
		}
		name := "idle"
		if p.Spinning.Or(false) {
			name = "active"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": name}}
	}}))
	prepared, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err = prepared.Body().Render(t.Context(), &b); err != nil {
		t.Fatal(err)
	}
	if providerCalls != 2 || localCalls != 2 || !strings.Contains(b.String(), "provider-state idle") {
		t.Fatal(providerCalls, localCalls, b.String())
	}
}

func TestNativeARIAOverrideAndSemanticPercentPresence(t *testing.T) {
	for _, tc := range []struct {
		attrs   templ.Attributes
		busy    string
		present bool
	}{{templ.Attributes{"aria-busy": false}, "false", true}, {templ.Attributes{"ARIA-BUSY": "mixed"}, "mixed", true}, {templ.Attributes{"aria-busy": nil}, "", false}} {
		s, err := render(t, spin.New(spin.Props{ID: "native-spin-root", Attrs: tc.attrs}))
		if err != nil {
			t.Fatal(err)
		}
		node := tree(t, s)
		v, ok := node.Attrs["aria-busy"]
		if ok != tc.present || v != tc.busy {
			t.Fatal(node.Attrs)
		}
	}
	for _, percent := range []option.Value[float64]{{}, option.Some(float64(0))} {
		calls := 0
		_, err := render(t, spin.New(spin.Props{Percent: percent, ResolveSemantic: func(info semantic.Info) semantic.Slots {
			calls++
			p := info.Props.(spin.Props)
			if p.Percent.IsSet() != percent.IsSet() {
				t.Error("native omitted percent must stay undefined, explicit0 stays present")
			}
			return semantic.Slots{}
		}}))
		if err != nil || calls != 2 {
			t.Fatal(err, calls)
		}
	}
}
