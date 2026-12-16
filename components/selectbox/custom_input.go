package selectbox

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/autocompleteinput"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/semantic"
	"reflect"
	"strings"

	"github.com/a-h/templ"
)

func validateCustomInputSemantics(states []protocol.SemanticState) error {
	var initial *protocol.SemanticStyle
	initialClass := ""
	for i, state := range states {
		var style protocol.SemanticStyle
		for _, part := range state.Styles {
			if part.Part == "input" {
				style = part
			}
		}
		if i == 0 {
			initial, initialClass = &style, state.ClassNames["input"]
		} else if state.ClassNames["input"] != initialClass || !reflect.DeepEqual(*initial, style) {
			return fmt.Errorf("autocomplete: state-dependent custom input semantics require Region rendering")
		}
	}
	return nil
}

func prepareCustomInput(ctx context.Context, child templ.Component, owner, inputID, prefix, value string, placeholder content.Node, disabled, autoFocus bool, attrs templ.Attributes, state protocol.SemanticState) (templ.Component, *protocol.SelectCustomInput, error) {
	placeholderText := ""
	switch placeholder.Kind() {
	case "", "null", "bool":
	case "text":
		placeholderText = placeholder.TextValue()
	case "number":
		placeholderText = themeengine.NumberString(placeholder.NumberValue())
	default:
		return nil, nil, fmt.Errorf("autocomplete: custom input placeholder must be scalar text")
	}
	native := templ.Attributes{"role": "combobox", "aria-expanded": "false", "aria-haspopup": "listbox", "aria-autocomplete": "list", "autocomplete": "new-password"}
	for name, value := range attrs {
		lower := strings.ToLower(name)
		if strings.HasPrefix(lower, "aria-") || lower == "tabindex" || lower == "autocomplete" || lower == "title" || lower == "inputmode" {
			native[name] = value
		}
	}
	var style semantic.Style
	for _, part := range state.Styles {
		if part.Part == "input" && len(part.Properties) > 0 {
			style = semantic.Style{}
			for name, value := range part.Properties {
				style[name] = value
			}
		}
	}
	var metadata *protocol.SelectCustomInput
	clone, err := autocompleteinput.Clone(child, autocompleteinput.Override{
		ID: inputID, Root: owner + "-custom-input-root", Owner: owner,
		Class: templ.Classes(prefix+"-input", state.ClassNames["input"]).String(),
		Value: value, Placeholder: placeholderText, Disabled: disabled, AutoFocus: autoFocus, Attrs: native, Style: style,
		OnRender: func(actual autocompleteinput.Descriptor) error {
			if metadata != nil || actual.ID == "" || actual.Root == "" {
				return fmt.Errorf("autocomplete: custom input must expose one actual controller")
			}
			metadata = &protocol.SelectCustomInput{Id: actual.ID, Root: actual.Root, ValueOwned: actual.ValueOwned, OwnedAttrs: actual.OwnedAttrs}
			return nil
		},
	})
	if err != nil {
		return nil, nil, err
	}
	var body bytes.Buffer
	if err = clone.Render(control.WithoutField(templ.ClearChildren(ctx)), &body); err != nil {
		return nil, nil, err
	}
	if metadata == nil {
		return nil, nil, fmt.Errorf("autocomplete: custom input did not expose its actual controller")
	}
	return templ.Raw(body.String()), metadata, nil
}
