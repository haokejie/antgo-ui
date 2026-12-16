package badge_test

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	stdhtml "html"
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
	app, e := antgo.New(antgo.Options{})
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
			if root == nil && attrs["id"] != "native-host" {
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
						if cl == "native-badge" || cl == "antgo" || strings.HasPrefix(cl, "css-") {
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
	t.Fatal("missing native Badge host")
	return nil
}

func TestNativeSSR(t *testing.T) {
	raw, e := os.ReadFile("../../tests/conformance/badge.json")
	if e != nil {
		t.Fatal(e)
	}
	var f struct {
		SSR []struct {
			ID, RawHTML string
			Input       json.RawMessage
		}
	}
	if e = json.Unmarshal(raw, &f); e != nil {
		t.Fatal(e)
	}
	if len(f.SSR) != 130 {
		t.Fatal(len(f.SSR))
	}
	for _, c := range f.SSR {
		t.Run(c.ID, func(t *testing.T) {
			node, e := demos.BadgeAuditComponent(c.Input)
			if e != nil {
				t.Fatal(e)
			}
			got, e := render(t, node)
			if e != nil {
				t.Fatal(e)
			}
			actual, expected := tree(t, got), tree(t, c.RawHTML)
			if strings.Contains(string(c.Input), `"ribbon"`) {
				delete(actual.Children[0].Attrs, "id")
			}
			if !reflect.DeepEqual(actual, expected) {
				a, _ := json.Marshal(actual)
				b, _ := json.Marshal(expected)
				t.Fatalf("actual %s\nexpected %s", a, b)
			}
		})
	}
}
func TestNativeTokens(t *testing.T) {
	raw, e := os.ReadFile("../../tests/conformance/badge.json")
	if e != nil {
		t.Fatal(e)
	}
	var f struct {
		TokenCases []struct {
			Name          string
			Parent, Local json.RawMessage
			Expected      map[string]theme.Token
		}
	}
	if e = json.Unmarshal(raw, &f); e != nil {
		t.Fatal(e)
	}
	if len(f.TokenCases) != 55 {
		t.Fatal(len(f.TokenCases))
	}
	for _, c := range f.TokenCases {
		t.Run(c.Name, func(t *testing.T) {
			var local theme.Config
			if e := json.Unmarshal(c.Local, &local); e != nil {
				t.Fatal(e)
			}
			var parent *theme.Resolved
			if len(c.Parent) > 0 && string(c.Parent) != "null" {
				var p theme.Config
				if e := json.Unmarshal(c.Parent, &p); e != nil {
					t.Fatal(e)
				}
				r, e := theme.Resolve(p, nil)
				if e != nil {
					t.Fatal(e)
				}
				parent = &r
			}
			got, e := theme.Resolve(local, parent)
			if e != nil {
				t.Fatal(e)
			}
			a, _ := json.Marshal(got.Components["Badge"])
			b, _ := json.Marshal(c.Expected["Badge"])
			if string(a) != string(b) {
				t.Fatalf("got %s want %s", a, b)
			}
		})
	}
}
func TestContracts(t *testing.T) {
	tests := []badge.Props{{Count: content.Number(math.NaN())}, {Size: "large"}, {Dot: option.Null[bool]()}, {Count: content.Number(3), BindCount: badge.Bind(state.Bind(state.New("c", 3)))}, {Title: content.Bool(true)}, {Styles: semantic.Styles{"bad": {"color": "red"}}}, {Offset: &badge.Offset{X: 2, Y: "red;display:none"}}, {Color: option.Some("red;display:none")}}
	for i, p := range tests {
		if _, e := render(t, badge.New(p)); e == nil {
			t.Fatalf("case %d accepted", i)
		}
	}
}
func TestScalarBindingAndSingleRender(t *testing.T) {
	n := 0
	body := templ.ComponentFunc(func(context.Context, io.Writer) error { n++; return nil })
	count := 3.
	model := state.New("count", &count)
	_, e := render(t, badge.New(badge.Props{BindCount: badge.Bind(state.Bind(model)), Body: content.View(body)}))
	if e != nil {
		t.Fatal(e)
	}
	if n != 1 {
		t.Fatal(n)
	}
	_, e = render(t, config.Provider(config.Props{Badge: &semantic.Config{}}, badge.New(badge.Props{Count: content.Number(3)})))
	if e != nil {
		t.Fatal(e)
	}
}

func TestPresenceAndUTF16(t *testing.T) {
	seen := 0
	_, err := render(t, badge.New(badge.Props{Count: content.Text("😀"), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(badge.Props)
		if p.Styles != nil || p.ClassNames != nil || p.Style != nil || p.Body.IsSet() {
			t.Error("raw optional props were changed")
		}
		seen++
		return semantic.Slots{}
	}}))
	if err != nil || seen != 4 {
		t.Fatal(err, seen)
	}
	html, err := render(t, badge.New(badge.Props{Count: content.Text("😀")}))
	if err != nil || !strings.Contains(html, "ant-badge-multiple-words") {
		t.Fatal(err, html)
	}
	if _, err = render(t, badge.New(badge.Props{Count: content.View(antgo.Text("opaque"))})); err == nil {
		t.Fatal("nonempty opaque Count admitted")
	}
}

