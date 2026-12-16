package themeengine

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

// Raw VM vectors preserve JS presence/nullish semantics. Public theme token APIs
// separately reject invalid types/null; these inputs do not bypass that contract.
func TestDeprecatedTokensAgainstIndependentNativePresenceVectors(t *testing.T) {
	data, err := os.ReadFile("../../tests/conformance/token-warnings.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Helper []struct {
			Input    map[string]any `json:"input"`
			Expected map[string]any `json:"expectedOutput"`
			Count    int            `json:"expectedDiagnosticCount"`
		} `json:"helper"`
	}
	if err = json.Unmarshal(data, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.Helper) != 14 {
		t.Fatal("missing native vectors")
	}
	rename := func(input map[string]any) map[string]any {
		out := map[string]any{}
		for name, value := range input {
			if name == "old" {
				name = "color"
			}
			if name == "modern" {
				name = "gradientFromColor"
			}
			out[name] = value
		}
		return out
	}
	for i, row := range fixture.Helper {
		result, err := execute(nil, "applyDeprecatedTokens", "Skeleton", rename(row.Input))
		if err != nil {
			t.Fatal(i, err)
		}
		merged := map[string]any{"gradientFromColor": "default"}
		for name, value := range result["token"].(map[string]any) {
			merged[name] = value
		}
		if !reflect.DeepEqual(merged, rename(row.Expected)) {
			t.Fatalf("native case %d: %#v != %#v", i, merged, rename(row.Expected))
		}
		if len(result["warnings"].([]any)) != row.Count {
			t.Fatal(i, result)
		}
	}
}
