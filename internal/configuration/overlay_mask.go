package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/option"
)

func maskConfig(component string, raw any) (DrawerMaskConfig, error) {
	switch v := raw.(type) {
	case nil:
		return DrawerMaskConfig{}, nil
	case bool:
		return DrawerMaskConfig{Enabled: option.Some(v)}, nil
	case DrawerMaskConfig:
		return v, nil
	case *DrawerMaskConfig:
		if v != nil {
			return *v, nil
		}
		return DrawerMaskConfig{}, nil
	}
	return DrawerMaskConfig{}, fmt.Errorf("%s: Mask requires bool or MaskConfig", component)
}

// ResolveOverlayMask preserves the legacy closable option between local and provider defaults.
func ResolveOverlayMask(component string, local, parent any, legacy option.Value[bool]) (enabled, blur, closable bool, err error) {
	a, err := maskConfig(component, parent)
	if err != nil {
		return false, false, false, err
	}
	b, err := maskConfig(component, local)
	if err != nil {
		return false, false, false, err
	}
	enabled = b.Enabled.Or(a.Enabled.Or(true))
	blur = b.Blur.Or(a.Blur.Or(false))
	closable = b.Closable.Or(legacy.Or(a.Closable.Or(true)))
	return
}
