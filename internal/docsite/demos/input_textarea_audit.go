package demos

import (
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"maps"
	"net/http"
	"sort"
	"strconv"
)

// The adapter reads independently sealed declarations, never native expectations.
//
//go:embed input-textarea-audit.json
var textarea73Inputs []byte

//go:embed input-textarea-supplement-audit.json
var textarea73SupplementInputs []byte

//go:embed input-textarea-no-resize-audit.json
var textarea73NoResizeInputs []byte

//go:embed input-textarea-negative-audit.json
var textarea73NegativeInputs []byte

//go:embed input-textarea-style-collapse-audit.json
var textarea73StyleCollapseInputs []byte

//go:embed input-textarea-input-hook-audit.json
var textarea73InputHookInputs []byte

//go:embed input-textarea-transition-audit.json
var textarea73TransitionInputs []byte

type textarea73Profile struct {
	ID, Control, Locale, ReferenceOnly, ComponentKey string
	Textarea                                         map[string]json.RawMessage
	Providers                                        []map[string]json.RawMessage
	Form, FormItem                                   map[string]json.RawMessage
	FormField, HostHidden, WithInput                 bool
	ExternalInput                                    map[string]json.RawMessage
	InitialValue                                     *string
	HostWidth                                        *float64
	ObserveResize                                    *bool
	Theme                                            []string
	Token                                            theme.Token
}
type textarea73Action struct {
	Op, Method string
	Value      json.RawMessage
	Args       []json.RawMessage
}
type textarea73Dynamic struct {
	ID, ReferenceOnly string
	Initial           textarea73Profile
	Actions           []textarea73Action
}