func TestRibbonSemanticSnapshotsDoNotMutateEvents(t *testing.T) {
	events := event.DOMEvents{{Type: "click", Binding: event.Do[event.DOMEvent](state.Set(state.New("ribbon-click", false), true))}}
	p := badge.RibbonProps{Events: events, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		v := info.Props.(badge.RibbonProps)
		v.Events[0].Type = "keydown"
		return semantic.Slots{}
	}}
	for range 2 {
		html, err := render(t, badge.Ribbon(p))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(html, `&#34;type&#34;:&#34;click&#34;`) {
			t.Fatal("callback changed encoded event", html)
		}
	}
	if events[0].Type != "click" {
		t.Fatal("caller mutated")
	}
}

func TestJSStringNumericGrammar(t *testing.T) {
	for _, c := range []struct {
		input, shown string
		digits       bool
	}{{"Inf", "Inf", false}, {"1e999", "99+", false}, {"0x+1", "0x+1", false}, {"0b-1", "0b-1", false}, {"0x10", "0x10", true}, {"0x100000000000000000000000000000000", "99+", false}} {
		html, err := render(t, badge.New(badge.Props{Count: content.Text(c.input)}))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(html, "<bdi>") != c.digits {
			t.Errorf("%s digit branch: %s", c.input, html)
		}
		if !c.digits && !strings.Contains(html, ">"+c.shown+"</sup>") {
			t.Errorf("%s display: %s", c.input, html)
		}
	}
	html, err := render(t, badge.New(badge.Props{Count: content.Number(1), Offset: &badge.Offset{X: "\u00a0\ufeff10.5em", Y: 2}}))
	if err != nil || !strings.Contains(html, "-10.5px") {
		t.Fatal(err, html)
	}
	html, err = render(t, badge.New(badge.Props{Status: option.Some(badge.Success), Body: content.Number(0)}))
	if err != nil || strings.Contains(html, ">0<") {
		t.Fatal("status branch must discard falsey child", err, html)
	}
}

func TestStatusDoesNotApplyScrollNumberInsetShadow(t *testing.T) {
	raw, err := render(t, badge.New(badge.Props{Status: option.Some(badge.Success), Styles: semantic.Styles{"indicator": {"border-color": "red", "box-shadow": "none"}}}))
	if err != nil {
		t.Fatal(err)
	}
	attr := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(raw)
	if len(attr) != 2 {
		t.Fatal("missing descriptor")
	}
	var c protocol.BadgeConfig
	if err = json.Unmarshal([]byte(stdhtml.UnescapeString(attr[1])), &c); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, s := range c.Semantics {
		if s.Key == "true-false-false" {
			for _, part := range s.Styles {
				if part.Part == "indicator" {
					found = true
					if part.Properties["box-shadow"] != "none" {
						t.Fatal(part.Properties)
					}
				}
			}
		}
	}
	if !found {
		t.Fatal("missing status indicator")
	}
}
