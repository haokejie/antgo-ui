package demos

import (
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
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

// Only sealed input descriptions, including future clone references, are read.
//
//go:embed input-search-config-audit.json
var search70Inputs []byte

type search70Profile struct {
	ID            string
	Search        map[string]json.RawMessage
	Providers     []map[string]json.RawMessage
	Form          map[string]json.RawMessage
	FormField     bool
	Theme         []string
	CustomButton  json.RawMessage
	ReferenceOnly string
}
type search70Action struct {
	Op     string
	Value  json.RawMessage
	Method string
	Args   []json.RawMessage
}
type search70Dynamic struct {
	ID      string
	Initial search70Profile
	Actions []search70Action
}

func search70Data() (profiles []search70Profile, dynamics []search70Dynamic, err error) {
	var data struct {
		Profiles []search70Profile
		Dynamics []search70Dynamic
	}
	err = json.Unmarshal(search70Inputs, &data)
	return data.Profiles, data.Dynamics, err
}
func search70IconName(raw json.RawMessage) string {
	sum := sha256.Sum256(raw)
	return fmt.Sprintf("go:search70-icon-%x@1", sum[:8])
}
func search70Node(raw json.RawMessage) (content.Node, error) {
	if len(raw) == 0 {
		return content.Node{}, nil
	}
	var value any
	if err := json.Unmarshal(raw, &value); err != nil {
		return content.Node{}, err
	}
	switch value := value.(type) {
	case nil:
		return content.Null(), nil
	case string:
		return content.Text(value), nil
	case bool:
		return content.Bool(value), nil
	case float64:
		return content.Number(value), nil
	case map[string]any:
		if _, ok := value["$undefined"]; ok {
			return content.Node{}, nil
		}
		var node struct {
			Element  string
			Props    map[string]any
			Children []string
		}
		if err := json.Unmarshal(raw, &node); err != nil {
			return content.Node{}, err
		}
		if node.Element == "" {
			return content.Node{}, fmt.Errorf("Search audit: unknown content")
		}
		attrs := templ.Attributes{}
		for key, value := range node.Props {
			attrs[key] = value
		}
		return content.View(element.HTML(node.Element)(attrs, antgo.Text(strings.Join(node.Children, "")))), nil
	default:
		return content.Node{}, fmt.Errorf("Search audit: unsupported content")
	}
}
func search70ContentDefinitions() ([]content.Definition, error) {
	inputs := []any{}
	for _, data := range [][]byte{search70Inputs, search71Inputs, inputSearchAudit} {
		var raw any
		if err := json.Unmarshal(data, &raw); err != nil {
			return nil, err
		}
		inputs = append(inputs, raw)
	}
	nodes := map[string]content.Definition{}
	var visit func(any) error
	visit = func(value any) error {
		switch value := value.(type) {
		case []any:
			for _, item := range value {
				if err := visit(item); err != nil {
					return err
				}
			}
		case map[string]any:
			for key, item := range value {
				if key == "searchIcon" {
					if object, ok := item.(map[string]any); ok && object["element"] != nil {
						data, err := json.Marshal(item)
						if err != nil {
							return err
						}
						node, err := search70Node(data)
						if err != nil {
							return err
						}
						name := search70IconName(data)
						nodes[name] = content.Definition{Name: name, Content: node.Component()}
					}
				}
				if err := visit(item); err != nil {
					return err
				}
			}
		}
		return nil
	}
	if err := visit(inputs); err != nil {
		return nil, err
	}
	names := []string{}
	for name := range nodes {
		names = append(names, name)
	}
	sort.Strings(names)
	result := []content.Definition{}
	for _, name := range names {
		result = append(result, nodes[name])
	}
	return result, nil
}
func search70Truthy(value any) bool {
	switch value := value.(type) {
	case nil:
		return false
	case bool:
		return value
	case content.Node:
		switch value.Kind() {
		case "", "null":
			return false
		case "bool":
			return value.BoolValue()
		case "number":
			return value.NumberValue() != 0
		case "text":
			return value.TextValue() != ""
		}
		return true
	}
	return true
}
func search70Resolver(classes, styles bool) semantic.Resolver {
	return func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.SearchProps)
		enabled := "enabled"
		if p.Disabled.Or(false) {
			enabled = "disabled"
		}
		variant := string(p.Variant)
		if variant == "" {
			variant = "unset"
		}
		kind := "icon"
		if search70Truthy(p.EnterButton) {
			kind = "button"
		}
		slots := semantic.Slots{ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}
		if classes {
			slots.ClassNames = semantic.ClassNames{"root": "fn-search-root-" + enabled, "input": "fn-search-input-" + kind, "button.root": "fn-search-button-" + variant, "button.icon": "fn-search-icon-" + enabled, "button.content": "fn-search-content-" + p.Size}
		}
		if styles {
			color, iconColor := "rgb(21, 122, 43)", "rgb(90, 80, 70)"
			if p.Disabled.Or(false) {
				color, iconColor = "rgb(171, 22, 33)", "rgb(70, 80, 90)"
			}
			inputColor, weight := "rgb(155, 25, 15)", "400"
			if search70Truthy(p.EnterButton) {
				inputColor, weight = "rgb(15, 25, 155)", "600"
			}
			border := "rgb(65, 43, 21)"
			if p.Variant == config.Filled {
				border = "rgb(12, 34, 56)"
			}
			slots.Styles = semantic.Styles{"root": {"color": color}, "input": {"color": inputColor}, "button.root": {"border-color": border}, "button.icon": {"color": iconColor}, "button.content": {"font-weight": weight}}
		}
		return slots
	}
}
func search70Definitions() []semantic.Definition {
	return []semantic.Definition{{Name: "go:search70-classes@1", Component: "InputSearch", Resolve: search70Resolver(true, false)}, {Name: "go:search70-styles@1", Component: "InputSearch", Resolve: search70Resolver(false, true)}, {Name: "go:search70-both@1", Component: "InputSearch", Resolve: search70Resolver(true, true)}}
}
func search70Slots(raw map[string]json.RawMessage) (semantic.Slots, bool, bool, error) {
	result := semantic.Slots{ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}
	flags := [2]bool{}
	for index, field := range []string{"classNames", "styles"} {
		if len(raw[field]) == 0 {
			continue
		}
		var values map[string]json.RawMessage
		if err := json.Unmarshal(raw[field], &values); err != nil {
			return result, false, false, err
		}
		if values["$semantic"] != nil {
			flags[index] = true
			continue
		}
		for part, value := range values {
			if part == "button" {
				var scalar string
				if field == "classNames" && json.Unmarshal(value, &scalar) == nil {
					result.ClassNames["button"] = scalar
					continue
				}
				var nested map[string]json.RawMessage
				if err := json.Unmarshal(value, &nested); err != nil {
					return result, false, false, err
				}
				for sub, data := range nested {
					if field == "classNames" {
						if err := json.Unmarshal(data, &scalar); err != nil {
							return result, false, false, err
						}
						result.ClassNames["button."+sub] = scalar
					} else {
						result.Styles["button."+sub] = auditStyle(data)
					}
				}
			} else if field == "classNames" {
				var valueString string
				if err := json.Unmarshal(value, &valueString); err != nil {
					return result, false, false, err
				}
				result.ClassNames[part] = valueString
			} else {
				result.Styles[part] = auditStyle(value)
			}
		}
	}
	return result, flags[0], flags[1], nil
}
func search70Variant(raw json.RawMessage) config.Variant {
	var value string
	if json.Unmarshal(raw, &value) == nil {
		return config.Variant(value)
	}
	return ""
}
func search70Provider(raw map[string]json.RawMessage, id string) (config.Props, error) {
	p := config.Props{ID: id, Variant: search70Variant(raw["variant"])}
	if raw["componentDisabled"] != nil {
		p.ComponentDisabled = option.Some(tooltipGet[bool](raw, "componentDisabled"))
	}
	p.Direction = config.Direction(tooltipGet[string](raw, "direction"))
	p.PrefixCls = tooltipGet[string](raw, "prefixCls")
	if raw["button"] != nil {
		var value map[string]json.RawMessage
		if err := json.Unmarshal(raw["button"], &value); err != nil {
			return p, err
		}
		slots, classes, styles, err := search70Slots(value)
		if err != nil {
			return p, err
		}
		if classes || styles {
			return p, fmt.Errorf("Search audit: Button callback is a future clone reference")
		}
		p.Button = &config.ButtonConfig{Class: tooltipGet[string](value, "className"), Style: auditStyle(value["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles}
	}
	if raw["input"] != nil {
		var value map[string]json.RawMessage
		if err := json.Unmarshal(raw["input"], &value); err != nil {
			return p, err
		}
		slots, _, _, err := search70Slots(value)
		if err != nil {
			return p, err
		}
		p.Input = &config.InputConfig{Config: semantic.Config{Class: tooltipGet[string](value, "className"), Style: auditStyle(value["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles}, Variant: search70Variant(value["variant"])}
		if data := value["allowClear"]; len(data) != 0 {
			var enabled bool
			if err := json.Unmarshal(data, &enabled); err != nil {
				return p, err
			}
			p.Input.AllowClear = enabled
		}
		if data := value["autoComplete"]; len(data) != 0 {
			var autoComplete string
			if err := json.Unmarshal(data, &autoComplete); err != nil {
				return p, err
			}
			p.Input.AutoComplete = option.Some(autoComplete)
		}
	}
	if raw["inputSearch"] != nil {
		var value map[string]json.RawMessage
		if err := json.Unmarshal(raw["inputSearch"], &value); err != nil {
			return p, err
		}
		slots, classes, styles, err := search70Slots(value)
		if err != nil {
			return p, err
		}
		defaults := &config.InputSearchConfig{Config: semantic.Config{Class: tooltipGet[string](value, "className"), Style: auditStyle(value["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles}, Variant: search70Variant(value["variant"])}
		if classes || styles {
			name := "go:search70-both@1"
			if !styles {
				name = "go:search70-classes@1"
			}
			if !classes {
				name = "go:search70-styles@1"
			}
			registry, err := SwitchSemanticRegistry()
			if err != nil {
				return p, err
			}
			defaults.Resolve, err = registry.Ref(name)
			if err != nil {
				return p, err
			}
		}
		if data := value["searchIcon"]; len(data) != 0 {
			node, err := search70Node(data)
			if err != nil {
				return p, err
			}
			if node.Kind() == "view" {
				// Canonical JSON matches the registry's source-only traversal.
				var decoded any
				if err = json.Unmarshal(data, &decoded); err != nil {
					return p, err
				}
				canonical, err := json.Marshal(decoded)
				if err != nil {
					return p, err
				}
				registry, err := DocContentRegistry()
				if err != nil {
					return p, err
				}
				ref, err := registry.Ref(search70IconName(canonical))
				if err != nil {
					return p, err
				}
				node = content.Use(ref)
			}
			defaults.SearchIcon = node
		}
		p.InputSearch = defaults
	}
	return p, nil
}
func search70Body(profile search70Profile, searched event.Binding[input.SearchEvent], dynamic string, disabled state.Ref[bool], cloneBindings ...InputSearchCloneBindings) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if len(profile.CustomButton) != 0 && len(cloneBindings) != 1 {
			return fmt.Errorf("Search audit: clone reference is not mapped in this stage")
		}
		raw := profile.Search
		slots, classes, styles, err := search70Slots(raw)
		if err != nil {
			return err
		}
		p := input.SearchProps{Props: input.Props{ID: "native-input", DefaultValue: option.Some("Search me"), Size: tooltipGet[string](raw, "size"), Variant: search70Variant(raw["variant"]), PrefixCls: tooltipGet[string](raw, "prefixCls"), Class: tooltipGet[string](raw, "className"), Style: auditStyle(raw["style"]), ClassNames: slots.ClassNames, Styles: slots.Styles, ShowCount: tooltipGet[bool](raw, "showCount")}, InputPrefixCls: tooltipGet[string](raw, "inputPrefixCls"), Loading: tooltipGet[bool](raw, "loading"), OnSearch: searched}
		if raw["allowClear"] != nil {
			p.AllowClear = tooltipGet[bool](raw, "allowClear")
		}
		if raw["disabled"] != nil {
			p.Disabled = option.Some(tooltipGet[bool](raw, "disabled"))
		}
		if raw["bordered"] != nil {
			p.Bordered = option.Some(tooltipGet[bool](raw, "bordered"))
		}
		if dynamic == "semantic-disabled-switch" {
			p.Disabled = option.Some(false)
			p.DisabledWhen = state.Truth(disabled)
		}
		if classes || styles {
			p.ResolveSemantic = search70Resolver(classes, styles)
		}
		if raw["enterButton"] != nil {
			p.EnterButton, err = search70Node(raw["enterButton"])
			if err != nil {
				return err
			}
		}
		if raw["searchIcon"] != nil {
			p.SearchIcon, err = search70Node(raw["searchIcon"])
			if err != nil {
				return err
			}
		}
		if raw["prefix"] != nil {
			p.Prefix, err = search70Node(raw["prefix"])
			if err != nil {
				return err
			}
		}
		if raw["suffix"] != nil {
			p.Suffix, err = search70Node(raw["suffix"])
			if err != nil {
				return err
			}
		}
		if len(cloneBindings) == 1 {
			bindings := cloneBindings[0]
			p.Ref = input.NewRef("native-input")
			p.OnChange, p.OnClear, p.OnPressEnter = bindings.changed, bindings.cleared, bindings.entered
			if len(profile.CustomButton) != 0 {
				p.EnterButton, err = search71Button(profile.CustomButton, bindings)
				if err != nil {
					return err
				}
			}
			if search71LiveValue(profile) {
				p.DefaultValue = option.Value[string]{}
				p.Bind = state.Bind(bindings.liveValue)
			}
			if profile.FormField {
				p.DefaultValue = option.Value[string]{}
			}
		}
		var body templ.Component = input.Search(p)
		if profile.Form != nil {
			if profile.FormField && len(cloneBindings) == 1 {
				var initial search71Values
				if err := json.Unmarshal(profile.Form["initialValues"], &initial); err != nil {
					return err
				}
				bindings := cloneBindings[0]
				body = form.New(form.Props[search71Values]{Ref: form.NewRef("native-form", option.Some(initial)), Variant: search70Variant(profile.Form["variant"]), OnValuesChange: bindings.values, OnFinish: bindings.finished}, form.Item(form.ItemProps{Name: form.Path("query"), NoStyle: true}, body))
			} else {
				body = form.New(form.Props[struct{}]{Ref: form.NewRef("search70-form", option.Some(struct{}{})), Variant: search70Variant(profile.Form["variant"])}, body)
			}
		}
		for i := len(profile.Providers) - 1; i >= 0; i-- {
			provider, err := search70Provider(profile.Providers[i], fmt.Sprintf("search70-provider-%d", i))
			if err != nil {
				return err
			}
			body = config.Provider(provider, body)
		}
		if len(profile.Theme) > 0 {
			value := theme.Config{}
			for _, name := range profile.Theme {
				switch name {
				case "dark":
					value.Algorithm = append(value.Algorithm, theme.DarkAlgorithm)
				case "compact":
					value.Algorithm = append(value.Algorithm, theme.CompactAlgorithm)
				default:
					return fmt.Errorf("unknown Search audit theme")
				}
			}
			body = config.Provider(config.Props{Theme: &value}, body)
		}
		return body.Render(ctx, w)
	})
}
func search70Patch(profile search70Profile, raw json.RawMessage) (search70Profile, error) {
	var patch map[string]json.RawMessage
	if err := json.Unmarshal(raw, &patch); err != nil {
		return profile, err
	}
	if value := patch["search"]; value != nil {
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(value, &fields); err != nil {
			return profile, err
		}
		profile.Search = maps.Clone(profile.Search)
		if profile.Search == nil {
			profile.Search = map[string]json.RawMessage{}
		}
		for key, value := range fields {
			profile.Search[key] = value
		}
	}
	if value := patch["providers"]; value != nil {
		var providers []map[string]json.RawMessage
		if err := json.Unmarshal(value, &providers); err != nil {
			return profile, err
		}
		profile.Providers = providers
	}
	if value := patch["form"]; value != nil {
		var formProps map[string]json.RawMessage
		if err := json.Unmarshal(value, &formProps); err != nil {
			return profile, err
		}
		profile.Form = formProps
	}
	return profile, nil
}
func search70DynamicMapped(id string) bool {
	return id == "provider-replacement" || id == "semantic-disabled-switch" || id == "semantic-enter-button-switch" || id == "form-variant-switch"
}
func search70ActionPath(id string, index int) string {
	return fmt.Sprintf("/actions/search70-%s-%d", id, index)
}
func search70PatchEndpoint(id string, index int, handler func(context.Context, button.Click) (event.Result, error)) (*event.Endpoint[button.Click], error) {
	return event.NewEndpoint[button.Click](search70ActionPath(id, index), handler, event.WithRegions("search70-region"))
}

func search70LocalAction(id string, action search70Action, disabled state.Ref[bool]) ([]event.Action, error) {
	var patch struct {
		Search map[string]json.RawMessage
		Form   map[string]json.RawMessage
	}
	if err := json.Unmarshal(action.Value, &patch); err != nil {
		return nil, err
	}
	actions := []event.Action{}
	if id == "semantic-disabled-switch" {
		if patch.Search["disabled"] != nil {
			actions = append(actions, state.Set(disabled, tooltipGet[bool](patch.Search, "disabled")))
		}
		if patch.Search["variant"] != nil {
			actions = append(actions, config.SetVariant(config.RootScope, search70Variant(patch.Search["variant"])))
		}
	}
	if id == "form-variant-switch" {
		actions = append(actions, form.NewRef("search70-form", option.Some(struct{}{})).SetVariant(search70Variant(patch.Form["variant"])))
	}
	return actions, nil
}
func InputSearchConfigEndpoints(mux *http.ServeMux, app *antgo.App, searched event.Binding[input.SearchEvent]) error {
	_, dynamics, err := search70Data()
	if err != nil {
		return err
	}
	for _, sequence := range dynamics {
		if !search70DynamicMapped(sequence.ID) {
			continue
		}
		profile := sequence.Initial
		for index, action := range sequence.Actions {
			if action.Op != "patch" {
				continue
			}
			next, err := search70Patch(profile, action.Value)
			if err != nil {
				return err
			}
			profile = next
			if sequence.ID == "semantic-disabled-switch" || sequence.ID == "form-variant-switch" {
				continue
			}
			body := search70Body(profile, searched, sequence.ID, state.Ref[bool]{})
			endpoint, err := search70PatchEndpoint(sequence.ID, index, func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("search70-region", body)}}, nil
			})
			if err != nil {
				return err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		}
	}
	return nil
}
func InputSearchConfigAudit(id string, searched event.Binding[input.SearchEvent]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if id == "button-nested-divider" {
			return inputSearchAuditTemplate(divider.New(divider.Props{ID: "search70-divider", Styles: semantic.Styles{"content": {"padding": "8px", "background-color": "rgb(240, 240, 240)"}}}, button.New(button.Props{ID: "search70-nested-button"}, antgo.Text("Nested")))).Render(ctx, w)
		}
		if id == "button-provider-clear" {
			var profile search70Profile
			if err := json.Unmarshal([]byte(`{"providers":[{"button":{"styles":{"root":{"color":"rgb(11, 22, 33)","backgroundColor":"red"}}},"inputSearch":{"styles":{"button":{"root":{"color":"purple","borderColor":"blue"}}}}}],"search":{"styles":{"button":{"root":{"backgroundColor":""}}}}}`), &profile); err != nil {
				return err
			}
			return inputSearchAuditTemplate(search70Body(profile, searched, "", state.Ref[bool]{})).Render(ctx, w)
		}
		profiles, dynamics, err := search70Data()
		if err != nil {
			return err
		}
		for _, profile := range profiles {
			if profile.ID == id {
				return inputSearchAuditTemplate(search70Body(profile, searched, "", state.Ref[bool]{})).Render(ctx, w)
			}
		}
		for _, sequence := range dynamics {
			if sequence.ID != id || !search70DynamicMapped(id) {
				continue
			}
			disabled := state.New("search70-disabled", false)
			drivers := []templ.Component{}
			for index, action := range sequence.Actions {
				if action.Op != "patch" {
					continue
				}
				var binding event.Binding[button.Click]
				if id == "semantic-disabled-switch" || id == "form-variant-switch" {
					actions, err := search70LocalAction(id, action, disabled)
					if err != nil {
						return err
					}
					binding = event.Do[button.Click](actions...)
				} else {
					endpoint, err := search70PatchEndpoint(id, index, func(context.Context, button.Click) (event.Result, error) { return event.Result{}, nil })
					if err != nil {
						return err
					}
					binding = endpoint.Binding()
				}
				drivers = append(drivers, button.New(button.Props{ID: fmt.Sprintf("search70-action-%d", index), OnClick: binding}, antgo.Text("patch")))
			}
			return search70AuditTemplate(antgo.Region("search70-region", search70Body(sequence.Initial, searched, id, disabled)), antgo.Group(drivers...)).Render(ctx, w)
		}
		return fmt.Errorf("unknown Search config audit")
	})
}

func InputSearchConfiguration(searched event.Binding[input.SearchEvent]) Scenario {
	disabled := state.New("search70-demo-disabled", false)
	row := func(nodes ...templ.Component) templ.Component {
		return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12, Style: semantic.Style{"width": "100%"}}, nodes...)
	}
	provider := config.Provider(config.Props{ID: "search70-demo-scope", Input: &config.InputConfig{Variant: config.Filled}, InputSearch: &config.InputSearchConfig{Config: semantic.Config{Class: "search70-provider", Styles: semantic.Styles{"button.icon": {"color": "inherit"}}}, SearchIcon: providerIcon("search")}}, row(
		checkbox.New(checkbox.Props{ID: "search70-toggle-disabled", Bind: state.Bind(disabled)}, antgo.Text("禁用语义状态")),
		input.Search(input.SearchProps{Props: input.Props{ID: "search70-demo", Placeholder: "Provider 图标与有限语义", AllowClear: true, DisabledWhen: state.Truth(disabled), ResolveSemantic: search70Resolver(true, false), Styles: semantic.Styles{"root": {"--marker-literal": `"data-antgo-semantic-owner"`}, "button.root": {"border-radius": "0 10px 10px 0"}}}, EnterButton: true, OnSearch: searched}),
		input.Search(input.SearchProps{Props: input.Props{ID: "search70-loading-owner", Placeholder: "原生 loading 类不被语义切换移除", ResolveSemantic: func(info semantic.Info) semantic.Slots {
			p := info.Props.(input.SearchProps)
			classes := semantic.ClassNames{}
			if p.Variant == "" {
				classes["button.root"] = "ant-btn-loading"
				classes["button.icon"] = "ant-btn-loading-icon"
			}
			return semantic.Slots{ClassNames: classes}
		}}, Loading: true, OnSearch: searched}),
		input.Search(input.SearchProps{Props: input.Props{ID: "search70-icon", Placeholder: "继承 SearchIcon"}, OnSearch: searched}),
		config.Provider(config.Props{InputSearch: &config.InputSearchConfig{}}, input.Search(input.SearchProps{Props: input.Props{ID: "search70-reset", Placeholder: "空对象清除 Search 默认，Input variant 独立保留"}, OnSearch: searched})),
		flex.New(flex.Props{Wrap: true, Gap: 8}, button.New(button.Props{ID: "search70-filled", OnClick: event.Do[button.Click](config.SetVariant("search70-demo-scope", config.Filled))}, antgo.Text("filled")), button.New(button.Props{ID: "search70-outlined", OnClick: event.Do[button.Click](config.SetVariant("search70-demo-scope", config.Outlined))}, antgo.Text("outlined"))),
	))
	return Scenario{ID: "input-search-config-demo", Title: "Search 独立默认值与嵌套语义", Description: "InputSearch 对象整体替换；Input 默认外观只作为内层输入回退。root、输入部位与 button.root/icon/content 使用同一份纯 Go 有限语义，动态禁用和外观切换保留实际输入；嵌套按钮样式按子部位整体替换。", Wide: true, Content: provider}
}
