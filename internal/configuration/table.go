package configuration

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

// TableConfig provides Table semantics and a default record key field.
type TableConfig struct {
	semantic.Config
	RowKey string
	Scroll *TableScrollConfig
}

func TableSemanticParts() []string {
	return []string{"root", "section", "title", "footer", "content", "header.wrapper", "header.row", "header.cell", "body.wrapper", "body.row", "body.cell", "pagination.root", "pagination.item"}
}

func EncodeTable(value *TableConfig) (*protocol.TableDefaults, error) {
	if value == nil {
		return nil, nil
	}
	slots, err := semanticstyles.TableSlots(semantic.Slots{ClassNames: value.ClassNames, Styles: value.Styles})
	if err != nil {
		return nil, err
	}
	config := value.Config
	config.ClassNames, config.Styles = slots.ClassNames, slots.Styles
	scroll, err := EncodeTableScroll(value.Scroll)
	if err != nil {
		return nil, err
	}
	out := &protocol.TableDefaults{Semantic: *semanticstyles.Encode(&config), RowKey: value.RowKey, Scroll: scroll}
	return out, validateTable(out)
}

func DecodeTable(value *protocol.TableDefaults) (*TableConfig, error) {
	if value == nil {
		return nil, nil
	}
	scroll, err := DecodeTableScroll(value.Scroll)
	if err != nil {
		return nil, err
	}
	return &TableConfig{Config: *semanticstyles.Decode(&value.Semantic), RowKey: value.RowKey, Scroll: scroll}, nil
}

func validateTable(value *protocol.TableDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, TableSemanticParts()...); err != nil {
		return err
	}
	_, err := DecodeTableScroll(value.Scroll)
	return err
}

func validateTableReferences(ctx context.Context, value *protocol.TableDefaults) error {
	if value == nil {
		return nil
	}
	return semanticstyles.ValidateReference(ctx, &value.Semantic, "Table")
}
