package render

import (
	"fmt"

	"github.com/haokejie/antgo-ui/rendering"
)

// ModePolicy describes a component's capabilities independently of the
// application preference. The zero value is never a valid policy.
type ModePolicy uint8

const (
	PreferServer ModePolicy = iota + 1
	PreferBrowser
	ServerOnly
	BrowserOnly
)

// BrowserIf is for controls whose Go content needs a server projection.
func BrowserIf(supported bool) ModePolicy {
	if !supported {
		return ServerOnly
	}
	return PreferBrowser
}

// CollectionMode keeps small collections readable before JavaScript starts.
func CollectionMode(count int, virtual bool) ModePolicy {
	if virtual || count >= 100 {
		return PreferBrowser
	}
	return PreferServer
}

// ResolveMode treats inherited settings as preferences. A component-level
// request is strict. Explicit Auto resets the inherited preference.
func ResolveMode(local, inherited rendering.Mode, policy ModePolicy) (rendering.Mode, error) {
	if err := local.Validate(); err != nil {
		return "", err
	}
	if err := inherited.Validate(); err != nil {
		return "", err
	}
	var preferred rendering.Mode
	switch policy {
	case PreferServer, ServerOnly:
		preferred = rendering.Server
	case PreferBrowser, BrowserOnly:
		preferred = rendering.Browser
	default:
		return "", fmt.Errorf("antgo: invalid render policy %d", policy)
	}
	if policy == ServerOnly || policy == BrowserOnly {
		if local != "" && local != rendering.Auto && local != preferred {
			return "", fmt.Errorf("RenderMode %q is unsupported for this configuration", local)
		}
		return preferred, nil
	}
	if local == "" {
		local = inherited
	}
	if local == "" || local == rendering.Auto {
		return preferred, nil
	}
	return local, nil
}
