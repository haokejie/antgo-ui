package configuration

import (
	"github.com/haokejie/antgo-ui/option"
	"testing"
)

func TestResolveOverlayMask(t *testing.T) {
	on, off := option.Some(true), option.Some(false)
	parent := DrawerMaskConfig{Enabled: off, Blur: on, Closable: off}
	local := ModalMaskConfig{Enabled: on, Blur: off, Closable: off}
	for _, tc := range []struct {
		name                    string
		local, parent           any
		legacy                  option.Value[bool]
		enabled, blur, closable bool
	}{
		{"defaults", nil, nil, option.Value[bool]{}, true, false, true},
		{"inherit", (*ModalMaskConfig)(nil), &parent, option.Value[bool]{}, false, true, false},
		{"legacy", true, parent, on, true, true, true},
		{"override", &local, parent, on, true, false, false},
		{"disable", false, true, off, false, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			enabled, blur, closable, err := ResolveOverlayMask("modal", tc.local, tc.parent, tc.legacy)
			if err != nil || enabled != tc.enabled || blur != tc.blur || closable != tc.closable {
				t.Fatalf("mask = %t, blur = %t, closable = %t, error = %v", enabled, blur, closable, err)
			}
		})
	}
	for _, kind := range []string{"modal", "drawer"} {
		if _, _, _, err := ResolveOverlayMask(kind, "invalid", nil, on); err == nil || err.Error() != kind+": Mask requires bool or MaskConfig" {
			t.Fatalf("wrong %s error: %v", kind, err)
		}
	}
}
