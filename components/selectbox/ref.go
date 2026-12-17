package selectbox

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"reflect"
)

// Ref identifies Select's native input. RootID identifies the nativeElement
// exposed by BaseSelectRef; no Go DOM object is manufactured for it.
type Ref struct{ id string }

func NewRef(id string) Ref    { return Ref{id: id} }
func (r Ref) ID() string      { return r.id }
func (r Ref) InputID() string { return r.id }
func (r Ref) RootID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-root"
}

// FocusOptions matches the native FocusOptions accepted by BaseSelectRef.focus.
type FocusOptions struct {
	PreventScroll bool               `json:"preventScroll"`
	FocusVisible  option.Value[bool] `json:"-"`
}

// MarshalJSON preserves optional native focusVisible, including explicit false.
func (o FocusOptions) MarshalJSON() ([]byte, error) {
	if o.FocusVisible.IsNull() {
		return nil, fmt.Errorf("selectbox: focusVisible cannot be null")
	}
	value := struct {
		PreventScroll bool  `json:"preventScroll"`
		FocusVisible  *bool `json:"focusVisible,omitempty"`
	}{PreventScroll: o.PreventScroll}
	if v, ok := o.FocusVisible.Get(); ok {
		value.FocusVisible = &v
	}
	return json.Marshal(value)
}

type ScrollAlign string

const (
	ScrollTop    ScrollAlign = "top"
	ScrollBottom ScrollAlign = "bottom"
	ScrollAuto   ScrollAlign = "auto"
)

// ScrollConfig represents virtual-list's ScrollTarget | ScrollPos union.
// Set either Index or Key, optionally with Align and Offset; alternatively set
// Top and/or Left. An empty object is also a valid ScrollPos. Null fields and
// mixed target/position branches are invalid. Key accepts a string or number;
// Some[any]("") and Some[any](0) retain their distinct native identities.
// Function-valued offsets require a client callback and are not Go commands.
type ScrollConfig struct {
	Index  option.Value[float64]
	Key    option.Value[any]
	Align  ScrollAlign
	Offset option.Value[float64]
	Top    option.Value[float64]
	Left   option.Value[float64]
}

func (r Ref) Focus(options ...FocusOptions) event.Action {
	a := refAction{ref: r, control: selectControl{Action: "focus"}}
	if len(options) > 1 {
		a.err = fmt.Errorf("selectbox: Focus accepts at most one options object")
	} else if len(options) == 1 {
		o := options[0]
		a.control.Focus = &o
	}
	return a
}

func (r Ref) Blur() event.Action {
	return refAction{ref: r, control: selectControl{Action: "blur"}}
}

func (r Ref) remove(value value.Value) event.Action {
	return refAction{ref: r, control: selectControl{Action: "remove", Value: &value}}
}

func (r Ref) refresh() event.Action {
	return refAction{ref: r, control: selectControl{Action: "refresh"}}
}

// ScrollTo mirrors BaseSelectRef.scrollTo. In rc-select 1.12.1, OptionList
// converts a number to {index: number}; it is not virtual-list's pixel offset.
// Use ScrollConfig{Top: ...} for a pixel offset. No argument omits scroll
// (undefined), nil preserves null, and ScrollConfig{} preserves an empty object.
// Source: @rc-component/select 1.12.1 BaseSelect/OptionList and
// @rc-component/virtual-list 1.6.0 List/hooks/useScrollTo.
func (r Ref) ScrollTo(args ...any) event.Action {
	a := refAction{ref: r, control: selectControl{Action: "scroll"}}
	if len(args) > 1 {
		a.err = fmt.Errorf("selectbox: ScrollTo accepts at most one argument")
		return a
	}
	if len(args) == 0 {
		return a
	}
	arg := args[0]
	if arg == nil {
		a.control.Scroll = json.RawMessage("null")
		return a
	}
	if config, ok := arg.(ScrollConfig); ok {
		a.control.Scroll, a.err = config.json()
		return a
	}
	kind := reflect.TypeOf(arg).Kind()
	switch kind {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64,
		reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64,
		reflect.Float32, reflect.Float64:
		a.control.Scroll, a.err = rawValue(arg)
	default:
		a.err = fmt.Errorf("selectbox: ScrollTo requires a number, ScrollConfig or nil; got %T", arg)
	}
	return a
}

func (c ScrollConfig) json() (json.RawMessage, error) {
	target := c.Index.IsSet() || c.Key.IsSet()
	position := c.Top.IsSet() || c.Left.IsSet()
	if c.Index.IsSet() && c.Key.IsSet() || target && position {
		return nil, fmt.Errorf("selectbox: scroll target and position branches cannot be mixed")
	}
	if !target && (c.Align != "" || c.Offset.IsSet()) {
		return nil, fmt.Errorf("selectbox: scroll align and offset require index or key")
	}
	if c.Align != "" && c.Align != ScrollTop && c.Align != ScrollBottom && c.Align != ScrollAuto {
		return nil, fmt.Errorf("selectbox: invalid scroll align %q", c.Align)
	}
	data := map[string]json.RawMessage{}
	for _, field := range []struct {
		name  string
		value option.Value[float64]
	}{{"index", c.Index}, {"offset", c.Offset}, {"top", c.Top}, {"left", c.Left}} {
		if !field.value.IsSet() {
			continue
		}
		n, ok := field.value.Get()
		if !ok {
			return nil, fmt.Errorf("selectbox: scroll %s cannot be null", field.name)
		}
		encoded, err := rawValue(n)
		if err != nil {
			return nil, fmt.Errorf("selectbox: invalid scroll %s: %w", field.name, err)
		}
		data[field.name] = encoded
	}
	if c.Key.IsSet() {
		key, ok := c.Key.Get()
		if !ok || key == nil {
			return nil, fmt.Errorf("selectbox: scroll key must be a string or number")
		}
		encoded, err := rawValue(key)
		if err != nil {
			return nil, fmt.Errorf("selectbox: invalid scroll key: %w", err)
		}
		data["key"] = encoded
	}
	if c.Align != "" {
		encoded, err := json.Marshal(c.Align)
		if err != nil {
			return nil, err
		}
		data["align"] = encoded
	}
	return json.Marshal(data)
}

// RawMessage preserves the difference between an omitted scroll argument,
// explicit null, a number and a typed object. The shared protocol validates it.
type selectControl struct {
	Action string          `json:"action"`
	Focus  *FocusOptions   `json:"focus,omitempty"`
	Scroll json.RawMessage `json:"scroll,omitempty"`
	Value  *value.Value    `json:"value,omitempty"`
}

type refAction struct {
	ref     Ref
	control selectControl
	err     error
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	if a.ref.id == "" {
		return nil, fmt.Errorf("selectbox: zero Ref")
	}
	if _, err := protocol.Marshal("SelectControl", a.control); err != nil {
		return nil, err
	}
	return event.NewCommand("select.control", a.ref.id, a.control).JSON(ctx)
}
