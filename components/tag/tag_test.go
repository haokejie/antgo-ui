package tag_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"os"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"
)

func prepare(t *testing.T, node templ.Component) (string, error) {
	t.Helper()
	registry, err := content.NewRegistry(content.Definition{Name: "go:close@1", Root: element.HTML("span")})
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Contents: registry})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{}, node)
	if err != nil {
		return "", err
	}
	var b bytes.Buffer
	err = page.Body().Render(context.Background(), &b)
	return b.String(), err
}
func attrs(fragment string) map[string]string {
	result := map[string]string{}
	for _, pair := range regexp.MustCompile(`([a-zA-Z0-9:_-]+)="([^"]*)"`).FindAllStringSubmatch(fragment, -1) {
		result[pair[1]] = html.UnescapeString(pair[2])
	}
	return result
}
func TestTagSSRMatchesIndependentNativeCases(t *testing.T) {
	raw, err := os.ReadFile("../../tests/conformance/tag.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		SSR []struct {
			ID   string `json:"id"`
			HTML string `json:"html"`
			Root struct {
				Tag        string
				Attributes map[string]string
			}
			Close *struct {
				Tag        string
				Attributes map[string]string
			}
		} `json:"ssr"`
	}
	if err = json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.SSR) != 159 {
		t.Fatal("native fixture inventory", len(fixture.SSR))
	}
	for _, c := range fixture.SSR {
		t.Run(c.ID, func(t *testing.T) {
			out, err := prepare(t, demos.TagNativeAudit("default-"+c.ID))
			if err != nil {
				t.Fatal(err)
			}
			rootPattern := regexp.MustCompile(`<([a-z]+)[^>]*id="tag-audit-root"[^>]*>`)
			root := rootPattern.FindStringSubmatch(out)
			if len(root) != 2 {
				t.Fatal(out)
			}
			if root[1] != c.Root.Tag {
				t.Fatal("native tag", root[1], c.Root.Tag)
			}
			got := attrs(root[0])
			classes := c.Root.Attributes["class"]
			// In antd 6.7.4, Tag inherits a supported ConfigProvider variant.
			// The original capture and its case name predate this change.
			if c.ID == "global-variant-ignored" {
				classes = strings.Replace(classes, "ant-tag-filled", "ant-tag-outlined", 1)
			}
			expected := strings.Fields(classes)
			expected = slices.DeleteFunc(expected, func(v string) bool {
				return strings.HasPrefix(v, "css-dev-only-do-not-override-") || strings.HasPrefix(v, "css-") && v != "native-tag"
			})
			if got["data-antgo-structural-hash"] != "css-13xtzji" {
				t.Fatal("missing Tag production hash")
			}
			expected = append(expected, "css-13xtzji")
			actual := strings.Fields(got["class"])
			slices.Sort(expected)
			slices.Sort(actual)
			if !reflect.DeepEqual(actual, expected) {
				t.Fatalf("classes got%v want%v", actual, expected)
			}
			for _, name := range []string{"role", "aria-checked", "aria-disabled", "tabindex", "href", "target"} {
				if got[name] != c.Root.Attributes[name] {
					t.Errorf("%s got%q want%q", name, got[name], c.Root.Attributes[name])
				}
			}
			matches := regexp.MustCompile(`<([a-z]+)[^>]*data-antgo-semantic-part="close"[^>]*>`).FindAllStringSubmatch(out, -1)
			if c.Close == nil {
				if len(matches) != 0 {
					t.Fatal("unexpected close", matches)
				}
			} else {
				if len(matches) != 1 {
					t.Fatal("missing close", out)
				}
				if matches[0][1] != c.Close.Tag {
					t.Fatal("close tag", matches[0][1], c.Close.Tag)
				}
				got := attrs(matches[0][0])
				for _, name := range []string{"role", "aria-label", "aria-disabled", "tabindex", "data-purpose"} {
					expected := c.Close.Attributes[name]
					if name == "data-purpose" {
						nativeClose := regexp.MustCompile(`<[^>]*class="[^"]*ant-tag-close-icon[^"]*"[^>]*>`).FindString(c.HTML)
						expected = attrs(nativeClose)[name]
					}
					if got[name] != expected {
						t.Errorf("close %s got%q want%q", name, got[name], expected)
					}
				}
			}
		})
	}
}
func TestTagConsumesContentAndChosenRenderersOnce(t *testing.T) {
	body, icon, close := 0, 0, 0
	counted := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { body++; _, err := io.WriteString(w, "body"); return err })
	renderer := func(attrs templ.Attributes, c templ.Component) templ.Component {
		icon++
		return element.HTML("svg-icon")(attrs, c)
	}
	closer := func(attrs templ.Attributes, c templ.Component) templ.Component {
		close++
		return element.HTML("span")(attrs, antgo.Text("remove"))
	}
	node := tag.New(tag.Props{ID: "once", Icon: renderer, CloseRenderer: closer, Closable: option.Some(false)}, counted)
	for range 2 {
		out, err := prepare(t, node)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(out, "body") {
			t.Fatal(out)
		}
	}
	if body != 2 || icon != 2 || close != 0 {
		t.Fatal(body, icon, close)
	}
	_, err := prepare(t, tag.New(tag.Props{Icon: renderer, HasContent: option.Some(false)}, counted))
	if err != nil {
		t.Fatal(err)
	}
	if body != 2 {
		t.Fatal("unselected opaque content rendered", body)
	}
}
func TestTagValidatesUnsafeValuesBeforeContent(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	for _, p := range []tag.Props{{Href: "javascript:alert(1)"}, {Href: "java\nscript:x"}, {Variant: "bad"}, {Style: semantic.Style{"padding": "1px;display:none"}}, {Attrs: templ.Attributes{"onclick": "bad"}}, {CloseAttrs: templ.Attributes{"data-antgo-theme": "bad"}}, {CloseRenderer: element.HTML("span"), CloseIcon: content.Text("both")}} {
		if _, err := prepare(t, tag.New(p, child)); err == nil {
			t.Fatalf("accepted %+v", p)
		}
	}
	if calls != 0 {
		t.Fatal("invalid props executed content", calls)
	}
}
func TestTagSingleNullableAndMultipleFieldOwnership(t *testing.T) {
	type values struct {
		One     *int     `json:"one"`
		Many    []string `json:"many"`
		Checked bool     `json:"checked"`
	}
	ref := form.NewRef("test-form", option.Some(values{Many: []string{"a"}}))
	node := form.New(form.Props[values]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("one")}, tag.Group(tag.GroupProps[int]{Options: []tag.GroupOption[int]{{Value: 0}, {Value: 1}}})), form.Item(form.ItemProps{Name: form.Path("many")}, tag.MultipleGroup(tag.MultipleGroupProps[string]{Options: []tag.GroupOption[string]{{Value: "a"}, {Value: "b"}}})), form.Item(form.ItemProps{Name: form.Path("checked")}, tag.Checkable(tag.CheckableProps{}, antgo.Text("check"))))
	out, err := prepare(t, node)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(out, "data-antgo-field-control=") != 3 || !strings.Contains(out, `aria-checked="true"`) {
		t.Fatal(out)
	}
	bind := state.New[*int]("exclusive", nil)
	bad := form.New(form.Props[values]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("one")}, tag.Group(tag.GroupProps[int]{Bind: state.Bind(bind)})))
	if _, err = prepare(t, bad); err == nil {
		t.Fatal("Form and Bind shared one field")
	}
}
func TestTagProviderWholeObjectAndCloseRootCapability(t *testing.T) {
	registry, err := content.NewRegistry(content.Definition{Name: "go:close@1", Root: element.HTML("span")})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:close@1")
	if err != nil {
		t.Fatal(err)
	}
	out, err := prepare(t, config.Provider(config.Props{Tag: &config.TagConfig{Closable: option.Some(true), CloseRenderer: ref, Config: semantic.Config{Class: "outer"}}}, tag.New(tag.Props{}, antgo.Text("outer")), config.Provider(config.Props{Tag: &config.TagConfig{}}, tag.New(tag.Props{}, antgo.Text("inner")))))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(out, `data-antgo-semantic-part="close"`) != 1 || strings.Count(out, "outer") < 2 {
		t.Fatal(out)
	}
	badRef, _ := registry.Ref("go:close@1")
	badRef.Registry = strings.Repeat("0", 64)
	if _, err = prepare(t, config.Provider(config.Props{Tag: &config.TagConfig{CloseRenderer: badRef}}, tag.New(tag.Props{}))); err == nil {
		t.Fatal("accepted invalid root capability")
	}
	// A plain input nested in the Checkable label cannot claim the outer field.
	_, err = prepare(t, tag.Checkable(tag.CheckableProps{}, input.New(input.Props{ID: "label-input"})))
	if err != nil {
		t.Fatal(err)
	}
}

