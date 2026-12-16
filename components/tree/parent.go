package tree

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/treefamily"
	"github.com/haokejie/antgo-ui/option"
)

type parentPreparation struct {
	Prefix                                                    string                  `json:"prefix"`
	RTL                                                       bool                    `json:"rtl"`
	Fields                                                    protocol.TreeFieldNames `json:"fields"`
	Titles                                                    []string                `json:"titles"`
	Disabled, Multiple, Checkable, CheckStrictly, Selectable  bool
	DefaultExpandAll, DefaultExpandParent, AutoExpandParent   bool
	ShowIcon, BlockNode, ShowLine, Virtual, Focusable, Motion bool
	ExpandAction                                              string `json:"expandAction"`
	Height, ItemHeight, ItemScrollOffset                      *float64
	ClassName                                                 string                   `json:"className"`
	Semantics                                                 []protocol.SemanticState `json:"semantics"`
}

func hasTreeSelectParent(parent *protocol.TreeParentConfig) bool {
	return parent != nil && parent.Source != nil
}

func prepareParent(ctx context.Context, frame *treefamily.Frame) (*protocol.TreeParentConfig, parentPreparation, error) {
	var out parentPreparation
	plan, err := computed.Decode(frame.Initial)
	if err != nil {
		return nil, out, err
	}
	parent := &protocol.TreeParentConfig{Plan: plan, Source: frame.Source, State: frame.State, SemanticOwner: frame.SemanticOwner, SemanticState: frame.SemanticState}
	if frame.Kind != "" {
		kind := frame.Kind
		parent.Kind = &kind
	}
	raw, err := json.Marshal(parent)
	if err != nil {
		return nil, out, err
	}
	data, err := run(ctx, "prepareParent", raw)
	if err != nil {
		return nil, out, err
	}
	if err = json.Unmarshal(data, &out); err != nil {
		return nil, out, err
	}
	if len(out.Titles) == 0 || len(out.Semantics) != 2 {
		return nil, out, fmt.Errorf("tree: incomplete original parent preparation")
	}
	return parent, out, nil
}

func applyParent[K any](p *Props[K], native parentPreparation) {
	p.PrefixCls = native.Prefix
	p.FieldNames = FieldNames{Title: native.Fields.Title, Key: native.Fields.Key, Children: native.Fields.Children}
	p.Disabled, p.Multiple, p.Checkable, p.CheckStrictly = option.Some(native.Disabled), native.Multiple, native.Checkable, native.CheckStrictly
	p.Selectable, p.DefaultExpandAll = option.Some(native.Selectable), native.DefaultExpandAll
	p.DefaultExpandParent, p.AutoExpandParent = option.Some(native.DefaultExpandParent), native.AutoExpandParent
	p.ShowIcon, p.BlockNode = option.Some(native.ShowIcon), option.Some(native.BlockNode)
	p.Virtual, p.Focusable, p.Motion = option.Some(native.Virtual), option.Some(native.Focusable), option.Some(native.Motion)
	p.ExpandAction, p.Class = native.ExpandAction, native.ClassName
	if native.Height != nil {
		p.Height = option.Some(*native.Height)
	}
	if native.ItemHeight != nil {
		p.ItemHeight = option.Some(*native.ItemHeight)
	}
	if native.ItemScrollOffset != nil {
		p.ItemScrollOffset = option.Some(*native.ItemScrollOffset)
	}
}
