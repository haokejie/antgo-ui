package tree

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/value"
	"strconv"
)

// Freeze each record without its children; hierarchy is carried once by source indices.
func freezeNodeData(n *Node, childField string) error {
	if n.dataRaw != nil {
		return nil
	}
	var raw json.RawMessage
	var err error
	if n.Data == nil {
		raw = json.RawMessage(`{}`)
	} else {
		raw, err = json.Marshal(n.Data)
		if err != nil {
			return fmt.Errorf("tree: node data: %w", err)
		}
	}
	_, n.dataComputed = n.Data.(value.Value)
	n.childrenKind = "undefined"
	if n.dataComputed {
		data, err := computed.Decode(raw)
		if err != nil {
			return err
		}
		if data.Kind != "object" || data.Object == nil {
			return fmt.Errorf("tree: node Data must be an object")
		}
		fields := data.Object.Fields
		if child, ok := fields[childField]; ok && n.Children == nil {
			switch child.Kind {
			case "undefined":
			case "null":
				n.childrenKind = "null"
			case "array":
				if child.Array == nil {
					return fmt.Errorf("tree: malformed children array")
				}
				n.childrenKind = "array"
				n.Children = make([]Node, child.Array.Length)
				for i := range n.Children {
					v, ok := child.Array.Items[strconv.Itoa(i)]
					if !ok {
						return fmt.Errorf("tree: sparse child records are not supported")
					}
					var data value.Value
					encoded, e := json.Marshal(v)
					if e != nil {
						return e
					}
					if e = json.Unmarshal(encoded, &data); e != nil {
						return e
					}
					n.Children[i] = Node{Data: data, dataOnly: true}
				}
			default:
				return fmt.Errorf("tree: children must be an array or null")
			}
		}
		delete(fields, childField)
		n.dataRaw, err = json.Marshal(data)
	} else {
		var fields map[string]json.RawMessage
		if err = json.Unmarshal(raw, &fields); err != nil || fields == nil {
			return fmt.Errorf("tree: node Data must be a JSON object")
		}
		if child, ok := fields[childField]; ok && n.Children == nil {
			if bytes.Equal(bytes.TrimSpace(child), []byte("null")) {
				n.childrenKind = "null"
			} else {
				var records []json.RawMessage
				if err = json.Unmarshal(child, &records); err != nil {
					return fmt.Errorf("tree: children must be an array or null")
				}
				n.childrenKind = "array"
				n.Children = make([]Node, len(records))
				for i, record := range records {
					n.Children[i] = Node{Data: record, dataOnly: true}
				}
			}
		}
		delete(fields, childField)
		n.dataRaw, err = json.Marshal(fields)
	}
	if n.Children != nil {
		n.childrenKind = "array"
	}
	return err
}
