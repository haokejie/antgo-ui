package semanticstyles_test

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"strings"
	"testing"
)

func TestMenuSelectorsLimitRootAndShareOwnedPopupParts(t *testing.T) {
	states := []protocol.SemanticState{{Key: "expanded", Styles: []protocol.SemanticStyle{
		{Part: "root", Properties: map[string]string{"color": "red"}},
		{Part: "item-2-popup", Properties: map[string]string{"padding": "4px", "padding-inline": "8px"}, Order: []string{"padding", "padding-inline"}},
	}}}
	css, err := semanticstyles.MenuCSS("menu", states, 8)
	if err != nil {
		t.Fatal(err)
	}
	root := strings.Repeat(`[data-antgo-menu-owner="menu"]`, 8) + `[data-antgo-menu-state="expanded"]`
	part := `[data-antgo-menu-part="item-2-popup"][data-antgo-menu-part-owner="menu"]`
	want := root + `[data-antgo-component="menu"]{color:red;}` + root + part + "," + root + " " + part + "{padding:4px;padding-inline:8px;}"
	if css != want {
		t.Fatalf("Menu root and popup selectors differ:\n%s\nwant:\n%s", css, want)
	}
}

func TestMenuUsesSafeSharedSerializer(t *testing.T) {
	owner := "menu\"<\n"
	state := protocol.SemanticState{Key: "expanded\"", Styles: []protocol.SemanticStyle{{Part: "item-0-icon", Properties: map[string]string{"--literal": `"data-antgo-menu-owner data-antgo-semantic-part"`, "content": `"</style>"`}}}}
	css, err := semanticstyles.MenuCSS(owner, []protocol.SemanticState{state}, 1)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(css, "</style>") || !strings.Contains(css, `[data-antgo-menu-owner="menu\"\3c \a "]`) || !strings.Contains(css, `--literal:"data-antgo-menu-owner data-antgo-semantic-part";`) || !strings.Contains(css, `content:"\3c /style>";`) {
		t.Fatal(css)
	}
	for _, weight := range []int{0, 17} {
		if _, err := semanticstyles.MenuCSS("menu", []protocol.SemanticState{state}, weight); err == nil {
			t.Fatalf("accepted invalid owner weight %d", weight)
		}
	}
	for _, properties := range []map[string]string{{"color;": "red"}, {"color": "red;background:blue"}} {
		state.Styles[0].Properties = properties
		if _, err := semanticstyles.MenuCSS("menu", []protocol.SemanticState{state}, 8); err == nil {
			t.Fatalf("accepted unsafe declaration %v", properties)
		}
	}
}

func TestMenuDoesNotChangeExistingSelectorNamespaces(t *testing.T) {
	rootStyle := protocol.SemanticStyle{Part: "root", Properties: map[string]string{"color": "red"}}
	iconStyle := protocol.SemanticStyle{Part: "icon", Properties: map[string]string{"color": "blue"}}
	states := []protocol.SemanticState{{Key: "ready", Styles: []protocol.SemanticStyle{rootStyle, iconStyle}}}
	for _, example := range []struct {
		name string
		get  func(string, []protocol.SemanticState) (string, error)
		want string
	}{
		{"semantic", semanticstyles.CSS, `[data-antgo-semantic-owner="owner"][data-antgo-semantic-state="ready"]{color:red;}[data-antgo-semantic-owner="owner"][data-antgo-semantic-state="ready"] [data-antgo-semantic-part="icon"]{color:blue;}`},
		{"search", semanticstyles.SearchCSS, strings.Repeat(`[data-antgo-search-owner="owner"]`, 3) + `[data-antgo-search-state="ready"]{color:red;}`},
		{"button", semanticstyles.ButtonCSS, strings.Repeat(`[data-antgo-button-owner="owner"]`, 6) + `[data-antgo-button-state="ready"]{color:red;}` + strings.Repeat(`[data-antgo-button-owner="owner"]`, 6) + `[data-antgo-button-state="ready"] [data-antgo-button-part="icon"][data-antgo-button-part-owner="owner"]{color:blue;}`},
	} {
		t.Run(example.name, func(t *testing.T) {
			css, err := example.get("owner", states)
			if err != nil || css != example.want {
				t.Fatalf("got %s, %v; want %s", css, err, example.want)
			}
		})
	}
}
