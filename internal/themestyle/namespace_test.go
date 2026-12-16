package themestyle

import "testing"

func TestVariableNamesAndCSSClassEscaping(t *testing.T) {
	cases := map[string]string{"MyBrand": "--my-brand-switch-track-height-sm", "": "--switch-track-height-sm", "ABC": "--abc-switch-track-height-sm", "brand2X": "--brand-2-x-switch-track-height-sm"}
	for prefix, want := range cases {
		if got := Variable(prefix, "Switch", "trackHeightSM"); got != want {
			t.Fatalf("%s got %s want %s", prefix, got, want)
		}
	}
	for input, want := range map[string]string{"9:theme": `\39 \:theme`, "a.b": `a\.b`, "-": `\-`, "</style>": `\3c \/style\>`} {
		if got := Escape(input); got != want {
			t.Fatalf("escape %q = %q want %q", input, got, want)
		}
	}
}

func TestNamespaceUsesECMAScriptUnicodeLowerCase(t *testing.T) {
	for prefix, want := range map[string]string{"İ": "--i\u0307-color-primary", "ΟΣ": "--ος-color-primary", "中文": "--中文-color-primary", "E\u0301": "--e\u0301-color-primary", "🌊": "--🌊-color-primary"} {
		if got := Variable(prefix, "", "colorPrimary"); got != want {
			t.Fatalf("%s got %s want %s", prefix, got, want)
		}
	}
}
