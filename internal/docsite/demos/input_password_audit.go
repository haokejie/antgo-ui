package demos

import (
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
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
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"maps"
	"net/http"
	"sort"
	"strings"

	"github.com/a-h/templ"
)

// Only independently sealed inputs are read by the runtime audit adapter.
//
//go:embed input-password-audit.json
var password72Inputs []byte

//go:embed input-password-reset-audit.json
var password72ResetInputs []byte

type password72Profile struct {
	ID                                             string
	Password                                       map[string]json.RawMessage
	Providers                                      []map[string]json.RawMessage
	Form                                           map[string]json.RawMessage
	FormField                                      bool
	Control, VisibleControl, Locale, ReferenceOnly string
	InitialValue                                   *string
	Theme                                          []string
}
type password72Action struct {
	Op, Method, Key, Type string
	Value                 json.RawMessage
	Args                  []json.RawMessage
}
type password72Dynamic struct {
	ID, ReferenceOnly string
	Initial           password72Profile
	Actions           []password72Action
}

func password72Data() ([]password72Profile, []password72Dynamic, error) {
	var data struct {
		Profiles []password72Profile
		Dynamics []password72Dynamic
	}
	err := json.Unmarshal(password72Inputs, &data)
	if err != nil {
		return nil, nil, err
	}
	var resets struct{ Dynamics []password72Dynamic }
	if err = json.Unmarshal(password72ResetInputs, &resets); err != nil {
		return nil, nil, err
	}
	data.Dynamics = append(data.Dynamics, resets.Dynamics...)
	return data.Profiles, data.Dynamics, nil
}
func password72Node(raw json.RawMessage) (content.Node, error) {
	var object map[string]json.RawMessage
	if json.Unmarshal(raw, &object) == nil && object["fragment"] != nil {
		var values []json.RawMessage
		if err := json.Unmarshal(object["fragment"], &values); err != nil {
			return content.Node{}, err
		}
		children := []templ.Component{}
		for _, value := range values {
			node, err := password72Node(value)
			if err != nil {
				return content.Node{}, err
			}
			children = append(children, contents.Render(node, nil))
		}
		return content.View(antgo.Group(children...)), nil
	}
	return search70Node(raw)
}
func password72IconName(raw json.RawMessage) string {
	sum := sha256.Sum256(raw)
	return fmt.Sprintf("go:password72-icon-%x@1", sum[:8])
}
func password72Canonical(raw json.RawMessage) ([]byte, error) {
	var value any
	if err := json.Unmarshal(raw, &value); err != nil {
		return nil, err
	}
	return json.Marshal(value)
}
func password72Icon(raw json.RawMessage, provider bool) (func(bool) content.Node, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(raw, &object); err != nil {
		return nil, err
	}
	if object["$undefined"] != nil {
		return nil, nil
	}
	var pair map[string]json.RawMessage
	if err := json.Unmarshal(object["$iconRender"], &pair); err != nil {
		return nil, err
	}
	values := map[bool]content.Node{}
	for _, entry := range []struct {
		show bool
		key  string
	}{{false, "hidden"}, {true, "visible"}} {
		node, err := password72Node(pair[entry.key])
		if err != nil {
			return nil, err
		}
		if provider && node.Kind() == "view" {
			canonical, err := password72Canonical(pair[entry.key])
			if err != nil {
				return nil, err
			}
			registry, err := DocContentRegistry()
			if err != nil {
				return nil, err
			}
			ref, err := registry.Ref(password72IconName(canonical))
			if err != nil {
				return nil, err
			}
			node = content.Use(ref)
		}
		values[entry.show] = node
	}
	return func(show bool) content.Node { return values[show] }, nil
}
func password72ContentDefinitions() ([]content.Definition, error) {
	var data any
	if err := json.Unmarshal(password72Inputs, &data); err != nil {
		return nil, err
	}
	definitions := map[string]content.Definition{}
	var visit func(any) error
	visit = func(value any) error {
		switch v := value.(type) {
		case []any:
			for _, item := range v {
				if err := visit(item); err != nil {
					return err
				}
			}
		case map[string]any:
			if pair, ok := v["$iconRender"].(map[string]any); ok {
				for _, item := range pair {
					raw, err := json.Marshal(item)
					if err != nil {
						return err
					}
					node, err := password72Node(raw)
					if err != nil {
						return err
					}
					if node.Kind() == "view" {
						name := password72IconName(raw)
						definitions[name] = content.Definition{Name: name, Content: node.Component()}
					}
				}
			}
			for _, item := range v {
				if err := visit(item); err != nil {
					return err
				}
			}
		}
		return nil
	}
	if err := visit(data); err != nil {
		return nil, err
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
func password72Resolver(kind string, classes, styles bool) semantic.Resolver {
	return func(info semantic.Info) semantic.Slots {
		var p input.Props
		if kind == "InputPassword" {
			p = info.Props.(input.PasswordProps).Props
		} else {
			p = info.Props.(input.Props)
		}
		disabled := "enabled"
		if p.Disabled.Or(false) {
			disabled = "disabled"
		}
		variant := string(p.Variant)
		if variant == "" {
			variant = "unset"
		}
		size := p.Size
		if size == "" {
			size = "unset"
		}
		slots := semantic.Slots{ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}
		if classes {
			if kind == "InputPassword" {
				slots.ClassNames = semantic.ClassNames{"root": "fn-password-root-" + disabled, "input": "fn-password-input-" + variant, "prefix": "fn-password-prefix", "suffix": "fn-password-suffix", "clear": "fn-password-clear", "count": "fn-password-count-" + size}
			} else {
				slots.ClassNames = semantic.ClassNames{"root": "fn-input-root-" + disabled, "input": "fn-input-field-" + size, "suffix": "fn-input-suffix"}
			}
		}
		if styles {
			if kind == "InputPassword" {
				border, color := "rgb(21, 122, 43)", "rgb(15, 25, 155)"
				if p.Disabled.Or(false) {
					border, color = "rgb(171, 22, 33)", "rgb(120, 70, 80)"
				}
				slots.Styles = semantic.Styles{"root": {"border-color": border}, "input": {"color": color}, "prefix": {"color": "rgb(20, 30, 40)"}, "suffix": {"color": "rgb(50, 60, 70)"}, "clear": {"color": "rgb(80, 90, 100)"}, "count": {"color": "rgb(110, 120, 130)"}}
			} else {
				slots.Styles = semantic.Styles{"root": {"color": "rgb(31, 41, 51)"}, "input": {"color": "rgb(61, 71, 81)"}, "suffix": {"color": "rgb(91, 101, 111)"}}
			}
		}
		return slots
	}
}
func password72Definitions() []semantic.Definition {
	result := []semantic.Definition{}
	for _, kind := range []string{"InputPassword", "Input"} {
		for _, which := range []string{"classes", "styles", "both"} {
			result = append(result, semantic.Definition{Name: "go:password72-" + strings.ToLower(kind) + "-" + which + "@1", Component: kind, Resolve: password72Resolver(kind, which != "styles", which != "classes")})
		}
	}
	return result
}
func password72Provider(raw map[string]json.RawMessage, id string) (config.Props, error) {
	p, err := search70Provider(raw, id)
	if err != nil {
		return p, err
	}
	p.IconPrefixCls = tooltipGet[string](raw, "iconPrefixCls")
	p.ComponentSize = config.Size(tooltipGet[string](raw, "componentSize"))
	if raw["locale"] != nil {
		var overrides map[string]any
		if err = json.Unmarshal(raw["locale"], &overrides); err != nil {
			return p, err
		}
		p.Locale, err = locale.EnUS().With(overrides)
		if err != nil {
			return p, err
		}
	}
	for _, kind := range []string{"input", "inputPassword"} {
		if len(raw[kind]) == 0 {
			continue
		}
		var value map[string]json.RawMessage
		if err = json.Unmarshal(raw[kind], &value); err != nil {
			return p, err
		}
		slots, classes, styles, err := search70Slots(value)
		if err != nil {
			return p, err
		}
		defaults := semantic.Config{Class: tooltipGet[string](value, "className"), Style: auditStyle(value["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles}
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
			defaults.Resolve, err = registry.Ref("go:password72-" + strings.ToLower(kind) + "-" + which + "@1")
			if err != nil {
				return p, err
			}
		}
		if kind == "input" {
			p.Input.Config = defaults
		} else {
			renderer, err := password72Icon(value["iconRender"], true)
			if err != nil {
				return p, err
			}
			p.InputPassword = &config.InputPasswordConfig{Config: defaults, Variant: search70Variant(value["variant"]), IconRender: renderer}
		}
	}
	return p, nil
}

type password72Bindings struct {
	dom        event.Binding[event.DOMEvent]
	changed    event.Binding[input.Change]
	cleared    event.Binding[input.Clear]
	pressed    event.Binding[input.PressEnter]
	visible    event.Binding[input.VisibilityChange]
	formValues event.Binding[form.ValuesChange]
	formRef    *form.Ref[search71Values]
}

func password72Body(profile password72Profile, b password72Bindings) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		raw := profile.Password
		slots, classes, styles, err := search70Slots(raw)
		if err != nil {
			return err
		}
		prefix, err := password72Node(raw["prefix"])
		if err != nil {
			return err
		}
		suffix, err := password72Node(raw["suffix"])
		if err != nil {
			return err
		}
		p := input.PasswordProps{Props: input.Props{ID: "native-input", Ref: input.NewRef("native-input"), DefaultValue: option.Some("Secret72"), Type: tooltipGet[string](raw, "type"), Size: tooltipGet[string](raw, "size"), Status: tooltipGet[string](raw, "status"), Variant: search70Variant(raw["variant"]), PrefixCls: tooltipGet[string](raw, "prefixCls"), Class: tooltipGet[string](raw, "className"), RootClass: tooltipGet[string](raw, "rootClassName"), Style: auditStyle(raw["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles, Prefix: prefix, Suffix: suffix, ReadOnly: tooltipGet[bool](raw, "readOnly"), ShowCount: tooltipGet[bool](raw, "showCount"), AutoComplete: password72Opt[string](raw, "autoComplete"), Disabled: password72Opt[bool](raw, "disabled"), Bordered: password72Opt[bool](raw, "bordered"), OnChange: b.changed, OnClear: b.cleared, OnPressEnter: b.pressed}, InputPrefixCls: tooltipGet[string](raw, "inputPrefixCls"), Action: tooltipGet[string](raw, "action")}
		if raw["allowClear"] != nil {
			p.AllowClear, err = inputAuditClear(raw["allowClear"], false)
			if err != nil {
				return err
			}
		}
		if raw["maxLength"] != nil {
			p.MaxLength = password72Opt[int](raw, "maxLength")
		}
		if raw["defaultValue"] != nil {
			p.DefaultValue = password72Opt[string](raw, "defaultValue")
		}
		if classes || styles {
			p.ResolveSemantic = password72Resolver("InputPassword", classes, styles)
		}
		p.IconRender, err = password72Icon(raw["iconRender"], false)
		if err != nil {
			return err
		}
		if data := raw["visibilityToggle"]; len(data) != 0 && string(data) != "{\"$undefined\":true}" {
			var flag bool
			if json.Unmarshal(data, &flag) == nil {
				p.VisibilityToggle = flag
			} else {
				var value map[string]json.RawMessage
				if err = json.Unmarshal(data, &value); err != nil {
					return err
				}
				toggle := input.VisibilityToggle{Visible: password72Opt[bool](value, "visible"), TabIndex: password72Opt[int](value, "tabIndex"), OnVisibleChange: b.visible}
				if profile.VisibleControl == "echo" {
					toggle.Visible = option.Value[bool]{}
					toggle.Bind = state.Bind(state.New("password72-audit-visible", tooltipGet[bool](value, "visible")))
				}
				p.VisibilityToggle = toggle
			}
		}
		if profile.Control != "" {
			initial := "Held72"
			if profile.InitialValue != nil {
				initial = *profile.InitialValue
			}
			p.DefaultValue = option.Value[string]{}
			if profile.Control == "echo" {
				p.Bind = state.Bind(state.New("password72-audit-value", initial))
			} else {
				p.Value = option.Some(initial)
			}
		}
		for _, typ := range []event.DOMType{event.Focus, event.Blur, event.KeyDown, event.KeyUp, event.MouseDown, event.DOMType("mouseup"), event.DOMType("click"), event.DOMType("input")} {
			p.Events = append(p.Events, event.DOMListener{Type: typ, Binding: b.dom})
		}
		if profile.FormField {
			p.DefaultValue = option.Value[string]{}
		}
		var node templ.Component = input.Password(p)
		if profile.Form != nil {
			initial := search71Values{}
			if data := profile.Form["initialValues"]; len(data) != 0 {
				if err = json.Unmarshal(data, &initial); err != nil {
					return err
				}
			}
			ref := form.NewRef[search71Values]("native-form", option.Some(initial))
			if b.formRef != nil {
				ref = *b.formRef
			}
			if profile.FormField {
				node = form.Item(form.ItemProps{Name: form.Path("query"), NoStyle: true}, node)
			}
			node = form.New(form.Props[search71Values]{Ref: ref, Variant: search70Variant(profile.Form["variant"]), OnValuesChange: b.formValues}, node)
		}
		for i := len(profile.Providers) - 1; i >= 0; i-- {
			provider, err := password72Provider(profile.Providers[i], fmt.Sprintf("password72-provider-%d", i))
			if err != nil {
				return err
			}
			node = config.Provider(provider, node)
		}
		settings := config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "native-password72"}}}
		if len(profile.Theme) > 0 {
			for _, algorithm := range profile.Theme {
				settings.Theme.Algorithm = append(settings.Theme.Algorithm, theme.Algorithm(algorithm))
			}
		}
		if profile.Locale != "" {
			settings.Locale, err = locale.Load(profile.Locale)
			if err != nil {
				return err
			}
		}
		return config.Provider(settings, node).Render(ctx, w)
	})
}
func password72Patch(p password72Profile, raw json.RawMessage) (password72Profile, error) {
	var patch map[string]json.RawMessage
	if err := json.Unmarshal(raw, &patch); err != nil {
		return p, err
	}
	if raw := patch["password"]; len(raw) != 0 {
		var value map[string]json.RawMessage
		if err := json.Unmarshal(raw, &value); err != nil {
			return p, err
		}
		p.Password = maps.Clone(p.Password)
		if p.Password == nil {
			p.Password = map[string]json.RawMessage{}
		}
		for k, v := range value {
			p.Password[k] = v
		}
		delete(patch, "password")
	}
	// Presence means replacement, including empty objects; never unmarshal
	// a later patch into containers captured by an earlier endpoint closure.
	if _, ok := patch["providers"]; ok {
		p.Providers = nil
	}
	if _, ok := patch["form"]; ok {
		p.Form = nil
	}
	if _, ok := patch["theme"]; ok {
		p.Theme = nil
	}
	if _, ok := patch["initialValue"]; ok {
		p.InitialValue = nil
	}
	rest, err := json.Marshal(patch)
	if err != nil {
		return p, err
	}
	if err = json.Unmarshal(rest, &p); err != nil {
		return p, err
	}
	return p, nil
}
func password72Path(id string, index int) string {
	return fmt.Sprintf("/actions/password72-%s-%d", id, index)
}
func InputPasswordAuditEndpoints(mux *http.ServeMux, app *antgo.App) (password72Bindings, error) {
	b := password72Bindings{}
	dom, err := event.NewEndpoint[event.DOMEvent]("/actions/password72-dom", func(context.Context, event.DOMEvent) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return b, err
	}
	mux.Handle(dom.Path(), app.EventHandler(dom))
	b.dom = dom.Binding()
	changed, err := event.NewEndpoint[input.Change]("/actions/password72-change", func(context.Context, input.Change) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return b, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	b.changed = changed.Binding()
	cleared, err := event.NewEndpoint[input.Clear]("/actions/password72-clear", func(context.Context, input.Clear) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return b, err
	}
	mux.Handle(cleared.Path(), app.EventHandler(cleared))
	b.cleared = cleared.Binding()
	pressed, err := event.NewEndpoint[input.PressEnter]("/actions/password72-enter", func(context.Context, input.PressEnter) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return b, err
	}
	mux.Handle(pressed.Path(), app.EventHandler(pressed))
	b.pressed = pressed.Binding()
	visible, err := event.NewEndpoint[input.VisibilityChange]("/actions/password72-visible-audit", func(context.Context, input.VisibilityChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return b, err
	}
	mux.Handle(visible.Path(), app.EventHandler(visible))
	b.visible = visible.Binding()
	values, err := event.NewEndpoint[form.ValuesChange]("/actions/password72-form-values", func(context.Context, form.ValuesChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return b, err
	}
	mux.Handle(values.Path(), app.EventHandler(values))
	b.formValues = values.Binding()
	_, dynamics, err := password72Data()
	if err != nil {
		return b, err
	}
	for _, dynamic := range dynamics {
		if dynamic.ReferenceOnly != "" {
			continue
		}
		current := dynamic.Initial
		for index, action := range dynamic.Actions {
			if action.Op == "patch" {
				current, err = password72Patch(current, action.Value)
				if err != nil {
					return b, err
				}
			}
			if action.Op == "set-controlled-value" {
				var value string
				if err = json.Unmarshal(action.Value, &value); err != nil {
					return b, err
				}
				current.InitialValue = &value
			}
			if action.Op != "patch" && action.Op != "set-controlled-value" {
				continue
			}
			profile := current
			endpoint, err := event.NewEndpoint[button.Click](password72Path(dynamic.ID, index), func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("password72-region", password72Body(profile, b))}}, nil
			}, event.WithRegions("password72-region"))
			if err != nil {
				return b, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		}
	}
	return b, nil
}
func password72Opt[T any](raw map[string]json.RawMessage, key string) option.Value[T] {
	if data := raw[key]; len(data) != 0 {
		var value map[string]json.RawMessage
		if json.Unmarshal(data, &value) == nil && value["$undefined"] != nil {
			return option.Value[T]{}
		}
	}
	return tooltipOpt[T](raw, key)
}
func password72Ref(profile password72Profile) (form.Ref[search71Values], error) {
	initial := search71Values{}
	if data := profile.Form["initialValues"]; len(data) != 0 {
		if err := json.Unmarshal(data, &initial); err != nil {
			return form.Ref[search71Values]{}, err
		}
	}
	return form.NewRef[search71Values]("native-form", option.Some(initial)), nil
}
func InputPasswordAudit(id string, b password72Bindings) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if id == "managed-icons" || id == "managed-icons-controlled" {
			return password72AuditTemplate(password72Managed(b, id == "managed-icons-controlled"), templ.NopComponent).Render(ctx, w)
		}
		if id == "count-rollback" {
			formatter := expr.If(expr.Call("includes", expr.Get(expr.Value(), expr.Literal("value")), expr.Literal("!")), expr.Literal(map[string]bool{"bad": true}), expr.Get(expr.Value(), expr.Literal("count")))
			node := input.Password(input.PasswordProps{Props: input.Props{ID: "native-input", DefaultValue: option.Some("Secret72"), ShowCount: input.CountText(formatter), OnChange: b.changed}})
			return password72AuditTemplate(node, templ.NopComponent).Render(ctx, w)
		}
		profiles, dynamics, err := password72Data()
		if err != nil {
			return err
		}
		var body templ.Component
		drivers := []templ.Component{}
		for _, profile := range profiles {
			if profile.ID == id && profile.ReferenceOnly == "" {
				body = password72Body(profile, b)
			}
		}
		for _, dynamic := range dynamics {
			if dynamic.ID != id || dynamic.ReferenceOnly != "" {
				continue
			}
			if dynamic.Initial.Form != nil {
				ref, err := password72Ref(dynamic.Initial)
				if err != nil {
					return err
				}
				b.formRef = &ref
			}
			body = password72Body(dynamic.Initial, b)
			for index, action := range dynamic.Actions {
				var binding event.Binding[button.Click]
				if action.Op == "patch" || action.Op == "set-controlled-value" {
					endpoint, err := event.NewEndpoint[button.Click](password72Path(dynamic.ID, index), func(context.Context, button.Click) (event.Result, error) { return event.Result{}, nil }, event.WithRegions("password72-region"))
					if err != nil {
						return err
					}
					binding = endpoint.Binding()
				} else if action.Op == "ref" {
					var args []event.Action
					ref := input.NewRef("native-input")
					switch action.Method {
					case "focus":
						var opts []input.FocusOptions
						raw := []byte("[]")
						if len(action.Args) > 0 {
							raw, _ = json.Marshal(action.Args)
						}
						if err = json.Unmarshal(raw, &opts); err != nil {
							return err
						}
						if len(opts) == 0 {
							args = []event.Action{ref.Focus(input.FocusOptions{})}
						} else {
							args = []event.Action{ref.Focus(opts[0])}
						}
					case "blur":
						args = []event.Action{ref.Blur()}
					case "select":
						args = []event.Action{ref.Select()}
					case "setSelectionRange":
						var start, end int
						var direction input.SelectionDirection
						if len(action.Args) < 2 {
							return fmt.Errorf("Password audit: selection args")
						}
						if err = json.Unmarshal(action.Args[0], &start); err != nil {
							return err
						}
						if err = json.Unmarshal(action.Args[1], &end); err != nil {
							return err
						}
						if len(action.Args) > 2 {
							if err = json.Unmarshal(action.Args[2], &direction); err != nil {
								return err
							}
						}
						args = []event.Action{ref.SetSelectionRange(start, end, direction)}
					default:
						return fmt.Errorf("Password audit: unknown Ref")
					}
					binding = event.Do[button.Click](args...)
				} else if action.Op == "form-set" || action.Op == "form-reset" {
					var values search71Values
					if action.Op != "form-reset" {
						if err = json.Unmarshal(action.Value, &values); err != nil {
							return err
						}
					}
					if b.formRef == nil {
						return fmt.Errorf("Password audit: missing Form ref")
					}
					if action.Op == "form-reset" {
						binding = event.Do[button.Click](b.formRef.Reset())
					} else {
						binding = event.Do[button.Click](b.formRef.SetFieldsValue(values))
					}
				} else {
					continue
				}
				drivers = append(drivers, button.New(button.Props{ID: fmt.Sprintf("password72-action-%d", index), OnClick: binding}, antgo.Text("apply")))
			}
		}
		if body == nil {
			return fmt.Errorf("Password audit: unknown profile %s", id)
		}
		return password72AuditTemplate(antgo.Region("password72-region", body), antgo.Group(drivers...)).Render(ctx, w)
	})
}

// A library-only lifecycle scene supplements the independent native matrix.
func password72Managed(b password72Bindings, controlled bool) templ.Component {
	toggle := input.VisibilityToggle{OnVisibleChange: b.visible}
	if controlled {
		toggle.Bind = state.Bind(state.New("password72-managed-visibility", false))
	}
	return input.Password(input.PasswordProps{Props: input.Props{ID: "native-input", DefaultValue: option.Some("Secret72")}, VisibilityToggle: toggle, IconRender: func(show bool) content.Node {
		id, value := "password72-child-hidden", "hidden draft"
		if show {
			id, value = "password72-child-visible", "visible draft"
		}
		child := input.New(input.Props{ID: id, DefaultValue: option.Some(value), Style: semantic.Style{"color": "purple"}, Events: event.DOMEvents{{Type: event.Focus, Binding: b.dom}}})
		if !show {
			return content.View(child)
		}
		return content.View(antgo.Group(child, element.New("span", element.Props{ID: "password72-extra", Style: semantic.Style{"color": "blue"}}, antgo.Text("extra"))))
	}})
}