func textarea73Data() (profiles []textarea73Profile, dynamics []textarea73Dynamic, err error) {
	for _, raw := range [][]byte{textarea73Inputs, textarea73SupplementInputs, textarea73NoResizeInputs, textarea73NegativeInputs, textarea73StyleCollapseInputs, textarea73InputHookInputs, textarea73TransitionInputs} {
		var data struct {
			Profiles []textarea73Profile
			Dynamics []textarea73Dynamic
		}
		if err = json.Unmarshal(raw, &data); err != nil {
			return nil, nil, err
		}
		profiles = append(profiles, data.Profiles...)
		dynamics = append(dynamics, data.Dynamics...)
	}
	return
}
func textarea73Undefined(raw json.RawMessage) bool {
	var object map[string]json.RawMessage
	return json.Unmarshal(raw, &object) == nil && object["$undefined"] != nil
}
func textarea73String(raw map[string]json.RawMessage, name string) string {
	if textarea73Undefined(raw[name]) {
		return ""
	}
	return tooltipGet[string](raw, name)
}
func textarea73ContentName(raw []byte) string {
	sum := sha256.Sum256(raw)
	return fmt.Sprintf("go:textarea73-clear-%x@1", sum[:8])
}
func textarea73Clear(raw json.RawMessage, provider bool) (any, error) {
	if len(raw) == 0 || textarea73Undefined(raw) {
		return nil, nil
	}
	var flag bool
	if json.Unmarshal(raw, &flag) == nil {
		return flag, nil
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(raw, &object); err != nil {
		return nil, err
	}
	node, err := password72Node(object["clearIcon"])
	if err != nil {
		return nil, err
	}
	if provider && node.Kind() == "view" {
		canonical, err := password72Canonical(object["clearIcon"])
		if err != nil {
			return nil, err
		}
		registry, err := DocContentRegistry()
		if err != nil {
			return nil, err
		}
		ref, err := registry.Ref(textarea73ContentName(canonical))
		if err != nil {
			return nil, err
		}
		node = content.Use(ref)
	}
	return input.ClearOptions{ClearIcon: node, Disabled: password72Opt[bool](object, "disabled")}, nil
}
func textarea73ContentDefinitions() ([]content.Definition, error) {
	definitions := map[string]content.Definition{}
	var visit func(any) error
	visit = func(value any) error {
		switch value := value.(type) {
		case []any:
			for _, child := range value {
				if err := visit(child); err != nil {
					return err
				}
			}
		case map[string]any:
			for name, child := range value {
				if name == "clearIcon" {
					raw, err := json.Marshal(child)
					if err != nil {
						return err
					}
					node, err := password72Node(raw)
					if err != nil {
						return err
					}
					if node.Kind() == "view" {
						definitions[textarea73ContentName(raw)] = content.Definition{Name: textarea73ContentName(raw), Content: node.Component()}
					}
				}
				if err := visit(child); err != nil {
					return err
				}
			}
		}
		return nil
	}
	for _, data := range [][]byte{textarea73Inputs, textarea73SupplementInputs, textarea73NoResizeInputs, textarea73NegativeInputs, textarea73StyleCollapseInputs, textarea73InputHookInputs, textarea73TransitionInputs} {
		var raw any
		if err := json.Unmarshal(data, &raw); err != nil {
			return nil, err
		}
		if err := visit(raw); err != nil {
			return nil, err
		}
	}
	names := []string{}
	for name := range definitions {
		names = append(names, name)
	}
	sort.Strings(names)
	result := []content.Definition{}
	for _, name := range names {
		result = append(result, definitions[name])
	}
	return result, nil
}
func textarea73Resolver(classes, styles bool) semantic.Resolver {
	return func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.TextAreaProps)
		result := semantic.Slots{}
		disabled := "unset"
		if v, ok := p.Disabled.Get(); ok {
			disabled = strconv.FormatBool(v)
		}
		size, variant := p.Size, string(p.Variant)
		if size == "" {
			size = "unset"
		}
		if variant == "" {
			variant = "unset"
		}
		if classes {
			result.ClassNames = semantic.ClassNames{"root": "fn-ta-root-" + disabled, "textarea": "fn-ta-field-" + size + "-" + variant, "clear": "fn-ta-clear", "count": "fn-ta-count"}
		}
		if styles {
			border, color := "rgb(21, 122, 43)", "rgb(15, 25, 155)"
			if p.Disabled.Or(false) {
				border, color = "rgb(171, 22, 33)", "rgb(120, 70, 80)"
			}
			result.Styles = semantic.Styles{"root": {"border-color": border}, "textarea": {"color": color}, "clear": {"color": "rgb(80, 90, 100)"}, "count": {"color": "rgb(110, 120, 130)"}}
		}
		return result
	}
}
func textarea73Definitions() []semantic.Definition {
	result := []semantic.Definition{}
	for _, which := range []string{"classes", "styles", "both"} {
		result = append(result, semantic.Definition{Name: "go:textarea73-" + which + "@1", Component: "TextArea", Resolve: textarea73Resolver(which != "styles", which != "classes")})
	}
	return result
}
func textarea73Provider(raw map[string]json.RawMessage, id string) (config.Props, error) {
	p, err := inputAuditProvider(raw, id, "textarea73")
	if err != nil {
		return p, err
	}
	p.ID = id
	if raw["iconPrefixCls"] != nil {
		p.IconPrefixCls = textarea73String(raw, "iconPrefixCls")
	}
	if value := raw["locale"]; len(value) > 0 {
		var language string
		if json.Unmarshal(value, &language) == nil {
			p.Locale, err = locale.Load(language)
			if err != nil {
				return p, err
			}
		}
	}
	data := raw["textArea"]
	if len(data) == 0 || textarea73Undefined(data) {
		return p, nil
	}
	var value map[string]json.RawMessage
	if err = json.Unmarshal(data, &value); err != nil {
		return p, err
	}
	slots, classes, styles, err := search70Slots(value)
	if err != nil {
		return p, err
	}
	clear, err := textarea73Clear(value["allowClear"], true)
	if err != nil {
		return p, err
	}
	defaults := &config.TextAreaConfig{Config: semantic.Config{Class: textarea73String(value, "className"), Style: auditStyle(value["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles}, Variant: search70Variant(value["variant"]), AllowClear: clear, AutoComplete: password72Opt[string](value, "autoComplete")}
	if classes || styles {
		which := "both"
		if !classes {
			which = "styles"
		}
		if !styles {
			which = "classes"
		}
		registry, err := SwitchSemanticRegistry()
		if err != nil {
			return p, err
		}
		defaults.Resolve, err = registry.Ref("go:textarea73-" + which + "@1")
		if err != nil {
			return p, err
		}
	}
	p.TextArea = defaults
	return p, nil
}
func textarea73Show(raw json.RawMessage, legacy bool) (any, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	if string(raw) == "null" {
		if legacy {
			return nil, nil
		}
		return option.Null[bool](), nil
	}
	var flag bool
	if json.Unmarshal(raw, &flag) == nil {
		return flag, nil
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(raw, &object); err != nil {
		return nil, err
	}
	if object["$undefined"] != nil {
		return option.Value[bool]{}, nil
	}
	if object["formatter"] != nil {
		return textarea73Show(object["formatter"], false)
	}
	mode := textarea73String(object, "$formatter")
	max := expr.If(expr.Call("equal", countInfo("maxLength"), expr.Undefined()), expr.Literal("none"), expr.String(countInfo("maxLength")))
	if mode == "fragment" {
		return input.CountFragment(input.CountElement("b", map[string]expr.Expression{"data-count-value": expr.String(countInfo("count"))}, input.CountText(expr.String(countInfo("count")))), input.CountText(expr.Literal("/")), input.CountElement("i", nil, input.CountText(max))), nil
	}
	if mode != "" {
		return input.CountText(expr.Call("concat", expr.Literal("len:"), expr.String(countInfo("count")), expr.Literal("/"), max, expr.Literal("|"), countInfo("value"))), nil
	}
	if legacy {
		return input.ShowCountOptions{}, nil
	}
	return nil, fmt.Errorf("TextArea audit: unknown count formatter %s", raw)
}
func textarea73Count(raw json.RawMessage) (*input.CountConfig, error) {
	if len(raw) == 0 || string(raw) == "null" || textarea73Undefined(raw) {
		return nil, nil
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(raw, &object); err != nil {
		return nil, err
	}
	result := &input.CountConfig{Max: password72Opt[float64](object, "max")}
	var err error
	result.Strategy, err = countAuditStrategy(object["strategy"])
	if err != nil {
		return nil, err
	}
	result.Show, err = textarea73Show(object["show"], false)
	if err != nil {
		return nil, err
	}
	if len(object["exceedFormatter"]) > 0 {
		var marker map[string]string
		if err = json.Unmarshal(object["exceedFormatter"], &marker); err != nil {
			return nil, err
		}
		switch marker["$exceed"] {
		case "codepoints":
			result.ExceedFormatter = expr.Call("join", expr.Call("slice", expr.CodePoints(countInfo("value")), expr.Literal(0), countInfo("max")), expr.Literal(""))
		case "utf16":
			result.ExceedFormatter = expr.Call("slice", countInfo("value"), expr.Literal(0), countInfo("max"))
		default:
			return nil, fmt.Errorf("TextArea audit: unsupported exceed %s", object["exceedFormatter"])
		}
	}
	return result, nil
}

type textarea73Bindings struct {
	dom        event.Binding[event.DOMEvent]
	changed    event.Binding[input.Change]
	cleared    event.Binding[input.Clear]
	pressed    event.Binding[input.PressEnter]
	resized    event.Binding[input.Resize]
	formValues event.Binding[form.ValuesChange]
	formFinish event.Binding[form.Submit[search71Values]]
	formRef    *form.Ref[search71Values]
}

func textarea73FormRef(profile textarea73Profile) (form.Ref[search71Values], error) {
	initial := search71Values{}
	if raw := profile.Form["initialValues"]; len(raw) > 0 {
		if err := json.Unmarshal(raw, &initial); err != nil {
			return form.Ref[search71Values]{}, err
		}
	}
	return form.NewRef[search71Values]("native-form", option.Some(initial)), nil
}
func textarea73Body(profile textarea73Profile, b textarea73Bindings) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		raw := profile.Textarea
		slots, classes, styles, err := search70Slots(raw)
		if err != nil {
			return err
		}
		p := input.TextAreaProps{ID: "native-input", Ref: input.NewRef("native-input"), DefaultValue: option.Some("TextArea73"), Placeholder: textarea73String(raw, "placeholder"), Size: textarea73String(raw, "size"), Status: textarea73String(raw, "status"), Variant: search70Variant(raw["variant"]), PrefixCls: textarea73String(raw, "prefixCls"), Class: textarea73String(raw, "className"), RootClass: textarea73String(raw, "rootClassName"), Name: textarea73String(raw, "name"), Style: auditStyle(raw["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles, ReadOnly: tooltipGet[bool](raw, "readOnly"), AutoFocus: tooltipGet[bool](raw, "autoFocus"), AutoComplete: password72Opt[string](raw, "autoComplete"), Disabled: password72Opt[bool](raw, "disabled"), Bordered: password72Opt[bool](raw, "bordered"), Rows: password72Opt[int](raw, "rows"), Cols: password72Opt[int](raw, "cols"), MaxLength: password72Opt[int](raw, "maxLength"), OnChange: b.changed, OnClear: b.cleared, OnPressEnter: b.pressed, Attrs: templ.Attributes{}}
		if profile.ObserveResize == nil || *profile.ObserveResize {
			p.OnResize = b.resized
		}
		// Native wrappers alter the React component path. Go Providers are
		// transparent, so the audit declares that native path explicitly.
		p.Key = key.String(fmt.Sprintf("%s:p%d:f%t:i%t", profile.ComponentKey, len(profile.Providers), profile.Form != nil, profile.FormItem != nil || profile.FormField))
		if classes || styles {
			p.ResolveSemantic = textarea73Resolver(classes, styles)
		}
		if raw["defaultValue"] != nil {
			p.DefaultValue = password72Opt[string](raw, "defaultValue")
		}
		if raw["value"] != nil && !textarea73Undefined(raw["value"]) {
			p.DefaultValue = option.Value[string]{}
			p.Value = password72Opt[string](raw, "value")
		}
		p.AllowClear, err = textarea73Clear(raw["allowClear"], false)
		if err != nil {
			return err
		}
		p.ShowCount, err = textarea73Show(raw["showCount"], true)
		if err != nil {
			return err
		}
		p.Count, err = textarea73Count(raw["count"])
		if err != nil {
			return err
		}
		if data := raw["autoSize"]; len(data) > 0 && !textarea73Undefined(data) {
			var enabled bool
			if json.Unmarshal(data, &enabled) == nil {
				p.AutoSize = enabled
			} else {
				var bounds map[string]json.RawMessage
				if err = json.Unmarshal(data, &bounds); err != nil {
					return err
				}
				p.AutoSize = input.AutoSizeOptions{MinRows: password72Opt[float64](bounds, "minRows"), MaxRows: password72Opt[float64](bounds, "maxRows")}
			}
		}
		for _, name := range []string{"wrap", "hidden", "aria-label", "title", "minLength", "required", "data-probe"} {
			if data := raw[name]; len(data) > 0 && !textarea73Undefined(data) {
				var v any
				if err = json.Unmarshal(data, &v); err != nil {
					return err
				}
				attr := name
				if name == "minLength" {
					attr = "minlength"
				}
				p.Attrs[attr] = v
			}
		}
		if profile.Control != "" {
			initial := "Held73"
			if profile.InitialValue != nil {
				initial = *profile.InitialValue
			}
			p.Value, p.DefaultValue = option.Value[string]{}, option.Value[string]{}
			if profile.Control == "echo" {
				p.Bind = state.Bind(state.New("textarea73-audit-value", initial))
			} else {
				p.Value = option.Some(initial)
			}
		}
		for _, typ := range []event.DOMType{event.Focus, event.Blur, event.KeyDown, event.KeyUp, event.MouseDown, event.MouseUp, "click", "input", "compositionstart", "compositionend", "scroll"} {
			p.Events = append(p.Events, event.DOMListener{Type: typ, Binding: b.dom})
		}
		if profile.FormField {
			p.DefaultValue, p.Value, p.Bind = option.Value[string]{}, option.Value[string]{}, state.Binding[string]{}
		}
		var node templ.Component = input.TextArea(p)
		if profile.Form != nil {
			ref, err := textarea73FormRef(profile)
			if err != nil {
				return err
			}
			if b.formRef != nil {
				ref = *b.formRef
			}
			if profile.FormField || profile.FormItem != nil {
				item := form.ItemProps{NoStyle: true, HasFeedback: password72Opt[bool](profile.FormItem, "hasFeedback"), ValidateStatus: password72Opt[form.ValidateStatus](profile.FormItem, "validateStatus")}
				if profile.FormField {
					item.Name = form.Path("query")
				}
				node = form.Item(item, node)
			}
			node = form.New(form.Props[search71Values]{Ref: ref, Variant: search70Variant(profile.Form["variant"]), Disabled: password72Opt[bool](profile.Form, "disabled"), Size: config.Size(textarea73String(profile.Form, "size")), OnValuesChange: b.formValues, OnFinish: b.formFinish}, node)
		}
		for i := len(profile.Providers) - 1; i >= 0; i-- {
			provider, err := textarea73Provider(profile.Providers[i], fmt.Sprintf("textarea73-provider-%d", i))
			if err != nil {
				return err
			}
			node = config.Provider(provider, node)
		}
		settings := config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "native-textarea73"}, Token: profile.Token}}
		for _, algorithm := range profile.Theme {
			settings.Theme.Algorithm = append(settings.Theme.Algorithm, theme.Algorithm(algorithm))
		}
		if profile.Locale != "" {
			settings.Locale, err = locale.Load(profile.Locale)
			if err != nil {
				return err
			}
		}
		width := 600.0
		if profile.HostWidth != nil {
			width = *profile.HostWidth
		}
		var external templ.Component = antgo.Text("")
		if profile.WithInput {
			external = input.New(input.Props{ID: "native-external-input", PrefixCls: textarea73String(profile.ExternalInput, "prefixCls")})
		}
		external = element.New("div", element.Props{ID: "native-external-input-host", Attrs: templ.Attributes{"hidden": true}}, external)
		host := element.New("div", element.Props{ID: "native-host", Style: semantic.Style{"width": strconv.FormatFloat(width, 'f', -1, 64) + "px"}, Attrs: templ.Attributes{"hidden": profile.HostHidden}}, external, node)
		return config.Provider(settings, host).Render(ctx, w)
	})
}
func textarea73Patch(p textarea73Profile, raw json.RawMessage) (textarea73Profile, error) {
	var patch map[string]json.RawMessage
	if err := json.Unmarshal(raw, &patch); err != nil {
		return p, err
	}
	if value := patch["textarea"]; len(value) > 0 {
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(value, &fields); err != nil {
			return p, err
		}
		p.Textarea = maps.Clone(p.Textarea)
		if p.Textarea == nil {
			p.Textarea = map[string]json.RawMessage{}
		}
		for name, value := range fields {
			p.Textarea[name] = value
		}
		delete(patch, "textarea")
	}
	if _, ok := patch["externalInput"]; ok {
		p.ExternalInput = nil
	}
	if _, ok := patch["providers"]; ok {
		p.Providers = nil
	}
	if _, ok := patch["form"]; ok {
		p.Form = nil
	}
	if _, ok := patch["formItem"]; ok {
		p.FormItem = nil
	}
	if _, ok := patch["theme"]; ok {
		p.Theme = nil
	}
	if _, ok := patch["token"]; ok {
		p.Token = nil
	}
	if _, ok := patch["initialValue"]; ok {
		p.InitialValue = nil
	}
	if _, ok := patch["hostWidth"]; ok {
		p.HostWidth = nil
	}
	rest, err := json.Marshal(patch)
	if err != nil {
		return p, err
	}
	err = json.Unmarshal(rest, &p)
	return p, err
}
func textarea73Path(id string, index int) string {
	return fmt.Sprintf("/actions/textarea73-%s-%d", id, index)
}
func textarea73Endpoint[T any](mux *http.ServeMux, app *antgo.App, path string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T](path, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func InputTextAreaAuditEndpoints(mux *http.ServeMux, app *antgo.App) (textarea73Bindings, error) {
	var b textarea73Bindings
	var err error
	b.dom, err = textarea73Endpoint[event.DOMEvent](mux, app, "/actions/textarea73-dom")
	if err != nil {
		return b, err
	}
	b.changed, err = textarea73Endpoint[input.Change](mux, app, "/actions/textarea73-changed")
	if err != nil {
		return b, err
	}
	b.cleared, err = textarea73Endpoint[input.Clear](mux, app, "/actions/textarea73-clear")
	if err != nil {
		return b, err
	}
	b.pressed, err = textarea73Endpoint[input.PressEnter](mux, app, "/actions/textarea73-enter")
	if err != nil {
		return b, err
	}
	b.resized, err = textarea73Endpoint[input.Resize](mux, app, "/actions/textarea73-resize-audit")
	if err != nil {
		return b, err
	}
	b.formValues, err = textarea73Endpoint[form.ValuesChange](mux, app, "/actions/textarea73-form-values")
	if err != nil {
		return b, err
	}
	b.formFinish, err = textarea73Endpoint[form.Submit[search71Values]](mux, app, "/actions/textarea73-form-finish")
	if err != nil {
		return b, err
	}
	_, dynamics, err := textarea73Data()
	if err != nil {
		return b, err
	}
	for _, dynamic := range dynamics {
		if dynamic.ReferenceOnly != "" {
			continue
		}
		current := dynamic.Initial
		sourceInitial := "Held73"
		if dynamic.Initial.InitialValue != nil {
			sourceInitial = *dynamic.Initial.InitialValue
		}
		for index, action := range dynamic.Actions {
			switch action.Op {
			case "patch":
				current, err = textarea73Patch(current, action.Value)
			case "set-controlled-value":
				var value string
				err = json.Unmarshal(action.Value, &value)
				current.InitialValue = &value
			default:
				continue
			}
			if err != nil {
				return b, err
			}
			profile := current
			var commands []event.Command
			if action.Op == "set-controlled-value" && current.Control == "echo" {
				commands = []event.Command{event.Send(state.Set(state.New("textarea73-audit-value", sourceInitial), *current.InitialValue))}
				profile.InitialValue = &sourceInitial
			}
			endpoint, err := event.NewEndpoint[button.Click](textarea73Path(dynamic.ID, index), func(context.Context, button.Click) (event.Result, error) {
				if len(commands) > 0 {
					return event.Result{Commands: commands}, nil
				}
				return event.Result{Fragments: []event.Fragment{event.Replace("textarea73-region", textarea73Body(profile, b))}}, nil
			}, event.WithRegions("textarea73-region"))
			if err != nil {
				return b, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		}
	}
	return b, nil
}
func InputTextAreaAudit(id string, b textarea73Bindings) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if id == "shared-count-rollback" {
			shared := state.New("textarea73-atomic-value", "A\nB")
			bad := expr.If(expr.Call("includes", countInfo("value"), expr.Literal("!")), expr.Literal(map[string]bool{"bad": true}), countInfo("count"))
			node := config.Provider(config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "native-textarea73"}}}, element.New("div", element.Props{ID: "native-host", Style: semantic.Style{"width": "600px"}},
				input.TextArea(input.TextAreaProps{ID: "native-input", Bind: state.Bind(shared), AutoSize: true, ShowCount: true, OnChange: b.changed, OnResize: b.resized, Style: semantic.Style{"margin-bottom": "30px"}}),
				input.TextArea(input.TextAreaProps{ID: "textarea73-peer", Bind: state.Bind(shared), AutoSize: true, Count: &input.CountConfig{Show: input.CountText(bad)}}),
			))
			return textarea73AuditTemplate(antgo.Region("textarea73-region", node), templ.NopComponent).Render(ctx, w)
		}
		profiles, dynamics, err := textarea73Data()
		if err != nil {
			return err
		}
		var body templ.Component
		drivers := []templ.Component{}
		for _, profile := range profiles {
			if profile.ID == id && profile.ReferenceOnly == "" {
				body = textarea73Body(profile, b)
			}
		}
		for _, dynamic := range dynamics {
			if dynamic.ID != id || dynamic.ReferenceOnly != "" {
				continue
			}
			if dynamic.Initial.Form != nil {
				ref, err := textarea73FormRef(dynamic.Initial)
				if err != nil {
					return err
				}
				b.formRef = &ref
			}
			body = textarea73Body(dynamic.Initial, b)
			for index, action := range dynamic.Actions {
				var binding event.Binding[button.Click]
				switch action.Op {
				case "patch", "set-controlled-value":
					endpoint, err := event.NewEndpoint[button.Click](textarea73Path(dynamic.ID, index), func(context.Context, button.Click) (event.Result, error) { return event.Result{}, nil }, event.WithRegions("textarea73-region"))
					if err != nil {
						return err
					}
					binding = endpoint.Binding()
				case "ref":
					ref := input.NewRef("native-input")
					var method event.Action
					switch action.Method {
					case "focus":
						opts := input.FocusOptions{}
						if len(action.Args) > 0 {
							if err = json.Unmarshal(action.Args[0], &opts); err != nil {
								return err
							}
						}
						method = ref.Focus(opts)
					case "blur":
						method = ref.Blur()
					default:
						return fmt.Errorf("TextArea audit: unsupported native Ref %s", action.Method)
					}
					binding = event.Do[button.Click](method)
				case "form-set", "form-reset", "form-submit":
					if b.formRef == nil {
						return fmt.Errorf("TextArea audit: missing Form ref")
					}
					switch action.Op {
					case "form-reset":
						binding = event.Do[button.Click](b.formRef.Reset())
					case "form-submit":
						binding = event.Do[button.Click](b.formRef.Submit())
					case "form-set":
						var values search71Values
						if err = json.Unmarshal(action.Value, &values); err != nil {
							return err
						}
						binding = event.Do[button.Click](b.formRef.SetFieldsValue(values))
					}
				default:
					continue
				}
				drivers = append(drivers, button.New(button.Props{ID: fmt.Sprintf("textarea73-action-%d", index), OnClick: binding}, antgo.Text("apply")))
			}
		}
		if body == nil {
			return fmt.Errorf("TextArea audit: unknown profile %s", id)
		}
		return textarea73AuditTemplate(antgo.Region("textarea73-region", body), antgo.Group(drivers...)).Render(ctx, w)
	})
}
