package configuration

import (
	"context"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

type TourConfig struct {
	semantic.Config
	CloseIcon content.Node
}

func TourSemanticParts() []string {
	return []string{"root", "cover", "close", "mask", "section", "footer", "actions", "indicator", "indicators", "header", "title", "description"}
}

func EncodeTour(value *TourConfig) (*protocol.TourDefaults, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Encode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	return &protocol.TourDefaults{Semantic: *semanticstyles.Encode(&value.Config), CloseIcon: icon}, nil
}

func DecodeTour(value *protocol.TourDefaults) (*TourConfig, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Decode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	return &TourConfig{Config: *semanticstyles.Decode(&value.Semantic), CloseIcon: icon}, nil
}

func validateTour(value *protocol.TourDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, TourSemanticParts()...); err != nil {
		return err
	}
	_, err := DecodeTour(value)
	return err
}

func validateTourReferences(ctx context.Context, value *protocol.TourDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateReference(ctx, &value.Semantic, "Tour"); err != nil {
		return err
	}
	icon, err := contents.Decode(value.CloseIcon)
	if err != nil {
		return err
	}
	if icon.Kind() == "ref" {
		return contents.Registry(ctx).Validate(icon.Reference())
	}
	return nil
}
