package main

import (
	"bytes"
	"github.com/haokejie/antgo-ui/internal/docsite/reference"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestButtonAPIUpToDate(t *testing.T) {
	dir := filepath.Join("..", "..")
	generated, err := renderDocAPI(filepath.Join(dir, "components", "button"), buttonSpec)
	if err != nil {
		t.Fatal(err)
	}
	current, err := os.ReadFile(filepath.Join(dir, "internal", "docsite", "button_api_gen.go"))
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(generated, current) {
		t.Fatal("Button API is stale, run go run ./tools/generate -api-only")
	}
}

func TestDocAPIExtractsTypesAndDescriptions(t *testing.T) {
	dir := t.TempDir()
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
	spec := apiSpec{Package: "sample", Structs: []string{"Props"}, Enums: []string{"Shape"}, First: []string{"OnClick"}, Defaults: map[string]string{"Props.Style": "round"}}
	got, err := renderDocAPI(dir, spec)
	if err != nil {
		t.Fatal(err)
	}
	text := string(got)
	for _, part := range []string{`Name: "Style", Type: "sample.Shape", Description: "设置外观。", Default: "round"`, `event.Binding[sample.Click]`, `Name: "Left"`, `Name: "Right"`, `Description: "两端的间距。"`, `Name: "sample.Old", Value: "old", Description: "旧的写法。"`} {
		if !strings.Contains(text, part) {
			t.Errorf("missing %s in %s", part, text)
		}
	}
	if strings.Contains(text, "hidden") || strings.Index(text, "OnClick") > strings.Index(text, "Style") {
		t.Fatal(text)
	}
	spec.Defaults["Props.Removed"] = "stale"
	if _, err := renderDocAPI(dir, spec); err == nil || !strings.Contains(err.Error(), "Props.Removed") {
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
	code, err := parsed.snippet(fn, "antgo-ui")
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
	var pages []reference.Page
	if err := readJSON(filepath.Join(root, docsDir, "content", "reference_gen.json"), &pages); err != nil {
		t.Fatal(err)
	}
	var examples int
	for _, page := range pages {
		var spec referenceSpec
		err := readJSON(filepath.Join("reference", page.Slug+".json"), &spec)
		if err != nil {
			t.Fatal(err)
		}
		if spec.Slug != page.Slug || len(spec.Examples) != len(page.Examples) || len(page.Tables) == 0 || len(page.FAQ) == 0 || len(page.Parts) == 0 {
			t.Errorf("incomplete page %s", page.Slug)
			continue
		}
		for i, ex := range page.Examples {
			if ex.Key != spec.Examples[i].Key || ex.Title == "" || ex.Description == "" || !strings.HasPrefix(ex.Code, "package example\n") || strings.Contains(ex.Code, `"antgo-ui`) {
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
	// The fixed 6.7.4 catalogue, excluding Button and non-gallery debug/semantic entries.
	if len(pages) != 70 || examples != 826 {
		t.Fatalf("expected 70 pages and 826 demos, got %d and %d", len(pages), examples)
	}
}
