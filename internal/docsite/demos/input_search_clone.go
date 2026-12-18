package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

// This is the independently sealed input-only supplement. Expected output is
// kept in conformance fixtures and is never read by the documentation server.
//
//go:embed input-search-clone-additional-audit.json
var search71Inputs []byte

//go:embed input-search-clone-ancestor-audit.json
var search71AncestorInputs []byte

//go:embed input-search-clone-own-class-audit.json
var search71OwnClassInputs []byte

//go:embed input-search-clone-legacy-audit.json
var search71LegacyInputs []byte

type search71Values struct {
	Query string `json:"query"`
}
type InputSearchCloneBindings struct {
	searched  event.Binding[input.SearchEvent]
	changed   event.Binding[input.Change]
	cleared   event.Binding[input.Clear]
	entered   event.Binding[input.PressEnter]
	ownClick  event.Binding[event.DOMEvent]
	ownMouse  event.Binding[event.DOMEvent]
	finished  event.Binding[form.Submit[search71Values]]
	values    event.Binding[form.ValuesChange]
	result    state.Ref[string]
	liveValue state.Ref[string]
}
type search71Element struct {
	Kind     string
	Props    map[string]json.RawMessage
	Behavior map[string]json.RawMessage
	Children []string
	Text     string
}

func search71Data() ([]search70Profile, []search70Dynamic, error) {
	profiles, sequences, err := search70Data()
	if err != nil {
		return nil, nil, err
	}
	var extra struct {
		Profiles []search70Profile
		Dynamics []search70Dynamic
	}
	if err := json.Unmarshal(search71Inputs, &extra); err != nil {
		return nil, nil, err
	}
	var ancestor struct{ Dynamics []search70Dynamic }
	if err := json.Unmarshal(search71AncestorInputs, &ancestor); err != nil {
		return nil, nil, err
	}
	extra.Dynamics = append(extra.Dynamics, ancestor.Dynamics...)
	var ownClass struct{ Dynamics []search70Dynamic }
	if err := json.Unmarshal(search71OwnClassInputs, &ownClass); err != nil {
		return nil, nil, err
	}
	extra.Dynamics = append(extra.Dynamics, ownClass.Dynamics...)
	var oldDynamic struct{ Dynamics []search70Dynamic }
	if err := json.Unmarshal(search71LegacyInputs, &oldDynamic); err != nil {
		return nil, nil, err
	}
	for _, sequence := range oldDynamic.Dynamics {
		sequence.ID = "legacy-" + sequence.ID
		extra.Dynamics = append(extra.Dynamics, sequence)
	}
	mapped, dynamics := []search70Profile{}, []search70Dynamic{}
	for _, profile := range profiles {
		if len(profile.CustomButton) != 0 {
			mapped = append(mapped, profile)
		}
	}
	for _, sequence := range sequences {
		if len(sequence.Initial.CustomButton) != 0 {
			dynamics = append(dynamics, sequence)
		}
	}
	var legacy []struct {
		ID           string
		Search       map[string]json.RawMessage
		Provider     map[string]json.RawMessage
		CustomButton json.RawMessage
	}
	if err := json.Unmarshal(inputSearchAudit, &legacy); err != nil {
		return nil, nil, err
	}
	for _, profile := range legacy {
		if len(profile.CustomButton) == 0 && profile.ID != "provider-search" {
			continue
		}
		p := search70Profile{ID: "legacy-" + profile.ID, Search: profile.Search, CustomButton: profile.CustomButton}
		if profile.Provider != nil {
			p.Providers = []map[string]json.RawMessage{profile.Provider}
		}
		mapped = append(mapped, p)
	}
	return append(mapped, extra.Profiles...), append(dynamics, extra.Dynamics...), nil
}

func search71LiveValue(profile search70Profile) bool {
	var node search71Element
	if json.Unmarshal(profile.CustomButton, &node) != nil {
		return false
	}
	return tooltipGet[string](node.Behavior, "click") == "setInputValue"
}

