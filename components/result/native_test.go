package result_test

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"github.com/haokejie/antgo-ui/components/result"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"html"
	"io"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
)

type nativeNode struct {
	Tag      string
	Attrs    map[string]string
	Text     string
	Children []*nativeNode
}

func classTokens(s string) string {
	a := []string{}
	for _, c := range strings.Fields(s) {
		if c == themestyle.HashClass("ant", true, false) || c == "native-result" || c == "antgo" || strings.HasPrefix(c, "css-dev-only-") || strings.HasPrefix(c, "css-var-") {
			continue
		}
		a = append(a, c)
	}
	slices.Sort(a)
	return strings.Join(a, " ")
}
func tree(t *testing.T, s string, actual bool) *nativeNode {
	t.Helper()
	d := xml.NewDecoder(strings.NewReader(s))
	d.Strict = false
	d.AutoClose = xml.HTMLAutoClose
	d.Entity = xml.HTMLEntity
	var stack []*nativeNode
	var root *nativeNode
	active := false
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
				attrs[a.Name.Local] = html.UnescapeString(a.Value)
			}
			if actual && attrs["data-antgo-component"] == "result" {
				hash := themestyle.HashClass("ant", true, false)
				if attrs["data-antgo-structural-hash"] != hash || !slices.Contains(strings.Fields(attrs["class"]), hash) {
					t.Fatalf("missing Result hash on %q", attrs["id"])
				}
			}
			if !active {
				if actual && attrs["id"] != "result-audit-root" {
					continue
				}
				active = true
			}
			n := &nativeNode{Tag: v.Name.Local, Attrs: map[string]string{}}
			for k, value := range attrs {
				if k == "id" || k == "style" || k == "data-antgo-component" || strings.HasPrefix(k, "data-antgo-") {
					continue
				}
				if k == "class" {
					value = classTokens(value)
					if value == "" {
						continue
					}
				}
				n.Attrs[k] = value
			}
			if len(stack) > 0 {
				parent := stack[len(stack)-1]
				parent.Children = append(parent.Children, n)
			} else {
				root = n
			}
			stack = append(stack, n)
		case xml.CharData:
			if len(stack) > 0 {
				stack[len(stack)-1].Text += string(v)
			}
		case xml.EndElement:
			if active && len(stack) > 0 {
				stack = stack[:len(stack)-1]
				if len(stack) == 0 {
					return root
				}
			}
		}
	}
	t.Fatal("missing Result tree")
	return nil
}
func TestSSRMatchesIndependentNativeResult(t *testing.T) {
	raw, err := os.ReadFile("../../tests/conformance/result.json")
	if err != nil {
		t.Fatal(err)
	}
	var f struct {
		SSR struct {
			Cases []struct {
				ID    string
				Input json.RawMessage
				HTML  string
			}
		}
		PresentedImageReference struct {
			Cases []struct {
				Status string
				HTML   string
			}
		}
	}
	if err = json.Unmarshal(raw, &f); err != nil {
		t.Fatal(err)
	}
	if len(f.SSR.Cases) != 53 || len(f.PresentedImageReference.Cases) != 3 {
		t.Fatal("incomplete native fixture")
	}
	for _, c := range f.SSR.Cases {
		t.Run(c.ID, func(t *testing.T) {
			node, err := demos.ResultAuditInput(c.Input, "default")
			if err != nil {
				t.Fatal(err)
			}
			s, err := render(t, node)
			if err != nil {
				t.Fatal(err)
			}
			a, n := tree(t, s, true), tree(t, c.HTML, false)
			if !reflect.DeepEqual(a, n) {
				ab, _ := json.Marshal(a)
				nb, _ := json.Marshal(n)
				t.Errorf("native tree mismatch\nactual %s\nnative %s", ab, nb)
			}
		})
	}
	for _, c := range f.PresentedImageReference.Cases {
		t.Run("image-"+c.Status, func(t *testing.T) {
			var b bytes.Buffer
			node := result.PresentedImage403()
			if c.Status == "404" {
				node = result.PresentedImage404()
			}
			if c.Status == "500" {
				node = result.PresentedImage500()
			}
			if err := node.Render(t.Context(), &b); err != nil {
				t.Fatal(err)
			}
			if strings.TrimSpace(b.String()) != c.HTML {
				t.Fatal("immutable full native SVG differs")
			}
		})
	}
}
