package configuration

import (
	"context"

	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

// TransferConfig supplies immutable request-local Transfer defaults.
// A non-nil empty object replaces the inherited defaults as a whole.
type TransferConfig struct {
	semantic.Config
	SelectionsIcon content.Node
}

func TransferSemanticParts() []string {
	return []string{"root", "section", "header", "title", "body", "list", "item", "itemIcon", "itemContent", "footer", "actions", "source.section", "source.header", "source.title", "source.body", "source.list", "source.item", "source.itemIcon", "source.itemContent", "source.footer", "target.section", "target.header", "target.title", "target.body", "target.list", "target.item", "target.itemIcon", "target.itemContent", "target.footer"}
}

func EncodeTransfer(value *TransferConfig) (*protocol.TransferDefaults, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Encode(value.SelectionsIcon)
	if err != nil {
		return nil, err
	}
	return &protocol.TransferDefaults{Semantic: *semanticstyles.Encode(&value.Config), SelectionsIcon: icon}, nil
}

func DecodeTransfer(value *protocol.TransferDefaults) (*TransferConfig, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Decode(value.SelectionsIcon)
	if err != nil {
		return nil, err
	}
	return &TransferConfig{Config: *semanticstyles.Decode(&value.Semantic), SelectionsIcon: icon}, nil
}

func validateTransfer(value *protocol.TransferDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, TransferSemanticParts()...); err != nil {
		return err
	}
	_, err := contents.Decode(value.SelectionsIcon)
	return err
}

func validateTransferReferences(ctx context.Context, value *protocol.TransferDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateReference(ctx, &value.Semantic, "Transfer"); err != nil {
		return err
	}
	icon, err := contents.Decode(value.SelectionsIcon)
	if err != nil {
		return err
	}
	if icon.Kind() == "ref" {
		return contents.Registry(ctx).Validate(icon.Reference())
	}
	return nil
}
