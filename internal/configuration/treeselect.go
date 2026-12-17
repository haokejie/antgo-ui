package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/semantic"
)

type TreeSelectConfig struct {
	AllowClear any
	semantic.Config
	Variant      variantcontext.Variant
	SwitcherIcon content.Node
}

func TreeSelectSemanticParts() []string {
	return []string{"root", "prefix", "suffix", "input", "placeholder", "content", "item", "itemContent", "itemRemove", "popup.root", "popup.item", "popup.itemTitle", "popup.itemSwitcher"}
}

func EncodeTreeSelect(value *TreeSelectConfig) (*protocol.TreeSelectDefaults, error) {
	if value == nil {
		return nil, nil
	}
	slots, err := semanticstyles.PopupClassSlots(semantic.Slots{ClassNames: value.ClassNames, Styles: value.Styles}, "treeselect")
	if err != nil {
		return nil, err
	}
	config := value.Config
	config.ClassNames, config.Styles = slots.ClassNames, slots.Styles
	icon, err := contents.Encode(value.SwitcherIcon)
	if err != nil {
		return nil, err
	}
	out := &protocol.TreeSelectDefaults{Semantic: *semanticstyles.Encode(&config), Variant: string(value.Variant), SwitcherIcon: icon}
	out.AllowClear, err = encodeSelectClear(value.AllowClear)
	if err != nil {
		return nil, err
	}
	return out, validateTreeSelect(out)
}

func DecodeTreeSelect(value *protocol.TreeSelectDefaults) (*TreeSelectConfig, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Decode(value.SwitcherIcon)
	if err != nil {
		return nil, err
	}
	clear, err := decodeSelectClear(value.AllowClear)
	if err != nil {
		return nil, err
	}
	return &TreeSelectConfig{AllowClear: clear, Config: *semanticstyles.Decode(&value.Semantic), Variant: variantcontext.Variant(value.Variant), SwitcherIcon: icon}, nil
}

func validateTreeSelect(value *protocol.TreeSelectDefaults) error {
	if value == nil {
		return nil
	}
	if value.Variant != "" && !variantcontext.Valid(variantcontext.Variant(value.Variant)) {
		return fmt.Errorf("config: invalid TreeSelect variant")
	}
	if _, err := decodeSelectClear(value.AllowClear); err != nil {
		return err
	}
	return semanticstyles.ValidateDefaults(&value.Semantic, TreeSelectSemanticParts()...)
}

func validateTreeSelectReferences(ctx context.Context, value *protocol.TreeSelectDefaults) error {
	if value == nil {
		return nil
	}
	if value.AllowClear != nil && value.AllowClear.Icon != nil {
		icon, err := contents.Decode(value.AllowClear.Icon)
		if err != nil {
			return err
		}
		if icon.Kind() == "ref" {
			if err = contents.Registry(ctx).Validate(icon.Reference()); err != nil {
				return err
			}
		}
	}
	if err := semanticstyles.ValidateReference(ctx, &value.Semantic, "TreeSelect"); err != nil {
		return err
	}
	node, err := contents.Decode(value.SwitcherIcon)
	if err != nil {
		return err
	}
	if node.Kind() == "ref" {
		return contents.Registry(ctx).Validate(node.Reference())
	}
	return nil
}
