package semanticstyles_test

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"strings"
	"testing"
)

func TestSearchSelectorNamespacePreservesDeclarationLiterals(t *testing.T) {
	value := `"data-antgo-semantic-owner data-antgo-semantic-state data-antgo-semantic-part"`
	states := []protocol.SemanticState{{Key: "false:", Styles: []protocol.SemanticStyle{{Part: "root", Properties: map[string]string{"--literal": value}}, {Part: "button.icon", Properties: map[string]string{"font-family": `"data-antgo-semantic-part-owner"`}}}}}
	css, err := semanticstyles.SearchCSS("search", states)
	if err != nil {
		t.Fatal(err)
	}
	buttonCSS, buttonErr := semanticstyles.ButtonCSS("button", []protocol.SemanticState{{Key: "false:false:", Styles: []protocol.SemanticStyle{{Part: "icon", Properties: states[0].Styles[1].Properties}}}})
	if buttonErr != nil {
		t.Fatal(buttonErr)
	}
	if !strings.Contains(css, "--literal:"+value+";") || !strings.Contains(buttonCSS, `font-family:"data-antgo-semantic-part-owner";`) {
		t.Fatal("declaration literal changed", css)
	}
	if !strings.Contains(css, `[data-antgo-search-owner="search"]`) || !strings.Contains(buttonCSS, `[data-antgo-button-part="icon"]`) {
		t.Fatal(css)
	}
}
