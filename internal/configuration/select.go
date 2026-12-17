package configuration

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"math"
	"reflect"
)

// AutoCompleteConfig has its own allowClear configuration. Select defaults
// still supply the shared legacy icon but do not enable the combobox button.
type AutoCompleteConfig struct{ AllowClear any }

func EncodeAutoComplete(value *AutoCompleteConfig) (*protocol.AutoCompleteDefaults, error) {
	if value == nil {
		return nil, nil
	}
	clear, err := encodeSelectClear(value.AllowClear)
	if err != nil {
		return nil, err
	}
	return &protocol.AutoCompleteDefaults{AllowClear: clear}, nil
}

func DecodeAutoComplete(value *protocol.AutoCompleteDefaults) (*AutoCompleteConfig, error) {
	if value == nil {
		return nil, nil
	}
	clear, err := decodeSelectClear(value.AllowClear)
	if err != nil {
		return nil, err
	}
	return &AutoCompleteConfig{AllowClear: clear}, nil
}

// SelectSuffixCase selects prepared content using the live BaseSelect state.
// When must yield a boolean. Its expr.Value() exposes searchValue, open,
// focused, showSearch and loading.
type SelectSuffixCase struct {
	When    expr.Expression
	Content content.Node
}

func SelectSuffixConditions(rules []SelectSuffixCase) ([]protocol.Expression, error) {
	if len(rules) == 0 {
		return nil, nil
	}
	out := make([]protocol.Expression, len(rules))
	for i, rule := range rules {
		if !rule.When.IsSet() {
			return nil, fmt.Errorf("selectbox: SuffixRender[%d] requires When", i)
		}
		test, err := SelectExpression(rule.When)
		if err != nil {
			return nil, fmt.Errorf("selectbox: SuffixRender[%d]: %w", i, err)
		}
		out[i] = *test
	}
	return out, nil
}

// SelectConfig replaces an inherited Select defaults object as a whole.
// Content defaults use the same serializable nodes as other Provider defaults.
type SelectConfig struct {
	AutoComplete option.Value[string]
	Suffix       content.Node
	SuffixRender []SelectSuffixCase
	semantic.Config
	Variant                                                                          variantcontext.Variant
	ShowSearch                                                                       any
	AllowClear                                                                       any
	ClearIcon, LoadingIcon, MenuItemSelectedIcon, RemoveIcon, SuffixIcon, SearchIcon content.Node
}

// SelectClearOptions is the native boolean/object alternative to allowClear.
// An empty object enables clearing and inherits the component defaults.
type SelectClearOptions struct {
	TabIndex  option.Value[int]
	Disabled  option.Value[bool]
	ClearIcon content.Node
	Label     option.Value[string]
}

func EncodeSelect(value *SelectConfig) (*protocol.SelectDefaults, error) {
	if value == nil {
		return nil, nil
	}
	if value.Variant != "" && !variantcontext.Valid(value.Variant) {
		return nil, fmt.Errorf("config: invalid Select variant")
	}
	out := &protocol.SelectDefaults{Semantic: *semanticstyles.Encode(&value.Config), Variant: string(value.Variant)}
	if value.AutoComplete.IsNull() {
		return nil, fmt.Errorf("config: Select autoComplete cannot be null")
	}
	if v, ok := value.AutoComplete.Get(); ok {
		out.AutoComplete = &v
	}
	suffix := value.Suffix
	if len(value.SuffixRender) > 0 {
		if suffix.IsSet() {
			return nil, fmt.Errorf("config: Select Suffix and SuffixRender are exclusive")
		}
		conditions, err := SelectSuffixConditions(value.SuffixRender)
		if err != nil {
			return nil, err
		}
		for i, rule := range value.SuffixRender {
			node, err := contents.Encode(rule.Content)
			if err != nil {
				return nil, err
			}
			out.SuffixRender = append(out.SuffixRender, protocol.SelectSuffixRule{When: conditions[i], Content: node})
		}
	} else if !suffix.IsSet() {
		suffix = value.SuffixIcon
	}
	var err error
	out.ShowSearch, err = EncodeSelectSearch(value.ShowSearch)
	if err != nil {
		return nil, err
	}
	for _, slot := range []struct {
		node content.Node
		dest **protocol.ContentNode
	}{
		{value.ClearIcon, &out.ClearIcon}, {value.LoadingIcon, &out.LoadingIcon},
		{value.MenuItemSelectedIcon, &out.MenuItemSelectedIcon}, {value.RemoveIcon, &out.RemoveIcon},
		{suffix, &out.SuffixIcon}, {value.SearchIcon, &out.SearchIcon},
	} {
		n, err := contents.Encode(slot.node)
		if err != nil {
			return nil, err
		}
		*slot.dest = n
	}
	out.AllowClear, err = encodeSelectClear(value.AllowClear)
	return out, err
}

