package theme_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestPureStyleModesSurviveColdResolveAndInheritance(t *testing.T) {
	parent, err := theme.Resolve(theme.Config{Hashed: option.Some(false), ZeroRuntime: option.Some(true)}, nil)
	if err != nil || !parent.Effective.Hashed.IsSet() || parent.Effective.Hashed.Or(true) || !parent.Effective.ZeroRuntime.Or(false) {
		t.Fatalf("cold style mode lost: %+v %v", parent.Effective, err)
	}
	child, err := theme.Resolve(theme.Config{Inherit: option.Some(false)}, &parent)
	if err != nil || child.Effective.Hashed.Or(true) || !child.Effective.ZeroRuntime.Or(false) {
		t.Fatal(child.Effective, err)
	}
	child, err = theme.Resolve(theme.Config{Hashed: option.Some(true), ZeroRuntime: option.Some(false)}, &child)
	if err != nil || !child.Effective.Hashed.Or(false) || child.Effective.ZeroRuntime.Or(true) {
		t.Fatal(child.Effective, err)
	}
	for _, cfg := range []theme.Config{{Hashed: option.Null[bool]()}, {ZeroRuntime: option.Null[bool]()}} {
		if _, err := json.Marshal(cfg); err == nil {
			t.Fatal("accepted null style mode")
		}
	}
}
