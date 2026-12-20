package selectbox

import (
	"github.com/haokejie/antgo-ui/internal/contents"
	"maps"
	"strconv"

	"github.com/a-h/templ"
)

func (v view) rootAttrs() templ.Attributes {
	attrs := templ.Attributes{
		"id": v.ID, "class": v.Classes, "data-antgo-component": "selectbox", "data-antgo-render-mode": v.RenderMode,
		"data-antgo-prefix": v.Prefix, "data-antgo-theme": v.Theme, "data-antgo-css-var": v.CSSVar,
		"data-antgo-css-var-user": v.Classes, "data-antgo-state-key": v.StateKey, "data-antgo-props": v.Config,
		"data-antgo-semantic-owner": v.ID, "data-antgo-semantic-state": v.Semantics.Key,
		"data-antgo-select-multiple": strconv.FormatBool(v.Multiple),
	}
	if v.Direction == "rtl" && (v.BasePopup != nil || v.FieldRoot["data-antgo-select-combobox"] == "true") {
		attrs["data-antgo-select-direction"] = "rtl"
	} else if v.Direction == "rtl" {
		attrs["dir"] = v.Direction
	}
	if v.Role != "" {
		attrs["role"] = v.Role
	}
	maps.Copy(attrs, v.FieldRoot)
	return attrs
}

func (v view) inputAttrs() templ.Attributes {
	attrs := templ.Attributes{
		"id": v.InputID, "type": "text", "disabled": v.Disabled, "readonly": !v.SearchEnabled,
		"autocomplete": "new-password", "class": templ.Classes(v.Prefix+"-input", v.Semantics.ClassNames["input"]).String(),
		"role": "combobox", "aria-expanded": "false", "aria-haspopup": "listbox", "aria-autocomplete": "list",
		"value": v.InputValue, "data-antgo-part": "select-input", "data-antgo-semantic-part": "input",
		"data-antgo-semantic-part-owner": v.ID,
	}
	maps.Copy(attrs, v.Attributes)
	return attrs
}

func (v view) nativeRoot() templ.Component {
	return contents.NativeSlot("selectbox: Components.Root", "div", nil, v.Components.Root, v.rootAttrs(), templateBody(v))
}

func (v view) nativeInput() templ.Component {
	return contents.NativeSlot("selectbox: Components.Input", "div", []string{"input", "textarea"}, v.Components.Input, v.inputAttrs(), nil)
}