func encodeSelectClear(clear any) (*protocol.SelectClearSpec, error) {
	if p, ok := clear.(*SelectClearOptions); ok {
		if p == nil {
			clear = nil
		} else {
			clear = *p
		}
	}
	switch v := clear.(type) {
	case nil:
		return nil, nil
	case bool:
		return &protocol.SelectClearSpec{Enabled: v}, nil
	case SelectClearOptions:
		n, err := contents.Encode(v.ClearIcon)
		if err != nil {
			return nil, err
		}
		spec := &protocol.SelectClearSpec{Enabled: true, Object: true, Icon: n}
		if v.Disabled.IsNull() || v.TabIndex.IsNull() {
			return nil, fmt.Errorf("config: clear disabled and tabIndex cannot be null")
		}
		if disabled, ok := v.Disabled.Get(); ok {
			spec.Disabled = &disabled
		}
		if index, ok := v.TabIndex.Get(); ok {
			spec.TabIndex = &index
		}
		if v.Label.IsNull() {
			spec.Label = json.RawMessage("null")
		} else if label, ok := v.Label.Get(); ok {
			spec.Label, err = json.Marshal(label)
			if err != nil {
				return nil, err
			}
		}
		return spec, nil
	default:
		return nil, fmt.Errorf("config: Select allowClear requires bool or SelectClearOptions")
	}
}

func DecodeSelect(value *protocol.SelectDefaults) (*SelectConfig, error) {
	if value == nil {
		return nil, nil
	}
	if value.Variant != "" && !variantcontext.Valid(variantcontext.Variant(value.Variant)) {
		return nil, fmt.Errorf("config: invalid Select variant")
	}
	out := &SelectConfig{Config: *semanticstyles.Decode(&value.Semantic), Variant: variantcontext.Variant(value.Variant)}
	if value.AutoComplete != nil {
		out.AutoComplete = option.Some(*value.AutoComplete)
	}
	var err error
	out.ShowSearch, err = DecodeSelectSearch(value.ShowSearch)
	if err != nil {
		return nil, err
	}
	for _, slot := range []struct {
		node *protocol.ContentNode
		dest *content.Node
	}{
		{value.ClearIcon, &out.ClearIcon}, {value.LoadingIcon, &out.LoadingIcon},
		{value.MenuItemSelectedIcon, &out.MenuItemSelectedIcon}, {value.RemoveIcon, &out.RemoveIcon},
		{value.SuffixIcon, &out.SuffixIcon}, {value.SearchIcon, &out.SearchIcon},
	} {
		n, err := contents.Decode(slot.node)
		if err != nil {
			return nil, err
		}
		*slot.dest = n
	}
	out.Suffix = out.SuffixIcon
	if len(value.SuffixRender) > 0 && out.Suffix.IsSet() {
		return nil, fmt.Errorf("config: Select suffix has multiple owners")
	}
	for _, rule := range value.SuffixRender {
		raw, err := protocol.Marshal("Expression", rule.When)
		if err != nil {
			return nil, err
		}
		test, err := expr.Parse(raw, false)
		if err != nil {
			return nil, err
		}
		node, err := contents.Decode(rule.Content)
		if err != nil {
			return nil, err
		}
		out.SuffixRender = append(out.SuffixRender, SelectSuffixCase{When: test, Content: node})
	}
	out.AllowClear, err = decodeSelectClear(value.AllowClear)
	return out, err
}