func search71ButtonResolver(classes, styles bool) semantic.Resolver {
	return func(info semantic.Info) semantic.Slots {
		p := info.Props.(button.Props)
		result := semantic.Slots{}
		if classes {
			disabled := "enabled"
			if p.Disabled.Or(false) {
				disabled = "disabled"
			}
			result.ClassNames = semantic.ClassNames{"root": "fn-own-button-" + string(p.Variant), "icon": "fn-own-icon-" + disabled, "content": "fn-own-content-" + string(p.Size)}
		}
		if styles {
			border, icon, weight := "rgb(40, 150, 60)", "rgb(20, 10, 150)", "600"
			if p.Disabled.Or(false) {
				border = "rgb(140, 50, 60)"
			}
			if p.Loading.Active {
				icon = "rgb(150, 10, 20)"
			}
			if p.Size == button.Small {
				weight = "500"
			}
			result.Styles = semantic.Styles{"root": {"border-color": border}, "icon": {"color": icon}, "content": {"font-weight": weight}}
		}
		return result
	}
}

func search71Button(raw json.RawMessage, bindings InputSearchCloneBindings) (templ.Component, error) {
	var node search71Element
	if err := json.Unmarshal(raw, &node); err != nil {
		return nil, err
	}
	children := []templ.Component{}
	if node.Children != nil {
		for _, child := range node.Children {
			children = append(children, antgo.Text(child))
		}
	} else {
		children = append(children, antgo.Text(node.Text))
	}
	listeners := event.DOMEvents{}
	for _, entry := range []struct {
		typ      event.DOMType
		behavior string
		binding  event.Binding[event.DOMEvent]
	}{
		{event.MouseDown, tooltipGet[string](node.Behavior, "mouseDown"), bindings.ownMouse},
		{event.DOMType("click"), tooltipGet[string](node.Behavior, "click"), bindings.ownClick},
	} {
		listener := event.DOMListener{Type: entry.typ, Binding: entry.binding, PreventDefault: entry.behavior == "preventDefault" || entry.behavior == "both", StopPropagation: entry.behavior == "stopPropagation" || entry.behavior == "both"}
		if entry.behavior == "setInputValue" || entry.behavior == "blurInput" {
			// The explicit capture notification observes the original event before
			// a separate supported local action. No Go HTTP callback is presented
			// as a synchronous DOM function.
			if entry.binding.IsSet() {
				listeners = append(listeners, event.DOMListener{Type: entry.typ, Binding: entry.binding, Capture: true})
			}
			if entry.behavior == "setInputValue" {
				listener.Binding = event.Do[event.DOMEvent](state.Set(bindings.liveValue, tooltipGet[string](node.Behavior, "value")))
			} else {
				listener.Binding = event.Do[event.DOMEvent](input.NewRef("native-input").Blur())
			}
		}
		if listener.Binding.IsSet() {
			listeners = append(listeners, listener)
		}
	}
	id := tooltipGet[string](node.Props, "id")
	if id == "" {
		id = "native-button"
	}
	if node.Kind == "native" {
		attrs := templ.Attributes{}
		for _, name := range []string{"name", "value", "title", "aria-label", "data-probe", "form"} {
			if node.Props[name] != nil {
				attrs[name] = tooltipGet[string](node.Props, name)
			}
		}
		if node.Props["type"] == nil {
			attrs["type"] = "button"
		} else if string(node.Props["type"]) != `{"$undefined":true}` {
			var typ string
			if err := json.Unmarshal(node.Props["type"], &typ); err == nil {
				attrs["type"] = typ
			} else {
				var undefined map[string]json.RawMessage
				if json.Unmarshal(node.Props["type"], &undefined) != nil || undefined["$undefined"] == nil {
					return nil, err
				}
			}
		}
		return element.New("button", element.Props{ID: id, Class: tooltipGet[string](node.Props, "className"), Attrs: attrs, Style: auditStyle(node.Props["style"]), Disabled: tooltipOpt[bool](node.Props, "disabled"), Events: listeners}, children...), nil
	}
	if node.Kind != "antd" {
		return nil, fmt.Errorf("Search clone audit: unsupported element kind %q", node.Kind)
	}
	slots, classes, styles, err := search70Slots(node.Props)
	if err != nil {
		return nil, err
	}
	p := button.Props{ID: id, Class: tooltipGet[string](node.Props, "className"), PrefixCls: tooltipGet[string](node.Props, "prefixCls"), Type: button.Type(tooltipGet[string](node.Props, "type")), Size: button.Size(tooltipGet[string](node.Props, "size")), Color: tooltipGet[string](node.Props, "color"), Variant: button.Variant(tooltipGet[string](node.Props, "variant")), Shape: button.Shape(tooltipGet[string](node.Props, "shape")), Danger: tooltipGet[bool](node.Props, "danger"), Ghost: tooltipGet[bool](node.Props, "ghost"), Href: tooltipGet[string](node.Props, "href"), HTMLType: button.HTMLType(tooltipGet[string](node.Props, "htmlType")), IconPlacement: button.IconPlacement(tooltipGet[string](node.Props, "iconPlacement")), Disabled: tooltipOpt[bool](node.Props, "disabled"), ClassNames: button.Semantic{Root: slots.ClassNames["root"], Icon: slots.ClassNames["icon"], Content: slots.ClassNames["content"]}, Styles: slots.Styles, Style: auditStyle(node.Props["style"]), Events: listeners}
	if classes || styles {
		p.ResolveSemantic = search71ButtonResolver(classes, styles)
	}
	if raw := node.Props["icon"]; raw != nil {
		icon, err := search70Node(raw)
		if err != nil {
			return nil, err
		}
		p.Icon = icon.Component()
	}
	if raw := node.Props["loading"]; raw != nil {
		var active bool
		if json.Unmarshal(raw, &active) == nil {
			p.Loading.Active = active
		} else {
			var object struct {
				Delay int
				Icon  json.RawMessage
			}
			if err := json.Unmarshal(raw, &object); err != nil {
				return nil, err
			}
			p.Loading = button.LoadingConfig{Active: true, Delay: object.Delay}
			if len(object.Icon) != 0 {
				icon, err := search70Node(object.Icon)
				if err != nil {
					return nil, err
				}
				p.Loading.Icon = icon.Component()
			}
		}
	}
	return button.New(p, children...), nil
}

