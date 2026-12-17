package radio_test

import (
	"encoding/json"
	"encoding/xml"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"io"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
)

type node struct {
	Tag      string
	Attrs    map[string]string
	Text     string
	Children []*node
}

func nativeClasses(s string) string {
	v := []string{}
	for _, c := range strings.Fields(s) {
		if c == "css-13xtzji" || c == "native-radio" || c == "antgo" || strings.HasPrefix(c, "css-dev-only-") || strings.HasPrefix(c, "css-var-") {
			continue
		}
		v = append(v, c)
	}
	slices.Sort(v)
	return strings.Join(v, " ")
}
func nativeTree(t *testing.T, s string, actual, generatedName bool) *node {
	d := xml.NewDecoder(strings.NewReader(s))
	d.Strict = false
	d.AutoClose = xml.HTMLAutoClose
	d.Entity = xml.HTMLEntity
	var stack []*node
	active := !actual
	var root *node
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
			if !active {
				if attrs["data-antgo-component"] != "radio" {
					continue
				}
				active = true
			}
			n := &node{Tag: v.Name.Local, Attrs: map[string]string{}}
			for k, value := range attrs {
				if k == "id" || k == "style" || strings.HasPrefix(k, "data-antgo-") || generatedName && k == "name" {
					continue
				}
				if k == "class" {
					value = nativeClasses(value)
					if value == "" {
						continue
					}
				}
				if k == "checked" || k == "disabled" || k == "required" || k == "autofocus" {
					value = ""
				}
				n.Attrs[k] = value
			}
			if len(stack) > 0 {
				stack[len(stack)-1].Children = append(stack[len(stack)-1].Children, n)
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
	t.Fatal("missing real Radio root")
	return nil
}
func TestSSRMatchesAllIndependentNativeRadioCases(t *testing.T) {
	b, err := os.ReadFile("../../tests/conformance/radio.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		SSR struct {
			Cases []struct {
				ID    string
				Input json.RawMessage
				HTML  string
			}
		}
	}
	if err = json.Unmarshal(b, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.SSR.Cases) != 71 {
		t.Fatal(len(fixture.SSR.Cases))
	}
	for _, c := range fixture.SSR.Cases {
		t.Run(c.ID, func(t *testing.T) {
			component, err := demos.RadioAuditInput(c.Input, "default")
			if err != nil {
				t.Fatal(err)
			}
			s, err := render(t, component)
			if err != nil {
				t.Fatal(err)
			}
			var input struct{ GeneratedName bool }
			if err = json.Unmarshal(c.Input, &input); err != nil {
				t.Fatal(err)
			}
			a, n := nativeTree(t, s, true, input.GeneratedName), nativeTree(t, c.HTML, false, input.GeneratedName)
			if !reflect.DeepEqual(a, n) {
				ab, _ := json.Marshal(a)
				nb, _ := json.Marshal(n)
				t.Errorf("native structure mismatch\nactual %s\nnative %s", ab, nb)
			}
		})
	}
}
