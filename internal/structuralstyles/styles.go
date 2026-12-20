// Package structuralstyles expands trusted component style templates for Go SSR.
package structuralstyles

import (
	"crypto/sha256"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"regexp"
	"strings"
)

var marker = regexp.MustCompile(`\[class~="__(?:PREFIX|ROOT_PREFIX|ICON_PREFIX)__[-a-zA-Z0-9_]*"\]|__PREFIX__|__COMPONENT_PREFIX__|__HASH__|__MEDIA_SCOPE__|__ROOT_VARIABLE_PREFIX__|__ROOT_PREFIX__|__ICON_PREFIX__|__KEYFRAME_PREFIX__|--ant-`)

func ID(component, prefix, hash, variablePrefix string, rootPrefix ...string) string {
	if len(rootPrefix) > 1 {
		panic("structuralstyles: multiple root prefixes")
	}
	return styleID(component, prefix, hash, variablePrefix, rootPrefix...)
}
func IDWithIcon(component, prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return styleID(component, prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
func styleID(component, prefix, hash, variablePrefix string, extra ...string) string {
	identity := prefix + "\x00" + hash + "\x00" + variablePrefix
	for _, value := range extra {
		identity += "\x00" + value
	}
	return fmt.Sprintf("antgo-%s-style-%x", component, sha256.Sum256([]byte(identity)))
}
func CSS(source, prefix, hash, variablePrefix string, rootPrefix ...string) string {
	if len(rootPrefix) > 1 {
		panic("structuralstyles: multiple root prefixes")
	}
	var root *string
	if len(rootPrefix) == 1 {
		root = &rootPrefix[0]
	}
	return expand(source, prefix, hash, variablePrefix, root, nil, "")
}
func CSSWithIcon(source, prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return expand(source, prefix, hash, variablePrefix, &rootPrefix, &iconPrefix, "")
}
func MediaID(component, prefix, hash, variablePrefix, rootPrefix, iconPrefix, theme string) string {
	return styleID("media-"+component, prefix, hash, variablePrefix, rootPrefix, iconPrefix, theme)
}
func MediaCSS(source, prefix, hash, variablePrefix, rootPrefix, iconPrefix, theme string) string {
	return expand(source, prefix, hash, variablePrefix, &rootPrefix, &iconPrefix, theme)
}
func expand(source, prefix, hash, variablePrefix string, rootPrefix, iconPrefix *string, theme string) string {
	scope := ""
	if hash != "" {
		scope = `:where(.` + themestyle.Escape(hash) + `)`
	}
	return marker.ReplaceAllStringFunc(source, func(key string) string {
		// Expand class tokens once. Native class selectors let the browser
		// index rules by class instead of testing every class attribute.
		if strings.HasPrefix(key, `[class~="`) {
			name := key[len(`[class~="`) : len(key)-2]
			base := prefix
			switch {
			case strings.HasPrefix(name, "__ROOT_PREFIX__"):
				if rootPrefix == nil {
					panic("structuralstyles: missing root prefix")
				}
				base = *rootPrefix
				name = strings.TrimPrefix(name, "__ROOT_PREFIX__")
			case strings.HasPrefix(name, "__ICON_PREFIX__"):
				if iconPrefix == nil {
					panic("structuralstyles: missing icon prefix")
				}
				base = *iconPrefix
				name = strings.TrimPrefix(name, "__ICON_PREFIX__")
			default:
				name = strings.TrimPrefix(name, "__PREFIX__")
			}
			return "." + themestyle.Escape(base+name)
		}
		switch key {
		case "__PREFIX__":
			return semanticstyles.Quote(prefix)
		case "__COMPONENT_PREFIX__":
			return themestyle.Escape(prefix)
		case "__MEDIA_SCOPE__":
			if theme == "" {
				panic("structuralstyles: missing media scope")
			}
			return `:where([data-antgo-theme="` + semanticstyles.Quote(theme) + `"])`
		case "__HASH__":
			return scope
		case "__KEYFRAME_PREFIX__":
			if hash == "" {
				return ""
			}
			return themestyle.Escape(hash + "-")
		case "__ROOT_VARIABLE_PREFIX__":
			if rootPrefix == nil {
				panic("structuralstyles: missing root variable prefix")
			}
			return themestyle.Escape(strings.ReplaceAll(*rootPrefix, ".", ""))
		case "__ROOT_PREFIX__":
			if rootPrefix == nil {
				panic("structuralstyles: missing root prefix")
			}
			return themestyle.Escape(*rootPrefix)
		case "__ICON_PREFIX__":
			if iconPrefix == nil {
				panic("structuralstyles: missing icon prefix")
			}
			return semanticstyles.Quote(*iconPrefix)
		default:
			return themestyle.Escape(themestyle.Variable(variablePrefix, "", ""))
		}
	})
}
