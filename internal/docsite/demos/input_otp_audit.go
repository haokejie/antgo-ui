package demos

import (
	"bytes"
	"context"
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
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"net/http"
	"strconv"
)

// Only independently sealed input declarations are embedded here.
//
//go:embed input-otp-audit.json
var otp74Inputs []byte

//go:embed input-otp-mask-warm-audit.json
var otp74MaskWarmInputs []byte

//go:embed input-otp-mask-repeat-audit.json
var otp74MaskRepeatInputs []byte

type otp74Profile struct {
	ID, Control, Locale, ReferenceOnly, ComponentKey string
	OTP                                              map[string]json.RawMessage
	Providers                                        []map[string]json.RawMessage
	Form, FormItem, EventOptions                     map[string]json.RawMessage
	FormField, HostHidden                            bool
	InitialValue                                     *string
	HostWidth                                        *float64
	Theme                                            []string
	Token                                            theme.Token
}
type otp74Action struct {
	Op, Method string
	Value      json.RawMessage
	Args       []json.RawMessage
}
type otp74Dynamic struct {
	ID, ReferenceOnly string
	Initial           otp74Profile
	Actions           []otp74Action
	Hydrate           bool
}

func otp74Data() (profiles []otp74Profile, dynamics []otp74Dynamic, err error) {
	for _, raw := range [][]byte{otp74Inputs, otp74MaskWarmInputs, otp74MaskRepeatInputs} {
		var data struct {
			Profiles []otp74Profile
			Dynamics []otp74Dynamic
		}
		if err = json.Unmarshal(raw, &data); err != nil {
			return nil, nil, err
		}
		profiles = append(profiles, data.Profiles...)
		dynamics = append(dynamics, data.Dynamics...)
	}
	return
}
func otp74Undefined(raw json.RawMessage) bool {
	var object map[string]json.RawMessage
	return json.Unmarshal(raw, &object) == nil && object["$undefined"] != nil
}
func otp74String(raw map[string]json.RawMessage, name string) string {
	if otp74Undefined(raw[name]) {
		return ""
	}
	return tooltipGet[string](raw, name)
}
func otp74Resolver(classes, styles bool) semantic.Resolver {
	return func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.OTPProps)
		d, size, variant, status := "unset", p.Size, string(p.Variant), p.Status
		if v, ok := p.Disabled.Get(); ok {
			d = strconv.FormatBool(v)
		}
		if size == "" {
			size = "unset"
		}
		if variant == "" {
			variant = "unset"
		}
		if status == "" {
			status = "unset"
		}
		result := semantic.Slots{}
		if classes {
			result.ClassNames = semantic.ClassNames{"root": "fn-otp-root-" + d + "-" + strconv.FormatFloat(p.Length.Or(6), 'f', -1, 64) + "-" + variant + "-" + status, "input": "fn-otp-input-" + size, "separator": "fn-otp-separator"}
		}
		if styles {
			border, color := "rgb(21, 122, 43)", "rgb(15, 25, 155)"
			if p.Disabled.Or(false) {
				border, color = "rgb(171, 22, 33)", "rgb(120, 70, 80)"
			}
			result.Styles = semantic.Styles{"root": {"border-color": border}, "input": {"color": color}, "separator": {"color": "rgb(80, 90, 100)"}}
		}
		return result
	}
}
func otp74InputResolver(classes, styles bool) semantic.Resolver {
	return func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.Props)
		d := "unset"
		if v, ok := p.Disabled.Get(); ok {
			d = strconv.FormatBool(v)
		}
		size, variant := p.Size, string(p.Variant)
		if size == "" {
			size = "unset"
		}
		if variant == "" {
			variant = "unset"
		}
		result := semantic.Slots{}
		if classes {
			result.ClassNames = semantic.ClassNames{"root": "fn-inner-root-" + d, "input": "fn-inner-input-" + size + "-" + variant}
		}
		if styles {
			result.Styles = semantic.Styles{"root": {"background-color": "rgb(235, 240, 245)"}, "input": {"letter-spacing": "1px", "color": "rgb(91, 33, 22)"}}
		}
		return result
	}
}
func otp74Definitions() []semantic.Definition {
	result := []semantic.Definition{}
	for _, which := range []string{"classes", "styles", "both"} {
		result = append(result, semantic.Definition{Name: "go:otp74-" + which + "@1", Component: "OTP", Resolve: otp74Resolver(which != "styles", which != "classes")}, semantic.Definition{Name: "go:otp74-input-" + which + "@1", Component: "Input", Resolve: otp74InputResolver(which != "styles", which != "classes")})
	}
	return result
}
func otp74Reference(classes, styles, inner bool) (semantic.Ref, error) {
	which := "both"
	if !classes {
		which = "styles"
	}
	if !styles {
		which = "classes"
	}
	prefix := "go:otp74-"
	if inner {
		prefix += "input-"
	}
	registry, err := SwitchSemanticRegistry()
	if err != nil {
		return semantic.Ref{}, err
	}
	return registry.Ref(prefix + which + "@1")
}
func otp74Provider(raw map[string]json.RawMessage, id string) (config.Props, error) {
	p := variantAuditConfig(raw)
	p.ID = id
	for _, name := range []string{"input", "otp"} {
		data := raw[name]
		if len(data) == 0 || textarea73Undefined(data) {
			continue
		}
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(data, &fields); err != nil {
			return p, err
		}
		slots, classes, styles, err := search70Slots(fields)
		if err != nil {
			return p, err
		}
		c := semantic.Config{Class: otp74String(fields, "className"), Style: auditStyle(fields["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles}
		if classes || styles {
			c.Resolve, err = otp74Reference(classes, styles, name == "input")
			if err != nil {
				return p, err
			}
		}
		variant := search70Variant(fields["variant"])
		if name == "otp" {
			p.OTP = &config.OTPConfig{Config: c, Variant: variant}
		} else {
			clear, err := textarea73Clear(fields["allowClear"], true)
			if err != nil {
				return p, err
			}
			p.Input = &config.InputConfig{Config: c, Variant: variant, AllowClear: clear, AutoComplete: password72Opt[string](fields, "autoComplete")}
		}
	}
	return p, nil
}
func otp74Formatter(raw json.RawMessage) (expr.Expression, error) {
	if len(raw) == 0 || otp74Undefined(raw) {
		return expr.Expression{}, nil
	}
	var marker map[string]string
	if err := json.Unmarshal(raw, &marker); err != nil {
		return expr.Expression{}, err
	}
	switch marker["$formatter"] {
	case "digits":
		return expr.Call("join", expr.Filter(expr.CodePoints(expr.Value()), expr.Call("includes", expr.Literal("0123456789"), expr.Item())), expr.Literal("")), nil
	case "upper":
		return expr.Upper(expr.Value()), nil
	case "lower":
		return expr.Lower(expr.Value()), nil
	case "space":
		return expr.Literal(" "), nil
	case "prefix-spaces":
		return expr.Call("concat", expr.Literal("  "), expr.Value()), nil
	case "strip-spaces":
		return expr.Call("join", expr.Filter(expr.CodePoints(expr.Value()), expr.If(expr.Call("equal", expr.Item(), expr.Literal(" ")), expr.Literal(false), expr.Literal(true))), expr.Literal("")), nil
	case "identity":
		return expr.Value(), nil
	default:
		return expr.Expression{}, fmt.Errorf("OTP audit: unknown formatter %s", raw)
	}
}
func otp74Separator(raw json.RawMessage) (any, error) {
	if len(raw) == 0 || otp74Undefined(raw) {
		return nil, nil
	}
	var marker map[string]json.RawMessage
	if json.Unmarshal(raw, &marker) == nil && marker["$separator"] != nil {
		mode := tooltipString(marker["$separator"])
		switch mode {
		case "index":
			return func(i int) content.Node { return content.Number(float64(i)) }, nil
		case "alternate":
			return func(i int) content.Node {
				if i%2 == 0 {
					return content.Text("-")
				}
				return content.Null()
			}, nil
		case "fragment":
			return func(i int) templ.Component {
				return antgo.Group(antgo.Text(strconv.Itoa(i)), element.New("b", element.Props{Attrs: templ.Attributes{"data-separator-index": strconv.Itoa(i)}}, antgo.Text("|")))
			}, nil
		case "false-zero":
			return func(i int) content.Node {
				if i == 0 {
					return content.Bool(false)
				}
				if i == 1 {
					return content.Number(0)
				}
				return content.Text("")
			}, nil
		case "editor":
			return func(i int) templ.Component {
				return element.New("input", element.Props{ID: fmt.Sprintf("native-separator-editor-%d", i), Attrs: templ.Attributes{"data-separator-editor": strconv.Itoa(i), "value": "S" + strconv.Itoa(i)}, Style: semantic.Style{"width": "36px"}})
			}, nil
		default:
			return nil, fmt.Errorf("OTP audit: unknown separator %s", mode)
		}
	}
	return otp74Node(raw)
}
func otp74Node(raw json.RawMessage) (content.Node, error) {
	var object map[string]json.RawMessage
	if json.Unmarshal(raw, &object) == nil && object["fragment"] != nil {
		var declarations []json.RawMessage
		if err := json.Unmarshal(object["fragment"], &declarations); err != nil {
			return content.Node{}, err
		}
		children := []templ.Component{}
		for i, decl := range declarations {
			node, err := otp74Node(decl)
			if err != nil {
				return content.Node{}, err
			}
			if i > 0 {
				children = append(children, templ.Raw("<!-- -->"))
			}
			children = append(children, contents.Render(node, nil))
		}
		return content.View(antgo.Group(children...)), nil
	}
	return password72Node(raw)
}

type otp74Bindings struct {
	elements   event.Binding[button.Click]
	dom        event.Binding[event.DOMEvent]
	entered    event.Binding[input.OTPInput]
	changed    event.Binding[input.OTPChange]
	formValues event.Binding[form.ValuesChange]
	formFinish event.Binding[form.Submit[search71Values]]
	formRef    *form.Ref[search71Values]
}

func otp74FormRef(profile otp74Profile) (form.Ref[search71Values], error) {
	initial := search71Values{}
	if raw := profile.Form["initialValues"]; len(raw) > 0 {
		if err := json.Unmarshal(raw, &initial); err != nil {
			return form.Ref[search71Values]{}, err
		}
	}
	return form.NewRef[search71Values]("native-form", option.Some(initial)), nil
}
func otp74Body(profile otp74Profile, b otp74Bindings) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		raw := profile.OTP
		slots, classes, styles, err := search70Slots(raw)
		if err != nil {
			return err
		}
		p := input.OTPProps{ID: "native-otp", Ref: input.NewOTPRef("native-otp"), DefaultValue: password72Opt[string](raw, "defaultValue"), Value: password72Opt[string](raw, "value"), Length: password72Opt[float64](raw, "length"), Size: otp74String(raw, "size"), Status: otp74String(raw, "status"), Variant: search70Variant(raw["variant"]), PrefixCls: otp74String(raw, "prefixCls"), Class: otp74String(raw, "className"), RootClass: otp74String(raw, "rootClassName"), Style: auditStyle(raw["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles, Disabled: password72Opt[bool](raw, "disabled"), AutoFocus: tooltipGet[bool](raw, "autoFocus"), AutoComplete: password72Opt[string](raw, "autoComplete"), Type: password72Opt[string](raw, "type"), InputMode: otp74String(raw, "inputMode"), OnInput: b.entered, OnChange: b.changed, Attrs: templ.Attributes{}}
		p.Key = key.String(fmt.Sprintf("%s:p%d:f%t:i%t", profile.ComponentKey, len(profile.Providers), profile.Form != nil, profile.FormItem != nil || profile.FormField))
		if classes || styles {
			p.ResolveSemantic = otp74Resolver(classes, styles)
		}
		if data := raw["mask"]; len(data) > 0 && !otp74Undefined(data) {
			if err = json.Unmarshal(data, &p.Mask); err != nil {
				return err
			}
		}
		p.Formatter, err = otp74Formatter(raw["formatter"])
		if err != nil {
			return err
		}
		p.Separator, err = otp74Separator(raw["separator"])
		if err != nil {
			return err
		}
		for _, name := range []string{"aria-label", "data-probe", "name", "title", "tabIndex", "role"} {
			if data := raw[name]; len(data) > 0 && !otp74Undefined(data) {
				var v any
				if err = json.Unmarshal(data, &v); err != nil {
					return err
				}
				attr := name
				if name == "tabIndex" {
					attr = "tabindex"
				}
				p.Attrs[attr] = v
			}
		}
		if profile.Control != "" {
			initial := "Held74"
			if profile.InitialValue != nil {
				initial = *profile.InitialValue
			}
			p.Value, p.DefaultValue = option.Value[string]{}, option.Value[string]{}
			if profile.Control == "echo-input" || profile.Control == "echo-change" {
				p.Bind = state.Bind(state.New("otp74-audit-value", initial))
			} else {
				p.Value = option.Some(initial)
			}
		}
		if profile.Control == "echo-input" {
			ep, e := event.NewEndpoint[input.OTPInput]("/actions/otp74-echo-input", func(context.Context, input.OTPInput) (event.Result, error) { return event.Result{}, nil })
			if e != nil {
				return e
			}
			p.OnInput = ep.Binding()
		}
		if profile.Control == "echo-change" {
			ep, e := event.NewEndpoint[input.OTPChange]("/actions/otp74-echo-change", func(context.Context, input.OTPChange) (event.Result, error) { return event.Result{}, nil })
			if e != nil {
				return e
			}
			p.OnChange = ep.Binding()
		}
		for _, typ := range []event.DOMType{event.Focus, event.Blur, event.KeyDown, event.KeyUp, event.MouseDown, event.MouseUp, "click", "paste", "compositionstart", "compositionupdate", "compositionend", "select", "beforeinput"} {
			listener := event.DOMListener{Type: typ, Binding: b.dom}
			if typ == event.KeyDown {
				var opts struct{ PreventDefault, StopPropagation bool }
				if data := profile.EventOptions["keyDown"]; len(data) > 0 {
					if err = json.Unmarshal(data, &opts); err != nil {
						return err
					}
				}
				listener.PreventDefault, listener.StopPropagation = opts.PreventDefault, opts.StopPropagation
			}
			p.Events = append(p.Events, listener)
		}
		if profile.FormField {
			p.DefaultValue, p.Value, p.Bind = option.Value[string]{}, option.Value[string]{}, state.Binding[string]{}
		}
		var node templ.Component = input.OTP(p)
		if profile.Form != nil {
			ref, err := otp74FormRef(profile)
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
			node = form.New(form.Props[search71Values]{Ref: ref, Variant: search70Variant(profile.Form["variant"]), Disabled: password72Opt[bool](profile.Form, "disabled"), Size: config.Size(otp74String(profile.Form, "size")), OnValuesChange: b.formValues, OnFinish: b.formFinish}, node)
		}
		for i := len(profile.Providers) - 1; i >= 0; i-- {
			provider, err := otp74Provider(profile.Providers[i], fmt.Sprintf("otp74-provider-%d", i))
			if err != nil {
				return err
			}
			node = config.Provider(provider, node)
		}
		settings := config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "native-otp74"}, Token: profile.Token}}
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
		host := element.New("div", element.Props{ID: "native-host", Style: semantic.Style{"width": strconv.FormatFloat(width, 'f', -1, 64) + "px"}, Attrs: templ.Attributes{"hidden": profile.HostHidden, "lang": ""}}, node)
		return config.Provider(settings, host).Render(ctx, w)
	})
}
func otp74Patch(p otp74Profile, raw json.RawMessage) (otp74Profile, error) {
	var patch map[string]json.RawMessage
	if err := json.Unmarshal(raw, &patch); err != nil {
		return p, err
	}
	if value := patch["otp"]; len(value) > 0 {
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(value, &fields); err != nil {
			return p, err
		}
		p.OTP = maps.Clone(p.OTP)
		if p.OTP == nil {
			p.OTP = map[string]json.RawMessage{}
		}
		for name, value := range fields {
			p.OTP[name] = value
		}
		delete(patch, "otp")
	}
	if _, ok := patch["providers"]; ok {
		p.Providers = nil
	}
	if _, ok := patch["form"]; ok {
		p.Form = nil
	}
	if _, ok := patch["eventOptions"]; ok {
		p.EventOptions = nil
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
func otp74Path(id string, index int) string {
	return fmt.Sprintf("/actions/otp74-%s-%d", id, index)
}
func otp74Endpoint[T any](mux *http.ServeMux, app *antgo.App, path string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T](path, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func InputOTPAuditEndpoints(mux *http.ServeMux, app *antgo.App) (otp74Bindings, error) {
	var b otp74Bindings
	var err error
	b.dom, err = otp74Endpoint[event.DOMEvent](mux, app, "/actions/otp74-dom")
	if err != nil {
		return b, err
	}
	b.entered, err = otp74Endpoint[input.OTPInput](mux, app, "/actions/otp74-audit-input")
	if err != nil {
		return b, err
	}
	b.changed, err = otp74Endpoint[input.OTPChange](mux, app, "/actions/otp74-audit-change")
	if err != nil {
		return b, err
	}
	b.formValues, err = otp74Endpoint[form.ValuesChange](mux, app, "/actions/otp74-form-values")
	if err != nil {
		return b, err
	}
	b.formFinish, err = otp74Endpoint[form.Submit[search71Values]](mux, app, "/actions/otp74-form-finish")
	if err != nil {
		return b, err
	}
	inputEcho, e := event.NewEndpoint[input.OTPInput]("/actions/otp74-echo-input", func(_ context.Context, data input.OTPInput) (event.Result, error) {
		raw, err := otp74JoinJSON(data.Values)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.NewCommand("model.set", "otp74-audit-value", raw)}}, nil
	})
	if e != nil {
		return b, e
	}
	mux.Handle(inputEcho.Path(), app.EventHandler(inputEcho))
	changeEcho, e := event.NewEndpoint[input.OTPChange]("/actions/otp74-echo-change", func(_ context.Context, data input.OTPChange) (event.Result, error) {
		if data.Value.Kind() != "string" {
			return event.Result{}, fmt.Errorf("OTP audit: change value is not string")
		}
		raw, err := data.Value.JSON()
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.NewCommand("model.set", "otp74-audit-value", raw)}}, nil
	})
	if e != nil {
		return b, e
	}
	mux.Handle(changeEcho.Path(), app.EventHandler(changeEcho))
	elements, e := event.NewEndpoint[button.Click]("/actions/otp74-elements-dark", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("otp74-region", otp74Elements(true, state.New("otp74-native-disabled", false)))}}, nil
	}, event.WithRegions("otp74-region"))
	if e != nil {
		return b, e
	}
	mux.Handle(elements.Path(), app.EventHandler(elements))
	b.elements = elements.Binding()
	_, dynamics, err := otp74Data()
	if err != nil {
		return b, err
	}
	for _, dynamic := range dynamics {
		if dynamic.ReferenceOnly != "" {
			continue
		}
		current := dynamic.Initial
		sourceInitial := "Held74"
		if dynamic.Initial.InitialValue != nil {
			sourceInitial = *dynamic.Initial.InitialValue
		}
		for index, action := range dynamic.Actions {
			switch action.Op {
			case "patch":
				current, err = otp74Patch(current, action.Value)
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
			if action.Op == "set-controlled-value" && (current.Control == "echo-input" || current.Control == "echo-change") {
				commands = []event.Command{event.Send(state.Set(state.New("otp74-audit-value", sourceInitial), *current.InitialValue))}
				profile.InitialValue = &sourceInitial
			}
			endpoint, err := event.NewEndpoint[button.Click](otp74Path(dynamic.ID, index), func(context.Context, button.Click) (event.Result, error) {
				if len(commands) > 0 {
					return event.Result{Commands: commands}, nil
				}
				return event.Result{Fragments: []event.Fragment{event.Replace("otp74-region", otp74Body(profile, b))}}, nil
			}, event.WithRegions("otp74-region"))
			if err != nil {
				return b, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		}
	}
	return b, nil
}
func InputOTPAudit(id string, b otp74Bindings) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if body, drivers, ok := otp74Special(id, b); ok {
			return otp74AuditTemplate(antgo.Region("otp74-region", body), drivers).Render(ctx, w)
		}
		profiles, dynamics, err := otp74Data()
		if err != nil {
			return err
		}
		var body templ.Component
		drivers := []templ.Component{}
		for _, profile := range profiles {
			if profile.ID == id && profile.ReferenceOnly == "" {
				body = otp74Body(profile, b)
			}
		}
		for _, dynamic := range dynamics {
			if dynamic.ID != id || dynamic.ReferenceOnly != "" {
				continue
			}
			if dynamic.Initial.Form != nil {
				ref, err := otp74FormRef(dynamic.Initial)
				if err != nil {
					return err
				}
				b.formRef = &ref
			}
			body = otp74Body(dynamic.Initial, b)

			for index, action := range dynamic.Actions {
				var binding event.Binding[button.Click]
				switch action.Op {
				case "patch", "set-controlled-value":
					endpoint, err := event.NewEndpoint[button.Click](otp74Path(dynamic.ID, index), func(context.Context, button.Click) (event.Result, error) { return event.Result{}, nil }, event.WithRegions("otp74-region"))
					if err != nil {
						return err
					}
					binding = endpoint.Binding()
				case "ref":
					ref := input.NewOTPRef("native-otp")
					var method event.Action
					switch action.Method {
					case "focus":
						method = ref.Focus()
					case "blur":
						method = ref.Blur()
					default:
						return fmt.Errorf("OTP audit: unsupported native Ref %s", action.Method)
					}
					binding = event.Do[button.Click](method)
				case "form-set", "form-reset", "form-submit":
					if b.formRef == nil {
						return fmt.Errorf("OTP audit: missing Form ref")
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
				drivers = append(drivers, button.New(button.Props{ID: fmt.Sprintf("otp74-action-%d", index), OnClick: binding}, antgo.Text("apply")))
			}
		}
		if body == nil {
			return fmt.Errorf("OTP audit: unknown profile %s", id)
		}
		return otp74AuditTemplate(antgo.Region("otp74-region", body), antgo.Group(drivers...)).Render(ctx, w)
	})
}

