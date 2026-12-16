package configuration

import (
	"context"

	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

// NotificationConfig supplies immutable request-local Notification defaults.
// A non-nil empty object replaces the inherited defaults as a whole.
type NotificationConfig struct {
	semantic.Config
	CloseIcon content.Node
}

func NotificationSemanticParts() []string {
	return []string{"list", "listContent", "wrapper", "root", "title", "description", "actions", "icon", "section", "close", "progress"}
}

func EncodeNotification(value *NotificationConfig) (*protocol.NotificationDefaults, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Encode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	return &protocol.NotificationDefaults{Semantic: *semanticstyles.Encode(&value.Config), CloseIcon: icon}, nil
}

func DecodeNotification(value *protocol.NotificationDefaults) (*NotificationConfig, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Decode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	return &NotificationConfig{Config: *semanticstyles.Decode(&value.Semantic), CloseIcon: icon}, nil
}

func validateNotification(value *protocol.NotificationDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, NotificationSemanticParts()...); err != nil {
		return err
	}
	_, err := contents.Decode(value.CloseIcon)
	return err
}

func validateNotificationReferences(ctx context.Context, value *protocol.NotificationDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateReference(ctx, &value.Semantic, "Notification"); err != nil {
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
