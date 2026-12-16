package input

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

var parts = []string{"root", "input", "prefix", "suffix", "clear", "count"}

func cloneProps(p Props) Props {
	if p.Count != nil {
		cloned := *p.Count
		p.Count = &cloned
	}
	p.Events = slices.Clone(p.Events)
	p.Attrs = maps.Clone(p.Attrs)
	p.ClassNames = maps.Clone(p.ClassNames)
	if p.Styles != nil {
		styles := semantic.Styles{}
		for part, style := range p.Styles {
			styles[part] = maps.Clone(style)
		}
		p.Styles = styles
	}
	p.Style = maps.Clone(p.Style)
	if clear, ok := p.AllowClear.(*ClearOptions); ok && clear != nil {
		copy := *clear
		p.AllowClear = &copy
	}
	return p
}

// The original templ slots are adapters into the same descriptive content path.
// Presence never depends on rendering, so empty fragments stay elements.
func slot(value any) (content.Node, error) {
	var node content.Node
	switch v := value.(type) {
	case nil:
	case content.Node:
		node = v
	case templ.Component:
		node = content.View(v)
	default:
		return node, fmt.Errorf("input: slot requires content.Node or templ.Component")
	}
	return node, node.Validate()
}

func truthy(node content.Node) bool {
	switch node.Kind() {
	case "", "null":
		return false
	case "bool":
		return node.BoolValue()
	case "text":
		return node.TextValue() != ""
	case "number":
		return node.NumberValue() != 0
	default:
		return true
	}
}

func resolveClear(local any, defaults *config.InputConfig) (bool, templ.Component, bool, error) {
	selected, err := configuration.InputClear(local)
	if err != nil {
		return false, nil, false, err
	}
	var provider *configuration.InputClearValue
	if defaults != nil {
		provider, err = configuration.InputClear(defaults.AllowClear)
		if err != nil {
			return false, nil, false, err
		}
	}
	merged := selected
	if merged == nil {
		merged = provider
	}
	if merged == nil || !merged.Enabled {
		return false, nil, false, nil
	}
	icon := content.Node{}
	disabled := option.Value[bool]{}
	if provider != nil && provider.Object {
		icon, disabled = provider.Icon, provider.Disabled
	}
	if selected != nil && selected.Object {
		// Native fallbackProp skips only undefined; null deliberately stops inheritance.
		if selected.Icon.IsSet() {
			icon = selected.Icon
		}
		if !selected.Disabled.IsNull() && selected.Disabled.IsSet() {
			disabled = selected.Disabled
		}
	}
	if !icon.IsSet() {
		return true, icons.Builtin("close-circle", nil), disabled.Or(false), nil
	}
	if !truthy(icon) {
		return true, contents.Render(content.Text("✖"), nil), disabled.Or(false), nil
	}
	return true, contents.Render(icon, nil), disabled.Or(false), nil
}

type inputSemanticCase struct {
	disabled bool
	key      string
	props    Props
	otpClass string
}