func search71Patch(profile search70Profile, raw json.RawMessage) (search70Profile, error) {
	result, err := search70Patch(profile, raw)
	if err != nil {
		return result, err
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return result, err
	}
	if fields["customButton"] != nil {
		result.CustomButton = fields["customButton"]
	}
	return result, nil
}

func search71Local(id string, action search70Action) ([]event.Action, error) {
	if action.Op == "ref" {
		ref := input.NewRef("native-input")
		switch action.Method {
		case "blur":
			return []event.Action{ref.Blur()}, nil
		case "select":
			return []event.Action{ref.Select()}, nil
		case "focus":
			if len(action.Args) == 0 {
				return []event.Action{ref.Focus()}, nil
			}
			var options input.FocusOptions
			if len(action.Args) != 1 {
				return nil, fmt.Errorf("Search clone audit: invalid Focus args")
			}
			if err := json.Unmarshal(action.Args[0], &options); err != nil {
				return nil, err
			}
			return []event.Action{ref.Focus(options)}, nil
		default:
			return nil, fmt.Errorf("Search clone audit: invalid Ref method")
		}
	}
	if id == "clone-antd-global-variant-stable-scope" && action.Op == "patch" {
		var patch struct{ Providers []map[string]json.RawMessage }
		if err := json.Unmarshal(action.Value, &patch); err != nil {
			return nil, err
		}
		if len(patch.Providers) != 1 {
			return nil, fmt.Errorf("Search clone audit: stable provider shape changed")
		}
		return []event.Action{config.SetVariant("search70-provider-0", search70Variant(patch.Providers[0]["variant"]))}, nil
	}
	return nil, nil
}

