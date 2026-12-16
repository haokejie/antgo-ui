package structuralstyles_test

import (
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
	"strings"
	"testing"
)

func TestRootMotionPrefixExpandsOnceWithoutReparsingCallerText(t *testing.T) {
	source := `__HASH__[class~="__PREFIX__"] .__ROOT_PREFIX__-slide-up{color:var(--ant-color-text)}`
	got := structuralstyles.CSS(source, "select.__ROOT_PREFIX__", "hash__PREFIX__", "v", "root.__HASH__")
	want := `:where([class~="hash__PREFIX__"])[class~="select.__ROOT_PREFIX__"] .root\.__HASH__-slide-up{color:var(--v-color-text)}`
	if got != want {
		t.Fatalf("caller text was reparsed or escaped incorrectly:\ngot  %s\nwant %s", got, want)
	}
}

func TestRootMotionPrefixHasAnIndependentStyleIdentity(t *testing.T) {
	a := structuralstyles.ID("selectbox", "same-select", "hash", "ant", "first")
	b := structuralstyles.ID("selectbox", "same-select", "hash", "ant", "second")
	if a == b || a != structuralstyles.ID("selectbox", "same-select", "hash", "ant", "first") {
		t.Fatal("different global motion prefixes must not share a component style ID")
	}
	legacy := structuralstyles.CSS(`__HASH__[class~="__PREFIX__"]{color:var(--ant-color-text)}`, "input", "", "ant")
	if legacy != `[class~="input"]{color:var(--ant-color-text)}` {
		t.Fatal("components without a global motion prefix changed", legacy)
	}
}

func TestRootMotionMarkerRequiresExplicitRootPrefix(t *testing.T) {
	defer func() {
		if err := recover(); err == nil || !strings.Contains(err.(string), "missing root prefix") {
			t.Fatalf("missing motion prefix was silently accepted: %v", err)
		}
	}()
	structuralstyles.CSS(`.__ROOT_PREFIX__-slide-up{opacity:0}`, "select", "", "ant")
}

func TestKeyframePrefixFollowsNativeHashModeWithoutReparsing(t *testing.T) {
	source := `.popup{animation-name:__KEYFRAME_PREFIX__antSlideUpIn}@keyframes __KEYFRAME_PREFIX__antSlideUpIn{to{opacity:1}}`
	plain := structuralstyles.CSS(source, "select", "", "ant")
	if plain != `.popup{animation-name:antSlideUpIn}@keyframes antSlideUpIn{to{opacity:1}}` {
		t.Fatal("unhashed motion must keep its native name", plain)
	}
	hashed := structuralstyles.CSS(source, "select", "hash.__PREFIX__", "ant")
	if hashed != `.popup{animation-name:hash\.__PREFIX__-antSlideUpIn}@keyframes hash\.__PREFIX__-antSlideUpIn{to{opacity:1}}` {
		t.Fatal("hashed motion was not escaped once", hashed)
	}
}

func TestFamilyMarkersKeepLiteralPrefixes(t *testing.T) {
	source := `[class~="__PREFIX__"] [class~="__ICON_PREFIX__"]{--__ROOT_PREFIX__-gap:var(--ant-margin);}`
	got := structuralstyles.CSSWithIcon(source, "literal__ICON_PREFIX__", "", "tenant", "root", "--ant-icons")
	want := `[class~="literal__ICON_PREFIX__"] [class~="--ant-icons"]{--root-gap:var(--tenant-margin);}`
	if got != want {
		t.Fatalf("marker expansion rewrote a caller prefix: %s", got)
	}
	if structuralstyles.IDWithIcon("family", "same", "", "tenant", "root", "one") == structuralstyles.IDWithIcon("family", "same", "", "tenant", "root", "two") {
		t.Fatal("distinct icon prefixes shared a style identity")
	}
}

func TestComponentVariablePrefixIsIndependentAndExpandedOnce(t *testing.T) {
	source := `[class~="__PREFIX__"]{width:var(--__COMPONENT_PREFIX__-sm-width);color:var(--ant-color-text)} .__ROOT_PREFIX__-zoom{font-family:"__ICON_PREFIX__"}`
	got := structuralstyles.CSSWithIcon(source, "local.__ROOT_PREFIX__", "", "tenant", "root", "icons")
	want := `[class~="local.__ROOT_PREFIX__"]{width:var(--local\.__ROOT_PREFIX__-sm-width);color:var(--tenant-color-text)} .root-zoom{font-family:"icons"}`
	if got != want {
		t.Fatalf("component variable prefix expanded incorrectly:\ngot %s\nwant %s", got, want)
	}
}

func TestRootVariablesKeepTheirOwnNamespaceAndExpandOnce(t *testing.T) {
	source := `.__ROOT_PREFIX__-col{--__ROOT_VARIABLE_PREFIX__-grid-display:flex;color:var(--ant-color-text)}`
	for _, test := range []struct{ root, want string }{
		{"ant", `.ant-col{--ant-grid-display:flex;color:var(--tenant-color-text)}`},
		{"ac.me", `.ac\.me-col{--acme-grid-display:flex;color:var(--tenant-color-text)}`},
		{"root.__HASH__", `.root\.__HASH__-col{--root__HASH__-grid-display:flex;color:var(--tenant-color-text)}`},
	} {
		if got := structuralstyles.CSS(source, "form", "", "tenant", test.root); got != test.want {
			t.Fatalf("root variables were rewritten as token variables: got %s; want %s", got, test.want)
		}
	}
}