func decodeSelectClear(clear *protocol.SelectClearSpec) (any, error) {
	if clear == nil {
		return nil, nil
	}
	if !clear.Object {
		if clear.Icon != nil || len(clear.Label) != 0 || clear.Disabled != nil || clear.TabIndex != nil {
			return nil, fmt.Errorf("config: boolean Select allowClear has object fields")
		}
		return clear.Enabled, nil
	}
	if !clear.Enabled {
		return nil, fmt.Errorf("config: Select clear object must enable clearing")
	}
	n, err := contents.Decode(clear.Icon)
	if err != nil {
		return nil, err
	}
	v := SelectClearOptions{ClearIcon: n}
	if clear.TabIndex != nil {
		v.TabIndex = option.Some(*clear.TabIndex)
	}
	if clear.Disabled != nil {
		v.Disabled = option.Some(*clear.Disabled)
	}
	if len(clear.Label) != 0 {
		var label *string
		if err := json.Unmarshal(clear.Label, &label); err != nil {
			return nil, fmt.Errorf("config: Select clear label requires string or null: %w", err)
		}
		if label == nil {
			v.Label = option.Null[string]()
		} else {
			v.Label = option.Some(*label)
		}
	}
	return v, nil
}

// SelectPopupWidth normalizes the shared ConfigProvider/Select width union.
func SelectPopupWidth(value any) (json.RawMessage, bool, error) {
	switch v := value.(type) {
	case nil:
		return json.RawMessage("true"), true, nil
	case bool:
		b, _ := json.Marshal(v)
		return b, v, nil
	case option.Value[bool]:
		n, ok := v.Get()
		if !ok {
			return SelectPopupWidth(nil)
		}
		return SelectPopupWidth(n)
	case option.Value[float64]:
		n, ok := v.Get()
		if !ok {
			return SelectPopupWidth(nil)
		}
		return SelectPopupWidth(n)
	case option.Value[int]:
		n, ok := v.Get()
		if !ok {
			return SelectPopupWidth(nil)
		}
		return SelectPopupWidth(n)
	}
	v := reflect.ValueOf(value)
	var n float64
	switch v.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(v.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(v.Uint())
	case reflect.Float32, reflect.Float64:
		n = v.Float()
	default:
		return nil, false, fmt.Errorf("selectbox: popupMatchSelectWidth requires boolean or number")
	}
	if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
		return nil, false, fmt.Errorf("selectbox: popupMatchSelectWidth must be finite and safe")
	}
	b, err := json.Marshal(n)
	return b, true, err
}
func DecodeSelectPopupWidth(raw json.RawMessage) (any, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	var value any
	d := json.NewDecoder(bytes.NewReader(raw))
	d.UseNumber()
	if err := d.Decode(&value); err != nil {
		return nil, err
	}
	if n, ok := value.(json.Number); ok {
		f, err := n.Float64()
		if err != nil {
			return nil, err
		}
		value = f
	}
	if value == nil {
		return nil, fmt.Errorf("config: popupMatchSelectWidth cannot be null")
	}
	if _, _, err := SelectPopupWidth(value); err != nil {
		return nil, err
	}
	return value, nil
}

// SelectPopupWidthProvided distinguishes the old option.Value spellings from a
// local width override before resolving the ConfigProvider fallback.
func SelectPopupWidthProvided(value any) bool {
	switch v := value.(type) {
	case nil:
		return false
	case option.Value[bool]:
		_, ok := v.Get()
		return ok
	case option.Value[float64]:
		_, ok := v.Get()
		return ok
	case option.Value[int]:
		_, ok := v.Get()
		return ok
	default:
		return true
	}
}
