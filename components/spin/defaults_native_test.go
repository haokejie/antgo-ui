package spin_test

import (
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
)

type defaultNode struct {
	Kind, Layer string
	Value       json.RawMessage
}
type defaultFacts struct {
	IndicatorKind     string   `json:"indicatorKind"`
	Origin            *string  `json:"origin"`
	DotCount          int      `json:"dotCount"`
	RootBusy          bool     `json:"rootBusy"`
	HasContainer      bool     `json:"hasContainer"`
	CustomPercent     *string  `json:"customPercent"`
	CustomClassTokens []string `json:"customClassTokens"`
	Text              string   `json:"text"`
}

func TestAppAndProviderDefaultsMatchIndependentNativeSSR(t *testing.T) {
	raw, err := os.ReadFile("../../tests/conformance/spin-defaults.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Cases []struct {
			ID    string
			Input struct {
				App, Local *defaultNode
				Providers  []struct{ Indicator *defaultNode }
				Props      map[string]json.RawMessage
				Styles     map[string]map[string]any
				ClassNames semantic.ClassNames
			}
			Expected defaultFacts
		}
	}
	if err = json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.Cases) != 35 {
		t.Fatal("native fixture case count changed", len(fixture.Cases))
	}
	defs := []content.Definition{}
	for _, name := range []string{"app", "provider", "local"} {
		defs = append(defs, content.Definition{Name: "go:oracle-" + name + "@1", Root: func(attrs templ.Attributes, _ templ.Component) templ.Component {
			attrs["class"] = templ.Classes("original-"+name, attrs["class"]).String()
			attrs["data-native-origin"] = name
			percent := "undefined"
			if value, present := attrs["percent"]; present {
				percent = fmt.Sprint(value)
			}
			attrs["data-native-percent"] = percent
			return element.HTML("span")(attrs, antgo.Text(name))
		}})
	}
	registry, err := content.NewRegistry(defs...)
	if err != nil {
		t.Fatal(err)
	}
	convert := func(n *defaultNode) (content.Node, bool) {
		if n == nil {
			return content.Node{}, false
		}
		switch n.Kind {
		case "undefined":
			return content.Node{}, false
		case "null":
			return content.Null(), false
		case "component":
			ref, err := registry.Ref("go:oracle-" + n.Layer + "@1")
			if err != nil {
				t.Fatal(err)
			}
			return content.Use(ref), false
		case "emptyFragment":
			return content.Node{}, true
		case "boolean":
			var v bool
			if err := json.Unmarshal(n.Value, &v); err != nil {
				t.Fatal(err)
			}
			return content.Bool(v), false
		case "number":
			var v float64
			if err := json.Unmarshal(n.Value, &v); err != nil {
				t.Fatal(err)
			}
			return content.Number(v), false
		case "text":
			var v string
			if err := json.Unmarshal(n.Value, &v); err != nil {
				t.Fatal(err)
			}
			return content.Text(v), false
		default:
			t.Fatalf("unsupported native input kind %q", n.Kind)
			return content.Node{}, false
		}
	}
	for _, tt := range fixture.Cases {
		t.Run(tt.ID, func(t *testing.T) {
			appNode, appEmpty := convert(tt.Input.App)
			app, err := antgo.New(antgo.Options{Contents: registry, SpinIndicator: appNode, EmptySpinIndicator: appEmpty})
			if err != nil {
				t.Fatal(err)
			}
			p := spin.Props{ID: "native-spin-root", ClassNames: tt.Input.ClassNames}
			p.Indicator, p.EmptyIndicator = convert(tt.Input.Local)
			for key, raw := range tt.Input.Props {
				switch key {
				case "percent":
					if string(raw) == `"auto"` {
						p.AutoPercent = true
					} else {
						var v float64
						if err = json.Unmarshal(raw, &v); err != nil {
							t.Fatal(err)
						}
						p.Percent = option.Some(v)
					}
				case "spinning":
					var v bool
					if err = json.Unmarshal(raw, &v); err != nil {
						t.Fatal(err)
					}
					p.Spinning = option.Some(v)
				case "delay":
					if err = json.Unmarshal(raw, &p.Delay); err != nil {
						t.Fatal(err)
					}
				case "children":
					var v bool
					if err = json.Unmarshal(raw, &v); err != nil {
						t.Fatal(err)
					}
					p.Body = content.Bool(v)
				default:
					t.Fatalf("native prop %s has no Go adapter", key)
				}
			}
			p.Styles = semantic.Styles{}
			for part, styles := range tt.Input.Styles {
				p.Styles[part] = semantic.Style{}
				for name, v := range styles {
					switch name {
					case "fontSize":
						p.Styles[part]["font-size"] = fmt.Sprint(v) + "px"
					case "color":
						p.Styles[part][name] = fmt.Sprint(v)
					default:
						t.Fatalf("native style %s has no adapter", name)
					}
				}
			}
			var body templ.Component = spin.New(p)
			for i := len(tt.Input.Providers) - 1; i >= 0; i-- {
				node, empty := convert(tt.Input.Providers[i].Indicator)
				body = config.Provider(config.Props{Spin: &config.SpinConfig{IndicatorNode: node, EmptyIndicator: empty}}, body)
			}
			html := spinAppHTML(t, app, config.Props{}, body)
			root := tree(t, html)
			actual := defaultFacts{RootBusy: root.Attrs["aria-busy"] == "true", CustomClassTokens: []string{}}
			var visit func(*nativeNode)
			visit = func(n *nativeNode) {
				actual.Text += n.Text
				if slices.Contains(strings.Fields(n.Attrs["class"]), "ant-spin-dot-item") {
					actual.DotCount++
				}
				if slices.Contains(strings.Fields(n.Attrs["class"]), "ant-spin-container") {
					actual.HasContainer = true
				}
				if name, ok := n.Attrs["data-native-origin"]; ok {
					actual.Origin = &name
					percent := n.Attrs["data-native-percent"]
					actual.CustomPercent = &percent
					actual.CustomClassTokens = strings.Fields(n.Attrs["class"])
					slices.Sort(actual.CustomClassTokens)
				}
				for _, child := range n.Children {
					visit(child)
				}
			}
			visit(root)
			actual.Text = strings.Join(strings.Fields(actual.Text), " ")
			if !actual.RootBusy {
				actual.IndicatorKind = "hidden"
			} else if actual.Origin != nil {
				actual.IndicatorKind = "custom"
			} else if actual.DotCount > 0 {
				actual.IndicatorKind = "dots"
			} else {
				actual.IndicatorKind = "empty"
			}
			if !reflect.DeepEqual(actual, tt.Expected) {
				t.Fatalf("native facts mismatch\ngot %#v\nwant %#v", actual, tt.Expected)
			}
		})
	}
}
