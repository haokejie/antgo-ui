package transfer

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"reflect"
	"strconv"
)

type controlAction struct {
	ref                 Ref
	action              string
	side                Side
	direction           Direction
	key, keys, checkAll any
	checked             bool
	menu                string
}

func (r Ref) Move(direction Direction) event.Action {
	return controlAction{ref: r, action: "move", direction: direction}
}
func (r Ref) Select(side Side, k any, checked bool) event.Action {
	return controlAction{ref: r, action: "select", side: side, key: k, checked: checked}
}
func (r Ref) SelectAll(side Side, keys any, checkAll any) event.Action {
	return controlAction{ref: r, action: "selectAll", side: side, keys: keys, checkAll: checkAll}
}
func (r Ref) menu(side Side, name string) event.Action {
	return controlAction{ref: r, action: "menu", side: side, menu: name}
}
func (a controlAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.ID() == "" {
		return nil, fmt.Errorf("transfer: zero Ref")
	}
	data := map[string]any{"action": a.action}
	if a.action == "move" {
		if a.direction != Left && a.direction != Right {
			return nil, fmt.Errorf("transfer: invalid move direction")
		}
		data["direction"] = a.direction
	} else {
		if a.side != Source && a.side != Target {
			return nil, fmt.Errorf("transfer: invalid selection side")
		}
		data["side"] = a.side
	}
	switch a.action {
	case "select":
		k, err := actionKey(a.key)
		if err != nil {
			return nil, err
		}
		data["key"] = k
		data["checked"] = a.checked
	case "selectAll":
		keys, err := actionKeys(a.keys)
		if err != nil {
			return nil, err
		}
		data["keys"] = keys
		switch v := a.checkAll.(type) {
		case bool:
			raw, _ := json.Marshal(v)
			data["checkAll"] = protocol.ComputedValue{Kind: "boolean", Scalar: raw}
		case string:
			if v != "replace" {
				return nil, fmt.Errorf("transfer: invalid selectAll mode")
			}
			raw, _ := json.Marshal(v)
			data["checkAll"] = protocol.ComputedValue{Kind: "string", Scalar: raw}
		default:
			return nil, fmt.Errorf("transfer: selectAll mode must be bool or replace")
		}
	case "menu":
		data["menu"] = a.menu
	}
	return event.NewCommand("transfer.control", a.ref.ID(), data).JSON(ctx)
}
func actionKey(v any) (protocol.ComputedValue, error) {
	if item, ok := v.(value.Value); ok {
		raw, err := item.MarshalJSON()
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		wire, err := protocol.Decode[protocol.ComputedValue]("ComputedValue", raw)
		if err != nil {
			return wire, err
		}
		if wire.Kind != "number" && wire.Kind != "string" {
			return wire, fmt.Errorf("transfer: key must be string or number")
		}
		if wire.Kind == "number" {
			if wire.Number == nil {
				return wire, fmt.Errorf("transfer: missing numeric key")
			}
			n, err := strconv.ParseFloat(*wire.Number, 64)
			if err != nil || math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
				return wire, fmt.Errorf("transfer: unsafe numeric key")
			}
		}
		return wire, nil
	}
	if v == nil {
		return protocol.ComputedValue{}, fmt.Errorf("transfer: missing item key")
	}
	r := reflect.ValueOf(v)
	switch r.Kind() {
	case reflect.String:
		raw, _ := json.Marshal(r.String())
		return protocol.ComputedValue{Kind: "string", Scalar: raw}, nil
	case reflect.Float32, reflect.Float64:
		n := r.Float()
		if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
			return protocol.ComputedValue{}, fmt.Errorf("transfer: unsafe numeric key")
		}
		s := strconv.FormatFloat(n, 'g', -1, 64)
		return protocol.ComputedValue{Kind: "number", Number: &s}, nil
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n := r.Int()
		if n < -9007199254740991 || n > 9007199254740991 {
			return protocol.ComputedValue{}, fmt.Errorf("transfer: unsafe numeric key")
		}
		s := strconv.FormatInt(n, 10)
		return protocol.ComputedValue{Kind: "number", Number: &s}, nil
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n := r.Uint()
		if n > 9007199254740991 {
			return protocol.ComputedValue{}, fmt.Errorf("transfer: unsafe numeric key")
		}
		s := strconv.FormatUint(n, 10)
		return protocol.ComputedValue{Kind: "number", Number: &s}, nil
	}
	return protocol.ComputedValue{}, fmt.Errorf("transfer: key must be string or number")
}
func actionKeys(raw any) (protocol.ComputedValue, error) {
	v := reflect.ValueOf(raw)
	if !v.IsValid() || (v.Kind() != reflect.Slice && v.Kind() != reflect.Array) {
		return protocol.ComputedValue{}, fmt.Errorf("transfer: keys must be an array")
	}
	items := map[string]protocol.ComputedValue{}
	for i := 0; i < v.Len(); i++ {
		item, err := actionKey(v.Index(i).Interface())
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		items[strconv.Itoa(i)] = item
	}
	return protocol.ComputedValue{Kind: "array", Array: &protocol.ComputedArray{Length: v.Len(), Items: items}}, nil
}
