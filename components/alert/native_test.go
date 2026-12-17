package alert_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"html"
	"os"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"testing"
)

var attrPattern = regexp.MustCompile(`([\w:-]+)(?:="([^"]*)")?`)

func attrs(s string) map[string]string {
	m := map[string]string{}
	for _, v := range attrPattern.FindAllStringSubmatch(s, -1) {
		m[v[1]] = html.UnescapeString(v[2])
	}
	return m
}
func classes(s string) []string {
	v := []string{}
	for _, c := range strings.Fields(s) {
		if c == "css-13xtzji" || c == "native-alert" || strings.HasPrefix(c, "css-dev-only-") || strings.HasPrefix(c, "css-var-") {
			continue
		}
		v = append(v, c)
	}
	slices.Sort(v)
	return v
}
func TestSSRMatchesIndependentNativeAlertCases(t *testing.T) {
	raw, err := os.ReadFile("../../tests/conformance/alert.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		SSR []struct {
			ID    string
			Input json.RawMessage
			HTML  string
		}
	}
	if err = json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.SSR) != 104 {
		t.Fatal(len(fixture.SSR))
	}
	for _, c := range fixture.SSR {
		t.Run(c.ID, func(t *testing.T) {
			node, err := demos.AlertAuditInput(c.Input, "default")
			if err != nil {
				t.Fatal(err)
			}
			s, err := render(t, node)
			if err != nil {
				t.Fatal(err)
			}
			actualRoot := regexp.MustCompile(`<div id="alert-audit-root"[^>]*>`).FindString(s)
			nativeRoot := regexp.MustCompile(`<div id="native-alert"[^>]*>`).FindString(c.HTML)
			actual, native := attrs(actualRoot), attrs(nativeRoot)
			if actualRoot == "" || nativeRoot == "" {
				t.Fatal("missing real root")
			}
			if actual["data-antgo-structural-hash"] != "css-13xtzji" || !slices.Contains(strings.Fields(actual["class"]), "css-13xtzji") {
				t.Fatalf("missing production Alert hash on %s", c.ID)
			}
			if !reflect.DeepEqual(classes(actual["class"]), classes(native["class"])) {
				t.Errorf("classes got %v want %v", classes(actual["class"]), classes(native["class"]))
			}
			for _, name := range []string{"role", "data-show", "aria-label", "aria-describedby", "data-test", "data-x", "tabindex"} {
				if actual[name] != native[name] {
					t.Errorf("root %s got%q want%q", name, actual[name], native[name])
				}
			}
			prefix := "ant-alert"
			if strings.Contains(native["class"], "custom-alert") {
				prefix = "custom-alert"
			}
			for _, part := range []string{"icon", "section", "title", "description", "actions", "close"} {
				suffix := part
				if part == "close" {
					suffix = "close-icon"
				}
				n := regexp.MustCompile(`<([a-z]+)[^>]*class="[^"]*\b` + prefix + `-` + suffix + `\b[^\"]*"[^>]*>`).FindString(c.HTML)
				a := regexp.MustCompile(`<([a-z]+)[^>]*data-antgo-semantic-part="` + part + `"[^>]*>`).FindString(s)
				if (n == "") != (a == "") {
					t.Errorf("%s presence got%v want%v", part, a != "", n != "")
					continue
				}
				if n == "" {
					continue
				}
				na, aa := attrs(n), attrs(a)
				if !reflect.DeepEqual(classes(aa["class"]), classes(na["class"])) {
					t.Errorf("%s class got%v want%v", part, classes(aa["class"]), classes(na["class"]))
				}
				for _, name := range []string{"type", "disabled", "aria-label", "data-purpose"} {
					if aa[name] != na[name] {
						t.Errorf("%s %s got%q want%q", part, name, aa[name], na[name])
					}
				}
				if part == "close" {
					_, ad := aa["disabled"]
					_, nd := na["disabled"]
					if ad != nd {
						t.Errorf("disabled presence got%v want%v", ad, nd)
					}
				}
			}
		})
	}
}