// Extra Go cases exercise the public transaction and Form boundaries.
func otp74Special(id string, b otp74Bindings) (templ.Component, templ.Component, bool) {
	var node templ.Component
	drivers := []templ.Component{}
	switch id {
	case "go-element-namespace":
		disabled := state.New("otp74-native-disabled", false)
		return otp74Elements(false, disabled), antgo.Group(button.New(button.Props{ID: "otp74-elements-theme", OnClick: b.elements}, antgo.Text("theme")), button.New(button.Props{ID: "otp74-elements-disabled", OnClick: event.Do[button.Click](state.Toggle(disabled))}, antgo.Text("disabled"))), true

	case "go-echo-input-unicode", "go-echo-change-unicode":
		mode := "echo-input"
		if id == "go-echo-change-unicode" {
			mode = "echo-change"
		}
		initial := ""
		return otp74Body(otp74Profile{Control: mode, InitialValue: &initial, OTP: map[string]json.RawMessage{"length": json.RawMessage("4")}}, b), templ.NopComponent, true
	case "go-form-focus":
		ref := form.NewRef[search71Values]("native-form", option.Some(search71Values{Query: "123456"}))
		node = form.New(form.Props[search71Values]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("query"), Label: "OTP code", HasFeedback: option.Some(true)}, input.OTP(input.OTPProps{ID: "native-otp", OnInput: b.entered, OnChange: b.changed})))
		drivers = append(drivers, button.New(button.Props{ID: "otp74-form-focus", OnClick: event.Do[button.Click](ref.FocusField(form.Path("query")))}, antgo.Text("focus")), button.New(button.Props{ID: "otp74-form-scroll", OnClick: event.Do[button.Click](ref.ScrollToField(form.Path("query"), form.ScrollOptions{Focus: true}))}, antgo.Text("scroll")))
	case "go-formatter-rollback", "go-shared-rollback":
		shared := state.New("otp74-atomic-value", "123456")
		p := input.OTPProps{ID: "native-otp", Bind: state.Bind(shared), OnInput: b.entered, OnChange: b.changed}
		if id == "go-formatter-rollback" {
			p.Formatter = expr.If(expr.Call("includes", expr.Value(), expr.Literal("!")), expr.Literal(1), expr.Value())
		}
		peer := input.Props{ID: "otp74-peer", Bind: state.Bind(shared), ReadOnly: true}
		if id == "go-shared-rollback" {
			peer.Count = &input.CountConfig{Show: input.CountText(expr.If(expr.Call("includes", countInfo("value"), expr.Literal("!")), expr.Literal(map[string]bool{"bad": true}), countInfo("value")))}
		}
		node = antgo.Group(input.OTP(p), input.New(peer))
	default:
		return nil, nil, false
	}
	settings := config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "native-otp74"}}}
	return config.Provider(settings, element.New("div", element.Props{ID: "native-host", Style: semantic.Style{"width": "600px"}, Attrs: templ.Attributes{"lang": ""}}, node)), antgo.Group(drivers...), true
}

