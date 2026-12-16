package theme_test

import (
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestStepsDescriptionTokenHasNoDefaultAndAcceptsNumericOverride(t *testing.T) {
	base, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if value, exists := base.Components["Steps"]["descriptionMaxWidth"]; exists {
		t.Fatalf("absent native default became a value: %#v", value)
	}
	custom, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{
		"Steps": {Token: theme.Token{"descriptionMaxWidth": 180}},
	}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if got := custom.Components["Steps"]["descriptionMaxWidth"]; got != float64(180) {
		t.Fatalf("numeric override lost: %#v", got)
	}
	if _, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{
		"Steps": {Token: theme.Token{"descriptionMaxWidth": nil}},
	}}, nil); err == nil {
		t.Fatal("explicit null must remain invalid")
	}
}
