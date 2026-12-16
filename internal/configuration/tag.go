package configuration

import (
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"strings"
)

type TagVariant string

type TagConfig struct {
	semantic.Config
	Variant       TagVariant
	Closable      option.Value[bool]
	CloseIcon     content.Node
	CloseRenderer content.Ref
	CloseAttrs    map[string]string
}

func EncodeTag(value *TagConfig) (*protocol.TagDefaults, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Encode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	result := &protocol.TagDefaults{Semantic: *semanticstyles.Encode(&value.Config), Variant: string(value.Variant), CloseIcon: icon, CloseAttrs: maps.Clone(value.CloseAttrs)}
	if result.CloseAttrs == nil {
		result.CloseAttrs = map[string]string{}
	}
	if err := validateTagAttrs(result.CloseAttrs); err != nil {
		return nil, err
	}
	if value.CloseRenderer != (content.Ref{}) && value.CloseIcon.IsSet() {
		return nil, fmt.Errorf("config: Tag close content and root renderer are mutually exclusive")
	}
	if v, ok := value.Closable.Get(); ok {
		result.Closable = &v
	}
	if value.CloseRenderer != (content.Ref{}) {
		result.CloseRenderer = &protocol.ContentRef{Name: value.CloseRenderer.Name, Registry: value.CloseRenderer.Registry}
	}
	return result, nil
}
func DecodeTag(value *protocol.TagDefaults) (*TagConfig, error) {
	if value == nil {
		return nil, nil
	}
	if err := validateTagAttrs(value.CloseAttrs); err != nil {
		return nil, err
	}
	if value.CloseRenderer != nil && value.CloseIcon != nil {
		return nil, fmt.Errorf("config: Tag close content and root renderer are mutually exclusive")
	}
	icon, err := contents.Decode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	result := &TagConfig{Config: *semanticstyles.Decode(&value.Semantic), Variant: TagVariant(value.Variant), CloseIcon: icon, CloseAttrs: maps.Clone(value.CloseAttrs)}
	if value.Closable != nil {
		result.Closable = option.Some(*value.Closable)
	}
	if value.CloseRenderer != nil {
		result.CloseRenderer = content.Ref{Name: value.CloseRenderer.Name, Registry: value.CloseRenderer.Registry}
	}
	return result, nil
}

func validateTagAttrs(attrs map[string]string) error {
	native := templ.Attributes{}
	for name, value := range attrs {
		if !strings.HasPrefix(name, "aria-") && !strings.HasPrefix(name, "data-") {
			return fmt.Errorf("config: Tag close attributes must be aria/data")
		}
		native[name] = value
	}
	return render.Attributes(native)
}