// Joining JSON string bodies preserves isolated UTF-16 escapes without decoding
// individual cells through Go's UTF-8 string representation.
func otp74JoinJSON(cells []value.Value) (json.RawMessage, error) {
	var out bytes.Buffer
	out.WriteByte('"')
	for _, cell := range cells {
		if cell.IsUndefined() || cell.IsNull() {
			continue
		}
		if cell.Kind() != "string" {
			return nil, fmt.Errorf("OTP audit: cell is not string")
		}
		raw, err := cell.JSON()
		if err != nil {
			return nil, err
		}
		if len(raw) < 2 || raw[0] != '"' || raw[len(raw)-1] != '"' {
			return nil, fmt.Errorf("OTP audit: invalid string JSON")
		}
		out.Write(raw[1 : len(raw)-1])
	}
	out.WriteByte('"')
	return out.Bytes(), nil
}

func otp74Elements(updated bool, disabled state.Ref[bool]) templ.Component {
	key, color := "native-otp74", "#1677ff"
	if updated {
		key, color = "native-otp74-next", "#ad2102"
	}
	settings := config.Props{ID: "otp74-native-elements", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: key, Prefix: option.Some("Raw74")}, Token: theme.Token{"colorPrimary": color}}}
	return config.Provider(settings, element.New("div", element.Props{ID: "native-host", Class: "raw-host-own", Attrs: templ.Attributes{"lang": ""}},
		element.New("input", element.Props{ID: "otp74-raw-editor", Class: "raw-editor-own", Attrs: templ.Attributes{"value": "raw draft"}, Style: semantic.Style{"width": "100px", "color": "var(--ant-color-primary)"}, DisabledWhen: state.Truth(disabled)}),
		element.New("input", element.Props{ID: "otp74-caller-key", Class: "native-otp74", Attrs: templ.Attributes{"value": "caller key"}, Style: semantic.Style{"color": "var(--ant-color-primary)"}}),
		element.New("button", element.Props{ID: "otp74-raw-button", Class: "raw-button-own", Attrs: templ.Attributes{"type": "button"}, Style: semantic.Style{"color": "var(--ant-color-primary)"}}, antgo.Text("raw button")),
		input.OTP(input.OTPProps{ID: "otp74-class-tokens", Length: option.Some(3.0), DefaultValue: option.Some("ABC"), Class: "caller\u00a0root", ClassNames: semantic.ClassNames{"root": "semantic\u00a0root", "separator": "semantic\u00a0separator"}, Separator: "-"})))
}
