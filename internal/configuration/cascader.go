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

type CascaderConfig struct {
	AllowClear any
	Suffix     content.Node
	semantic.Config
	Variant                                                                variantcontext.Variant
	ExpandIcon, LoadingIcon, RemoveIcon, SuffixIcon, ClearIcon, SearchIcon content.Node
}

func CascaderSemanticParts() []string {
	return []string{"root", "prefix", "suffix", "input", "placeholder", "content", "item", "itemContent", "itemRemove", "popup.root", "popup.list", "popup.listItem"}
}
func EncodeCascader(value *CascaderConfig) (*protocol.CascaderDefaults, error) {
	if value == nil {
		return nil, nil
	}
	if value.Variant != "" && !variantcontext.Valid(value.Variant) {
		return nil, fmt.Errorf("config: invalid Cascader variant")
	}
	slots, err := semanticstyles.PopupClassSlots(semantic.Slots{ClassNames: value.ClassNames, Styles: value.Styles}, "cascader")
	if err != nil {
		return nil, err
	}
	config := value.Config
	config.ClassNames, config.Styles = slots.ClassNames, slots.Styles
	suffix := value.Suffix
	if !suffix.IsSet() {
		suffix = value.SuffixIcon
	}
	out := &protocol.CascaderDefaults{Semantic: *semanticstyles.Encode(&config), Variant: string(value.Variant)}
	for _, slot := range []struct {
		node   content.Node
		target **protocol.ContentNode
	}{{value.ExpandIcon, &out.ExpandIcon}, {value.LoadingIcon, &out.LoadingIcon}, {value.RemoveIcon, &out.RemoveIcon}, {suffix, &out.SuffixIcon}, {value.ClearIcon, &out.ClearIcon}, {value.SearchIcon, &out.SearchIcon}} {
		node, e := contents.Encode(slot.node)
		if e != nil {
			return nil, e
		}
		*slot.target = node
	}
	out.AllowClear, err = encodeSelectClear(value.AllowClear)
	if err != nil {
		return nil, err
	}
	return out, validateCascader(out)
}
func DecodeCascader(value *protocol.CascaderDefaults) (*CascaderConfig, error) {
	if value == nil {
		return nil, nil
	}
	clear, err := decodeSelectClear(value.AllowClear)
	if err != nil {
		return nil, err
	}
	out := &CascaderConfig{AllowClear: clear, Config: *semanticstyles.Decode(&value.Semantic), Variant: variantcontext.Variant(value.Variant)}
	for _, slot := range []struct {
		node   *protocol.ContentNode
		target *content.Node
	}{{value.ExpandIcon, &out.ExpandIcon}, {value.LoadingIcon, &out.LoadingIcon}, {value.RemoveIcon, &out.RemoveIcon}, {value.SuffixIcon, &out.SuffixIcon}, {value.ClearIcon, &out.ClearIcon}, {value.SearchIcon, &out.SearchIcon}} {
		node, e := contents.Decode(slot.node)
		if e != nil {
			return nil, e
		}
		*slot.target = node
	}
	out.Suffix = out.SuffixIcon
	return out, nil
}
func validateCascader(value *protocol.CascaderDefaults) error {
	if value == nil {
		return nil
	}
	if value.Variant != "" && !variantcontext.Valid(variantcontext.Variant(value.Variant)) {
		return fmt.Errorf("config: invalid Cascader variant")
	}
	if _, err := decodeSelectClear(value.AllowClear); err != nil {
		return err
	}
	return semanticstyles.ValidateDefaults(&value.Semantic, CascaderSemanticParts()...)
}
func validateCascaderReferences(ctx context.Context, value *protocol.CascaderDefaults) error {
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
	if err := semanticstyles.ValidateReference(ctx, &value.Semantic, "Cascader"); err != nil {
		return err
	}
	for _, raw := range []*protocol.ContentNode{value.ExpandIcon, value.LoadingIcon, value.RemoveIcon, value.SuffixIcon, value.ClearIcon, value.SearchIcon} {
		node, err := contents.Decode(raw)
		if err != nil {
			return err
		}
		if node.Kind() == "ref" {
			if err = contents.Registry(ctx).Validate(node.Reference()); err != nil {
				return err
			}
		}
	}
	return nil
}