func search71Path(id string, index int) string {
	return fmt.Sprintf("/actions/search71-%s-%d", id, index)
}
func search71Observe[E any](mux *http.ServeMux, app *antgo.App, name string) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E]("/actions/search71-"+name, func(context.Context, E) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func InputSearchCloneEndpoints(mux *http.ServeMux, app *antgo.App) (InputSearchCloneBindings, error) {
	b := InputSearchCloneBindings{result: state.New("search71-result", "尚未搜索"), liveValue: state.New("search71-live-value", "Search me")}
	searched, err := event.NewEndpoint[input.SearchEvent]("/actions/search71-search", func(_ context.Context, e input.SearchEvent) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(b.result, e.Source+": "+e.Value))}}, nil
	})
	if err != nil {
		return b, err
	}
	b.searched = searched.Binding()
	mux.Handle(searched.Path(), app.EventHandler(searched))
	if b.changed, err = search71Observe[input.Change](mux, app, "change"); err != nil {
		return b, err
	}
	if b.cleared, err = search71Observe[input.Clear](mux, app, "clear"); err != nil {
		return b, err
	}
	if b.entered, err = search71Observe[input.PressEnter](mux, app, "press-enter"); err != nil {
		return b, err
	}
	if b.ownClick, err = search71Observe[event.DOMEvent](mux, app, "own-click"); err != nil {
		return b, err
	}
	if b.ownMouse, err = search71Observe[event.DOMEvent](mux, app, "own-mousedown"); err != nil {
		return b, err
	}
	if b.finished, err = search71Observe[form.Submit[search71Values]](mux, app, "finish"); err != nil {
		return b, err
	}
	if b.values, err = search71Observe[form.ValuesChange](mux, app, "values"); err != nil {
		return b, err
	}
	_, sequences, err := search71Data()
	if err != nil {
		return b, err
	}
	for _, sequence := range sequences {
		profile := sequence.Initial
		for index, action := range sequence.Actions {
			if action.Op != "patch" {
				continue
			}
			profile, err = search71Patch(profile, action.Value)
			if err != nil {
				return b, err
			}
			local, err := search71Local(sequence.ID, action)
			if err != nil {
				return b, err
			}
			if len(local) != 0 {
				continue
			}
			body := search70Body(profile, b.searched, "", state.Ref[bool]{}, b)
			endpoint, err := event.NewEndpoint[button.Click](search71Path(sequence.ID, index), func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("search71-region", body)}}, nil
			}, event.WithRegions("search71-region"))
			if err != nil {
				return b, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		}
	}
	return b, nil
}

func InputSearchCloneAudit(id string, b InputSearchCloneBindings) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		profiles, sequences, err := search71Data()
		if err != nil {
			return err
		}
		var body templ.Component
		drivers := []templ.Component{}
		if id == "local-disable-native" || id == "local-disable-antd" {
			disabled := state.New("search71-local-disabled", false)
			listeners := event.DOMEvents{{Type: event.DOMType("click"), Capture: true, Binding: b.ownClick}, {Type: event.DOMType("click"), Binding: event.Do[event.DOMEvent](state.Set(disabled, true))}}
			var original templ.Component
			if id == "local-disable-native" {
				original = element.New("button", element.Props{ID: "native-button", Attrs: templ.Attributes{"type": "button"}, Events: listeners}, antgo.Text("Own"))
			} else {
				original = button.New(button.Props{ID: "native-button", Events: listeners}, antgo.Text("Own"))
			}
			body = input.Search(input.SearchProps{Props: input.Props{ID: "native-input", DefaultValue: option.Some("accepted before disabled"), DisabledWhen: state.Truth(disabled)}, EnterButton: original, OnSearch: b.searched})
			drivers = append(drivers, button.New(button.Props{ID: "search71-enable", OnClick: event.Do[button.Click](state.Set(disabled, false))}, antgo.Text("enable")))
		}
		for _, profile := range profiles {
			if profile.ID == id {
				body = search70Body(profile, b.searched, "", state.Ref[bool]{}, b)
			}
		}
		for _, sequence := range sequences {
			if sequence.ID != id {
				continue
			}
			body = antgo.Region("search71-region", search70Body(sequence.Initial, b.searched, "", state.Ref[bool]{}, b))
			for index, action := range sequence.Actions {
				local, err := search71Local(id, action)
				if err != nil {
					return err
				}
				var binding event.Binding[button.Click]
				if len(local) != 0 {
					binding = event.Do[button.Click](local...)
				} else if action.Op == "patch" {
					endpoint, err := event.NewEndpoint[button.Click](search71Path(id, index), func(context.Context, button.Click) (event.Result, error) { return event.Result{}, nil }, event.WithRegions("search71-region"))
					if err != nil {
						return err
					}
					binding = endpoint.Binding()
				} else {
					continue
				}
				drivers = append(drivers, button.New(button.Props{ID: fmt.Sprintf("search71-action-%d", index), OnClick: binding}, antgo.Text("apply")))
			}
		}
		if body == nil {
			return fmt.Errorf("Search clone audit: unknown profile %q", id)
		}
		if strings.Contains(id, "ancestor") || id == "clone-antd-own-loading-class-is-not-state" {
			body = element.HTML("div")(templ.Attributes{"id": "native-ancestor", "data-antgo-reset": "false"}, body)
		}
		report := input.New(input.Props{ID: "search71-report", Bind: state.Bind(b.result), ReadOnly: true})
		return search71AuditTemplate(body, antgo.Group(drivers...), report).Render(ctx, w)
	})
}

