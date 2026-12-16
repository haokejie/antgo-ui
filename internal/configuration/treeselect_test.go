package configuration

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
	"testing"
)

func TestTreeSelectDefaultsPreserveSwitcherAndWholeObjectReplacement(t *testing.T) {
	p := &TreeSelectConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"popup": "popup", "popup.itemSwitcher": "switch"}, Styles: semantic.Styles{"popup.itemTitle": {"color": "red"}}}, Variant: "filled", SwitcherIcon: content.Null()}
	wire, err := EncodeTreeSelect(p)
	if err != nil {
		t.Fatal(err)
	}
	p.ClassNames["popup"] = "changed"
	p.Styles["popup.itemTitle"]["color"] = "blue"
	decoded, err := DecodeTreeSelect(wire)
	if err != nil {
		t.Fatal(err)
	}
	if decoded.ClassNames["popup.root"] != "popup" || decoded.Styles["popup.itemTitle"]["color"] != "red" || decoded.SwitcherIcon.Kind() != "null" || decoded.Variant != "filled" {
		t.Fatalf("lost immutable defaults: %#v", decoded)
	}
	parent, err := resolveSettings(protocol.ConfigSpec{TreeSelect: wire}, nil)
	if err != nil {
		t.Fatal(err)
	}
	child, err := EncodeTreeSelect(&TreeSelectConfig{})
	if err != nil {
		t.Fatal(err)
	}
	resolved, err := resolveSettings(protocol.ConfigSpec{TreeSelect: child}, &parent)
	if err != nil {
		t.Fatal(err)
	}
	if resolved.TreeSelect == nil || len(resolved.TreeSelect.Semantic.ClassNames) != 0 || resolved.TreeSelect.SwitcherIcon != nil {
		t.Fatal("empty child did not replace the complete defaults object")
	}
}

func TestTreeSelectDefaultsRejectForeignPopupAndClearParts(t *testing.T) {
	for _, part := range []string{"clear", "popup", "popup.list", "popup.listItem"} {
		_, err := EncodeTreeSelect(&TreeSelectConfig{Config: semantic.Config{Styles: semantic.Styles{part: {"color": "red"}}}})
		if err == nil {
			t.Fatalf("accepted foreign part %s", part)
		}
	}
	if len(TreeSelectSemanticParts()) != 13 {
		t.Fatal("wrong semantic contract")
	}
}