func TestTagSemanticColorPresenceAndIndependentSnapshots(t *testing.T) {
	for _, c := range []struct {
		color     option.Value[string]
		variant   tag.Variant
		set, null bool
		value     string
	}{{variant: tag.Filled}, {variant: tag.Solid, set: true, value: "default"}, {color: option.Some(""), variant: tag.Solid, set: true}, {color: option.Null[string](), variant: tag.Solid, set: true, null: true}, {color: option.Some("blue-inverse"), set: true, value: "blue"}} {
		called := 0
		node := tag.New(tag.Props{Color: c.color, Variant: c.variant, Style: semantic.Style{"color": "red"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
			p := info.Props.(tag.Props)
			called++
			if p.Color.IsSet() != c.set || p.Color.IsNull() != c.null || p.Color.Or("") != c.value {
				t.Errorf("unexpected normalized color %#v", p.Color)
			}
			p.Style["color"] = "blue"
			return semantic.Slots{}
		}})
		for range 2 {
			if _, err := prepare(t, node); err != nil {
				t.Fatal(err)
			}
		}
		if called != 2 {
			t.Fatal(called)
		}
	}
}

func TestGroupNumericLabelsUseECMAScriptNumberText(t *testing.T) {
	out, err := prepare(t, tag.MultipleGroup(tag.MultipleGroupProps[float64]{Options: []tag.GroupOption[float64]{{Value: 1e-7}, {Value: 1e12}, {Value: 0}}}))
	if err != nil {
		t.Fatal(err)
	}
	for _, text := range []string{">1e-7<", ">1000000000000<", ">0<"} {
		if !strings.Contains(out, text) {
			t.Fatal("incorrect numeric label", text, out)
		}
	}
}