func resolveSemantics(ctx context.Context, raw Props, input *config.InputConfig, size string, baseDisabled, conditional, initialDisabled, affix bool, initialVariant config.Variant, parentDisabled bool) ([]protocol.SemanticState, protocol.SemanticState, error) {
	defaults := &semantic.Config{}
	if input != nil {
		defaults = &input.Config
	}
	possible := []bool{baseDisabled}
	if parentDisabled || conditional && !baseDisabled {
		possible = []bool{false, true}
	}
	states := []protocol.SemanticState{}
	var selected protocol.SemanticState
	cases := []inputSemanticCase{}
	search, _ := ctx.Value(searchKey{}).(*searchState)
	for _, disabled := range possible {
		if search == nil {
			cases = append(cases, inputSemanticCase{disabled: disabled, key: strconv.FormatBool(disabled), props: raw})
			continue
		}
		for _, state := range search.States {
			if !strings.HasPrefix(state.Key, strconv.FormatBool(disabled)+":") {
				continue
			}
			for _, variant := range []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined} {
				stateProps := searchInputProps(raw, state)
				stateProps.Variant = variant
				cases = append(cases, inputSemanticCase{disabled: disabled, key: state.Key + ":" + string(variant), props: stateProps})
			}
		}

	}
	password, _ := ctx.Value(passwordKey{}).(*passwordState)
	if password != nil {
		cases = append([]inputSemanticCase(nil), password.Cases...)
		for i := range cases {
			cases[i].props = cloneProps(cases[i].props)
			cases[i].props.ID = raw.ID
		}
	}
	otpCell, _ := ctx.Value(otpCellKey{}).(*otpCellState)
	if otpCell != nil {
		cases = append([]inputSemanticCase(nil), otpCell.Cases...)
		for i := range cases {
			cases[i].props = cloneProps(cases[i].props)
			cases[i].props.ID = raw.ID
		}
	}
	for _, combination := range cases {
		disabled, raw := combination.disabled, combination.props
		info := cloneProps(raw)
		info.Size, info.Disabled = size, option.Some(disabled)
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			registry := semanticstyles.Registry(ctx)
			if err := registry.Validate(defaults.Resolve, "Input"); err != nil {
				return nil, selected, err
			}
			var err error
			provider, err = registry.Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(info)})
			if err != nil {
				return nil, selected, err
			}
		}
		if raw.ResolveSemantic != nil {
			local = semantic.Clone(raw.ResolveSemantic(semantic.Info{Props: cloneProps(info)}))
		}
		for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: raw.ClassNames, Styles: raw.Styles}, local} {
			if err := semanticstyles.ValidateSlots(slots, parts...); err != nil {
				return nil, selected, err
			}
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range parts {
			layers := []semantic.Style{defaults.Styles[part], provider.Styles[part]}
			if part == "root" {
				layers = append(layers, defaults.Style)
			}
			layers = append(layers, raw.Styles[part], local.Styles[part])
			if part == "root" {
				layers = append(layers, raw.Style)
			}
			styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
		}
		if !affix {
			// RcInput's final clone applies root declarations after input declarations
			// on this same element, retaining the first property insertion positions.
			styles[0] = semanticstyles.MergeOrderedStyles("root", styles[1], styles[0])
			styles[1] = semanticstyles.OrderedStyle("input")
		}
		state := protocol.SemanticState{Key: combination.key, ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, raw.ClassNames, local.ClassNames), Styles: styles}
		if combination.otpClass != "" {
			state.ClassNames["root"] = strings.TrimSpace(state.ClassNames["root"] + " " + combination.otpClass)
		}
		states = append(states, state)
		if disabled == initialDisabled && (search == nil || state.Key == search.Selected+":"+string(initialVariant)) && (password == nil || state.Key == password.Selected) && (otpCell == nil || state.Key == otpCell.Selected) {
			selected = state
		}
	}
	if err := semanticstyles.Validate(states, parts...); err != nil {
		return nil, selected, err
	}
	if selected.Key == "" {
		return nil, selected, fmt.Errorf("input: missing initial semantic state")
	}
	return states, selected, nil
}

func (v view) hasPartClass(part, name string) bool {
	return slices.Contains(strings.Fields(v.Semantics.ClassNames[part]), v.Prefix+name)
}

func (v view) clearHidden() bool {
	return v.Value == "" || v.Disabled || v.Props.ReadOnly || v.ClearDisabled || v.hasPartClass("clear", "-clear-icon-hidden")
}

func (v view) clearHasSuffix() bool {
	return v.HasSuffix || v.ShowCount || v.hasPartClass("clear", "-clear-icon-has-suffix")
}

func (v view) countHasSuffix() bool {
	return (v.TextArea == nil && v.HasSuffix) || v.hasPartClass("count", "-show-count-has-suffix")
}
