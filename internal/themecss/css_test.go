package themecss_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/theme"
	"os"
	"strings"
	"testing"
)

func TestSharedValueFixtures(t *testing.T) {
	data, err := os.ReadFile("testdata/values.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Input, Expected string
		Valid           bool
	}
	if err = json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	for _, test := range cases {
		actual, err := themecss.Value(test.Input)
		if test.Valid && (err != nil || actual != test.Expected) || !test.Valid && err == nil {
			t.Errorf("Value(%q)=%q,%v expected valid=%v %q", test.Input, actual, err, test.Valid, test.Expected)
		}
	}
}

func TestComponentBooleanUnionCSSKeepsResolvedData(t *testing.T) {
	for _, visible := range []any{"auto", true, false} {
		result, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{"InputNumber": {Token: theme.Token{"handleVisible": visible}}}}, nil)
		if err != nil {
			t.Fatal(err)
		}
		if result.Components["InputNumber"]["handleVisible"] != visible {
			t.Fatal("component data changed")
		}
		css, err := themecss.Serialize("antgo-theme-root", true, map[string]any(result.Token), func(name string) map[string]any {
			if name == "InputNumber" {
				return map[string]any(result.Components[name])
			}
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(css, "--ant-input-number-handle-visible:auto;") != (visible == "auto") {
			t.Fatal("string variable presence changed")
		}
		if strings.Contains(css, "--ant-input-number-handle-visible:true;") || strings.Contains(css, "--ant-input-number-handle-visible:false;") {
			t.Fatal("boolean serialized as CSS")
		}
		if !strings.Contains(css, "--ant-input-number-control-width:90px;") {
			t.Fatal("numeric component variables lost")
		}
	}
	if _, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{"InputNumber": {Token: theme.Token{"controlWidth": true}}}}, nil); err == nil {
		t.Fatal("numeric token type validation weakened")
	}
}