func TestCheckableReusableDescriptionKeepsTemplChildrenRequestLocal(t *testing.T) {
	node := tag.Checkable(tag.CheckableProps{ID: "reused-check"}, antgo.Text("base"))
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	render := func(text string) (string, error) {
		wrapper := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if text != "" {
				ctx = templ.WithChildren(ctx, antgo.Text(text))
			} else {
				ctx = templ.ClearChildren(ctx)
			}
			return node.Render(ctx, w)
		})
		page, err := app.Prepare(context.Background(), antgo.PageProps{}, wrapper)
		if err != nil {
			return "", err
		}
		var out bytes.Buffer
		err = page.Body().Render(context.Background(), &out)
		return out.String(), err
	}
	for _, text := range []string{"first-slot", "second-slot", ""} {
		out, err := render(text)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(out, "base"+text) {
			t.Fatal("lost current children", text, out)
		}
		for _, old := range []string{"first-slot", "second-slot"} {
			if old != text && strings.Contains(out, old) {
				t.Fatal("leaked earlier slot", text, out)
			}
		}
	}
	var workers sync.WaitGroup
	failures := make(chan error, 8)
	for index := range 8 {
		workers.Add(1)
		go func() {
			defer workers.Done()
			text := fmt.Sprintf("parallel-slot-%d", index)
			out, err := render(text)
			if err != nil {
				failures <- err
				return
			}
			if !strings.Contains(out, "base"+text) || strings.Count(out, "parallel-slot-") != 1 {
				failures <- fmt.Errorf("shared children: %s", out)
			}
		}()
	}
	workers.Wait()
	close(failures)
	for err := range failures {
		t.Error(err)
	}
}