func InputSearchClones(b InputSearchCloneBindings) Scenario {
	disabled := state.New("search71-demo-disabled", false)
	nativeValue := state.New("search71-demo-native-value", "native draft")
	buttons := []templ.Component{}
	for _, v := range []config.Variant{config.Filled, config.Underlined, config.Outlined} {
		buttons = append(buttons, button.New(button.Props{ID: "search71-" + string(v), OnClick: event.Do[button.Click](config.SetVariant("search71-demo-scope", v))}, antgo.Text(string(v))))
	}
	native := element.New("button", element.Props{Class: "search71-native-button", Attrs: templ.Attributes{"type": "button"}, Style: semantic.Style{"padding": "4px 12px", "white-space": "nowrap", "flex-shrink": "0", "color": "inherit", "border": "1px solid #8c8c8c", "border-radius": "0 6px 6px 0", "background": "transparent"}, Events: event.DOMEvents{{Type: event.DOMType("click"), Binding: event.Do[event.DOMEvent](state.Set(nativeValue, "原按钮先改值"))}}}, antgo.Text("原生按钮"))
	antd := button.New(button.Props{Color: "danger", Variant: button.Outlined, Size: button.Large, Icon: icons.ArrowRightOutlined(), IconPlacement: button.End, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(button.Props)
		opacity := "1"
		if p.Disabled.Or(false) {
			opacity = "0.65"
		}
		return semantic.Slots{Styles: semantic.Styles{"content": {"font-weight": "600"}, "root": {"opacity": opacity}}}
	}}, antgo.Text("自定义 Button"))
	body := config.Provider(config.Props{ID: "search71-demo-scope"}, flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12, Style: semantic.Style{"width": "100%"}},
		checkbox.New(checkbox.Props{ID: "search71-disabled", Bind: state.Bind(disabled)}, antgo.Text("禁用输入及克隆按钮")),
		input.Search(input.SearchProps{Props: input.Props{ID: "search71-native", Bind: state.Bind(nativeValue), DisabledWhen: state.Truth(disabled), AllowClear: true, Attrs: templ.Attributes{"aria-label": "原生按钮克隆"}}, EnterButton: native, OnSearch: b.searched}),
		input.Search(input.SearchProps{Props: input.Props{ID: "search71-antd", Size: "small", DisabledWhen: state.Truth(disabled), AllowClear: true, Placeholder: "保留自己的颜色、图标和语义", Attrs: templ.Attributes{"aria-label": "Antd按钮克隆"}}, EnterButton: antd, OnSearch: b.searched}),
		input.Search(input.SearchProps{Props: input.Props{ID: "search71-delay", DisabledWhen: state.Truth(disabled), Placeholder: "按钮加载后仍可按 Enter 搜索", Attrs: templ.Attributes{"aria-label": "按钮自身延迟加载"}}, EnterButton: button.New(button.Props{Loading: button.LoadingConfig{Active: true, Delay: 1000}}, antgo.Text("自身 loading")), OnSearch: b.searched}),
		flex.New(flex.Props{Wrap: true, Gap: 8}, buttons...), input.New(input.Props{ID: "search71-result", Bind: state.Bind(b.result), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "克隆按钮搜索结果"}}),
	))
	return Scenario{ID: "input-search-clone-demo", Title: "Search 克隆已有按钮", Description: "原生按钮保留自身外观；自定义 Button 保留颜色、图标、语义与 loading，尺寸由 Search 决定。原按钮事件先执行，再读取当前输入搜索；按钮自身 loading 不禁止输入 Enter。", Wide: true, Content: body}
}
