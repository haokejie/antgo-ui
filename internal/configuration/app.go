package configuration

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
)

// AppConfig supplies the wrapper defaults consumed by the fixed App source.
type AppConfig struct {
	Class string
	Style semantic.Style
}

func EncodeApp(p *AppConfig) *protocol.AppDefaults {
	if p == nil {
		return nil
	}
	result := &protocol.AppDefaults{}
	if p.Class != "" {
		value := p.Class
		result.Class = &value
	}
	if p.Style != nil {
		value := map[string]string(maps.Clone(p.Style))
		result.Style = &value
	}
	return result
}

func DecodeApp(p *protocol.AppDefaults) *AppConfig {
	if p == nil {
		return nil
	}
	result := &AppConfig{}
	if p.Class != nil {
		result.Class = *p.Class
	}
	if p.Style != nil {
		result.Style = maps.Clone(*p.Style)
	}
	return result
}
func validateApp(p *protocol.AppDefaults) error {
	if p == nil {
		return nil
	}
	style := map[string]string{}
	if p.Style != nil {
		style = *p.Style
	}
	return semanticstyles.ValidateDefaults(&protocol.SemanticDefaults{Style: style, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}, "root")
}
