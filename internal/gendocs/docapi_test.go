package gendocs

import (
	"github.com/haokejie/antgo-ui/internal/docsite/reference"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestButtonAPIUpToDate(t *testing.T) {
	t.Chdir("../..")
	dir := docsDir + "/components/button"
	var spec referenceSpec
	if err := readJSON(dir+"/reference.json", &spec); err != nil {
		t.Fatal(err)
	}
	var common map[string]string
	if err := readJSON(docsDir+"/reference/common.json", &common); err != nil {
		t.Fatal(err)
	}
	if err := spec.collectAPI(common); err != nil {
		t.Fatal(err)
	}
	var got reference.Page
	if err := readJSON(dir+"/reference_gen.json", &got); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(spec.Tables, got.Tables) || !reflect.DeepEqual(spec.Enums, got.Enums) {
		t.Fatal("Button API out of date")
	}
}

func TestDocAPIExtractsTypesAndDescriptions(t *testing.T) {
	t.Chdir(t.TempDir())
	dir := "components/sample"
	if err := os.MkdirAll(dir, 0755); err != nil {
		t.Fatal(err)
	}
	const src = `package sample
type Props struct {
  // Style 设置外观。
  Style Shape
  // 点击回调。
  OnClick event.Binding[Click]
  Left, Right int // 两端的间距。
  hidden string
}
type Click struct{}
type Shape = config.Shape
const (
  Round Shape = "round"
  // Old 旧的写法。
  Old Shape = "old"
)
`
	if err := os.WriteFile(filepath.Join(dir, "props.go"), []byte(src), 0600); err != nil {
		t.Fatal(err)
	}
	spec := referenceSpec{Page: reference.Page{Slug: "sample", Package: "sample"}, First: []string{"OnClick"}, Defaults: map[string]string{"Props.Style": "round"}}
	if err := spec.collectAPI(nil); err != nil {
		t.Fatal(err)
	}
	got := spec.Tables[0].Fields
	if len(got) != 4 || got[0].Name != "OnClick" || got[0].Type != "event.Binding[sample.Click]" || got[3].Name != "Style" || got[3].Type != "sample.Shape" || got[3].Description != "设置外观。" || got[3].Default != "round" || got[1].Name != "Left" || got[2].Name != "Right" || got[2].Description != "两端的间距。" {
		t.Fatalf("wrong API fields: %+v", got)
	}
	if len(spec.Enums) != 1 || len(spec.Enums[0].Values) != 2 || spec.Enums[0].Values[1] != (reference.Value{Name: "sample.Old", Value: "old", Description: "旧的写法。"}) {
		t.Fatalf("wrong enums: %+v", spec.Enums)
	}
	spec.Defaults["Props.Removed"] = "stale"
	if err := spec.collectAPI(nil); err == nil || !strings.Contains(err.Error(), "Props.Removed") {
		t.Fatalf("stale metadata: %v", err)
	}
}

func TestShowcaseSourceIncludesOnlyRequiredDeclarations(t *testing.T) {
	dir := t.TempDir()
	files := map[string]string{
		"render.go": `package demo
import "fmt"
// Demo: chosen
func Chosen() string {
    other := "local"
    return fmt.Sprint(helper(), other)
}
// Demo: unused
func Unused() string {return "unused"}
`,
		"helper.go": `package demo
import "math/rand/v2"
const other = "unused"
type label int
func (l label) text() int {return int(l)}
func helper() int {return label(rand.IntN(20)).text()}
`,
	}
	for name, src := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(src), 0600); err != nil {
			t.Fatal(err)
		}
	}
	parsed, err := parseExamples(dir)
	if err != nil {
		t.Fatal(err)
	}
	fn := parsed.examples["chosen"]
	if fn == nil {
		t.Fatal("missing example")
	}
	code, err := parsed.snippet(fn, "github.com/haokejie/antgo-ui")
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"package example", `"fmt"`, `"math/rand/v2"`, "func Chosen()", "func helper()", "type label int", "func (l label) text()"} {
		if !strings.Contains(code, want) {
			t.Fatalf("missing %q in %s", want, code)
		}
	}
	if strings.Contains(code, "unused") || strings.Contains(code, "Demo:") {
		t.Fatal(code)
	}
}

func TestShowcaseGeneratedData(t *testing.T) {
	root := filepath.Join("..", "..")
	pages, err := filepath.Glob(filepath.Join(root, docsDir, "components", "*", "reference.json"))
	if err != nil {
		t.Fatal(err)
	}
	var examples int
	for _, file := range pages {
		var page reference.Page
		if err = readJSON(filepath.Join(filepath.Dir(file), "reference_gen.json"), &page); err != nil {
			t.Fatal(err)
		}
		var spec referenceSpec
		err := readJSON(file, &spec)
		if err != nil {
			t.Fatal(err)
		}
		if spec.Slug != page.Slug || len(spec.Examples) != len(page.Examples) || len(page.Tables) == 0 || len(page.FAQ) == 0 || (len(page.Parts) == 0 && page.Slug != "button") {
			t.Errorf("incomplete page %s", page.Slug)
			continue
		}
		for i, ex := range page.Examples {
			if ex.Key != spec.Examples[i].Key || ex.Title == "" || ex.Description == "" || !strings.HasPrefix(ex.Code, "package example\n") || strings.Contains(ex.Code, `"github.com/haokejie/antgo-ui`) {
				t.Errorf("invalid example %s/%s", page.Slug, ex.Key)
			}
		}
		examples += len(page.Examples)
		if page.Slug == "cascader" {
			for _, table := range page.Tables {
				want := map[string]string{"cascader.Props[K]": "option.Value[[]K]", "cascader.MultipleProps[K]": "option.Value[[][]K]"}[table.Name]
				if want == "" {
					continue
				}
				for _, f := range table.Fields {
					if f.Name == "Value" && f.Type != want {
						t.Errorf("%s.Value: %s, want %s", table.Name, f.Type, want)
					}
				}
			}
		}
	}
	// The fixed 6.7.4 catalogue, excluding non-gallery debug/semantic entries.
	if len(pages) != 72 || examples != 847 {
		t.Fatalf("expected 72 pages and 847 demos, got %d and %d", len(pages), examples)
	}
}
