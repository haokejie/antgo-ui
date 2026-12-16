package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

type ImageMaskConfig = DrawerMaskConfig
type ImagePreviewConfig struct {
	CloseIcon  content.Node
	Mask       any
	ClassNames semantic.ClassNames
	Styles     semantic.Styles
}
type ImageConfig struct {
	semantic.Config
	Fallback option.Value[string]
	Preview  *ImagePreviewConfig
}

func ImageSemanticParts() []string {
	return []string{"root", "image", "cover", "placeholder.progress.root", "placeholder.progress.content", "placeholder.progress.rail", "placeholder.progress.indicator", "popup.root", "popup.mask", "popup.body", "popup.footer", "popup.actions", "popup.close"}
}

func EncodeImage(value *ImageConfig) (*protocol.ImageDefaults, error) {
	if value == nil {
		return nil, nil
	}
	result := &protocol.ImageDefaults{Semantic: *semanticstyles.Encode(&value.Config)}
	if fallback, ok := value.Fallback.Get(); ok {
		result.Fallback = &fallback
	}
	if value.Preview != nil {
		preview := value.Preview
		icon, err := contents.Encode(preview.CloseIcon)
		if err != nil {
			return nil, err
		}
		mask, err := EncodeDrawerMask(preview.Mask)
		if err != nil {
			return nil, fmt.Errorf("image: preview mask: %w", err)
		}
		styles := semanticstyles.Encode(&semantic.Config{ClassNames: preview.ClassNames, Styles: preview.Styles})
		result.Preview = &protocol.ImagePreviewDefaults{CloseIcon: icon, Mask: mask, ClassNames: styles.ClassNames, Styles: styles.Styles}
	}
	return result, nil
}

func DecodeImage(value *protocol.ImageDefaults) (*ImageConfig, error) {
	if value == nil {
		return nil, nil
	}
	result := &ImageConfig{Config: *semanticstyles.Decode(&value.Semantic)}
	if value.Fallback != nil {
		result.Fallback = option.Some(*value.Fallback)
	}
	if value.Preview != nil {
		preview := value.Preview
		icon, err := contents.Decode(preview.CloseIcon)
		if err != nil {
			return nil, err
		}
		styles := semanticstyles.Decode(&protocol.SemanticDefaults{ClassNames: preview.ClassNames, Styles: preview.Styles})
		result.Preview = &ImagePreviewConfig{CloseIcon: icon, Mask: DecodeDrawerMask(preview.Mask), ClassNames: styles.ClassNames, Styles: styles.Styles}
	}
	return result, nil
}

func validateImage(value *protocol.ImageDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, ImageSemanticParts()...); err != nil {
		return err
	}
	if preview := value.Preview; preview != nil {
		if err := semanticstyles.Validate([]protocol.SemanticState{{Key: "defaults", ClassNames: preview.ClassNames, Styles: preview.Styles}}, ImageSemanticParts()...); err != nil {
			return err
		}
		if mask := preview.Mask; mask != nil && mask.Boolean != nil && (mask.Enabled != nil || mask.Blur != nil || mask.Closable != nil) {
			return fmt.Errorf("image: preview mask boolean and object are exclusive")
		}
		if _, err := contents.Decode(preview.CloseIcon); err != nil {
			return err
		}
	}
	return nil
}

func validateImageReferences(ctx context.Context, value *protocol.ImageDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateReference(ctx, &value.Semantic, "Image"); err != nil {
		return err
	}
	if value.Preview != nil {
		node, err := contents.Decode(value.Preview.CloseIcon)
		if err != nil {
			return err
		}
		if node.Kind() == "ref" {
			return contents.Registry(ctx).Validate(node.Reference())
		}
	}
	return nil
}
