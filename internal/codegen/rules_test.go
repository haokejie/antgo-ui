package codegen

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"
)

// The reference is the CSS from the fixed upstream comparison, excluding
// line breaks. Generation never writes the reference hashes.
func TestStructuralStyles(t *testing.T) {
	raw, err := os.ReadFile("testdata/styles.json")
	if err != nil {
		t.Fatal(err)
	}
	var expected map[string]string
	if err = json.Unmarshal(raw, &expected); err != nil {
		t.Fatal(err)
	}
	err = styleRules(func(name string, data []byte) error {
		if !IsGenerated(name) {
			t.Errorf("unregistered schema %s", name)
		}
		var rules map[string]string
		if err := json.Unmarshal(data, &rules); err != nil {
			return err
		}
		id := strings.TrimSuffix(strings.TrimPrefix(name, "internal/schema/"), "styles/rules.json")
		for part, css := range rules {
			if part == "source" {
				continue
			}
			key := id + "/" + part
			if fmt.Sprintf("%x", sha256.Sum256([]byte(css))) != expected[key] {
				t.Errorf("different CSS: %s", key)
			}
			delete(expected, key)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	for name := range expected {
		t.Errorf("missing CSS: %s", name)
	}
}
