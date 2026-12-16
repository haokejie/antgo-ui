package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/treefamily"
	"io"
	"maps"
	"strconv"

	"github.com/a-h/templ"
)

func filterTreeParent(props tree.Props[string], native map[string]any, matches []any) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "tree", props.PrefixCls)
		if err != nil {
			return err
		}
		planProps := maps.Clone(native)
		// Ant Design Tree 的上下文默认值由本次真实 Tree 使用同一配置；其余原
		// FilterDropdown props 不变，实时勾选/高亮由同一个 Table parent 提供。
		planProps["prefixCls"] = prefix
		planProps["direction"] = string(settings.Direction)
		planProps["disabled"] = props.Disabled.Or(settings.ComponentDisabled)
		planProps["virtual"] = props.Virtual.Or(settings.Virtual.Or(true))
		planProps["focusable"] = props.Focusable.Or(true)
		planProps["motion"] = props.Motion.Or(true)
		if matches == nil {
			matches = []any{}
		}
		initial, err := filterEncodePlain(map[string]any{"props": planProps, "filterMatches": matches, "loadDataEnabled": false})
		if err != nil {
			return err
		}
		frame := treefamily.Frame{Kind: "table-filter", Initial: initial, SemanticOwner: props.ID + "-root", SemanticState: "normal"}
		return tree.New(props).Render(treefamily.With(ctx, frame), w)
	})
}

// filterEncodePlain 只把原有限 JSON 包装成公共无损值，不引入 Tree 状态或算法。
func filterEncodePlain(value any) (json.RawMessage, error) {
	var encode func(any, int) (protocol.ComputedValue, error)
	encode = func(value any, depth int) (protocol.ComputedValue, error) {
		if depth > 16 {
			return protocol.ComputedValue{}, fmt.Errorf("table: filter parent nesting limit")
		}
		node := protocol.ComputedValue{}
		switch value := value.(type) {
		case nil:
			node.Kind = "null"
		case string:
			node.Kind = "string"
			node.Scalar, _ = json.Marshal(value)
		case bool:
			node.Kind = "boolean"
			node.Scalar, _ = json.Marshal(value)
		case float64:
			raw, err := json.Marshal(value)
			if err != nil {
				return node, err
			}
			node.Kind = "number"
			text := string(raw)
			node.Number = &text
		case []any:
			node.Kind = "array"
			node.Array = &protocol.ComputedArray{Length: len(value), Items: map[string]protocol.ComputedValue{}}
			for i, value := range value {
				child, err := encode(value, depth+1)
				if err != nil {
					return node, err
				}
				node.Array.Items[strconv.Itoa(i)] = child
			}
		case map[string]any:
			node.Kind = "object"
			node.Object = &protocol.ComputedObject{Fields: map[string]protocol.ComputedValue{}}
			for name, value := range value {
				child, err := encode(value, depth+1)
				if err != nil {
					return node, err
				}
				node.Object.Fields[name] = child
			}
		default:
			return node, fmt.Errorf("table: filter parent requires finite JSON, got %T", value)
		}
		return node, nil
	}
	node, err := encode(value, 0)
	if err != nil {
		return nil, err
	}
	return protocol.Marshal("ComputedValue", node)
}
