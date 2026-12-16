package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"

	"github.com/a-h/templ"
)

// These files contain only independently captured inputs, never expected output.
//
//go:embed input-audit.json
var inputAuditJSON []byte

//go:embed input-supplement-audit.json
var inputSupplementAuditJSON []byte

type inputAuditProfile struct {
	ID                                                      string
	Input, Provider, OuterProvider, Form, Feedback, Compact map[string]json.RawMessage
	Theme                                                   []string
	HostStyle                                               map[string]any
	ReferenceOnly                                           string
}

func inputAuditProfiles() ([]inputAuditProfile, error) {
	var result []inputAuditProfile
	for _, raw := range [][]byte{inputAuditJSON, inputSupplementAuditJSON} {
		var data struct{ Profiles []inputAuditProfile }
		if err := json.Unmarshal(raw, &data); err != nil {
			return nil, err
		}
		result = append(result, data.Profiles...)
	}
	return result, nil
}

func inputAuditDynamic(raw json.RawMessage, disabled bool) json.RawMessage {
	var object map[string]json.RawMessage
	if json.Unmarshal(raw, &object) != nil || object["$callback"] == nil {
		return raw
	}
	if tooltipString(object["$callback"]) == "effective-disabled" {
		if disabled {
			return object["whenTrue"]
		}
		return object["whenFalse"]
	}
	return object["value"]
}

func inputAuditSlots(raw map[string]json.RawMessage, dynamic bool, disabled bool) semantic.Slots {
	result := semantic.Slots{ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}
	for _, field := range []string{"classNames", "styles"} {
		var object map[string]json.RawMessage
		if len(raw[field]) == 0 {
			continue
		}
		if err := json.Unmarshal(raw[field], &object); err != nil {
			panic(err)
		}
		callback := object["$callback"] != nil
		if callback != dynamic {
			continue
		}
		value := inputAuditDynamic(raw[field], disabled)
		if field == "classNames" {
			if err := json.Unmarshal(value, &result.ClassNames); err != nil {
				panic(err)
			}
		} else {
			var styles map[string]map[string]any
			if err := json.Unmarshal(value, &styles); err != nil {
				panic(err)
			}
			result.Styles = spinStyles(styles)
		}
	}
	return result
}

func inputAuditHasCallback(raw map[string]json.RawMessage) bool {
	for _, field := range []string{"classNames", "styles"} {
		var object map[string]json.RawMessage
		if json.Unmarshal(raw[field], &object) == nil && object["$callback"] != nil {
			return true
		}
	}
	return false
}

func inputAuditDefinitions() ([]semantic.Definition, error) {
	profiles, err := inputAuditProfiles()
	if err != nil {
		return nil, err
	}
	definitions := []semantic.Definition{{Name: "go:input-demo@1", Component: "Input", Resolve: inputDemoSemantic}}
	for _, profile := range profiles {
		for _, layer := range []struct {
			name   string
			config map[string]json.RawMessage
		}{{"provider", profile.Provider}, {"outer", profile.OuterProvider}} {
			var raw map[string]json.RawMessage
			if json.Unmarshal(layer.config["input"], &raw) != nil || !inputAuditHasCallback(raw) {
				continue
			}
			definitions = append(definitions, semantic.Definition{Name: "go:input-" + profile.ID + "-" + layer.name + "@1", Component: "Input", Resolve: func(info semantic.Info) semantic.Slots {
				return inputAuditSlots(raw, true, info.Props.(input.Props).Disabled.Or(false))
			}})
		}
	}
	return definitions, nil
}

const inputProviderIconName = "go:input-provider-clear@1"

func inputProviderIconDefinition() content.Definition {
	return content.Definition{Name: inputProviderIconName, Content: element.HTML("span")(templ.Attributes{"data-native-node": "true", "data-antgo-reset": "false"}, antgo.Text("PROVIDER"))}
}

func inputAuditNode(raw json.RawMessage, provider bool) (content.Node, error) {
	if len(raw) == 0 {
		return content.Node{}, nil
	}
	var value any
	if err := json.Unmarshal(raw, &value); err != nil {
		return content.Node{}, err
	}
	switch v := value.(type) {
	case nil:
		return content.Null(), nil
	case bool:
		return content.Bool(v), nil
	case string:
		return content.Text(v), nil
	case float64:
		return content.Number(v), nil
	case map[string]any:
		if v["$undefined"] == true {
			return content.Node{}, nil
		}
		if tag, ok := v["$node"].(string); ok {
			text, ok := v["text"].(string)
			if !ok || tag != "span" {
				return content.Node{}, fmt.Errorf("input audit: invalid element")
			}
			if provider {
				if text != "PROVIDER" {
					return content.Node{}, fmt.Errorf("input audit: unregistered Provider content")
				}
				registry, err := DocContentRegistry()
				if err != nil {
					return content.Node{}, err
				}
				ref, err := registry.Ref(inputProviderIconName)
				return content.Use(ref), err
			}
			return content.View(element.HTML("span")(templ.Attributes{"data-native-node": "true", "data-antgo-reset": "false"}, antgo.Text(text))), nil
		}
		if values, ok := v["$fragment"].([]any); ok && !provider {
			children := []templ.Component{}
			for _, value := range values {
				data, err := json.Marshal(value)
				if err != nil {
					return content.Node{}, err
				}
				node, err := inputAuditNode(data, false)
				if err != nil {
					return node, err
				}
				children = append(children, contents.Render(node, nil))
			}
			return content.View(antgo.Group(children...)), nil
		}
	}
	return content.Node{}, fmt.Errorf("input audit: unsupported content input")
}

func inputAuditClear(raw json.RawMessage, provider bool) (any, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	var boolean bool
	if json.Unmarshal(raw, &boolean) == nil {
		return boolean, nil
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(raw, &object); err != nil {
		return nil, err
	}
	if object["$undefined"] != nil {
		return nil, nil
	}
	icon, err := inputAuditNode(object["clearIcon"], provider)
	return input.ClearOptions{ClearIcon: icon, Disabled: tooltipOpt[bool](object, "disabled")}, err
}

func inputAuditProvider(raw map[string]json.RawMessage, id, layer string) (config.Props, error) {
	p := variantAuditConfig(raw)
	if raw["input"] == nil {
		return p, nil
	}
	var inputRaw map[string]json.RawMessage
	if err := json.Unmarshal(raw["input"], &inputRaw); err != nil {
		return p, err
	}
	slots := inputAuditSlots(inputRaw, false, false)
	clear, err := inputAuditClear(inputRaw["allowClear"], true)
	if err != nil {
		return p, err
	}
	p.Input = &config.InputConfig{Config: semantic.Config{Class: variantRawString(inputRaw, "className"), Style: cardAuditStyle(inputRaw, "style"), ClassNames: slots.ClassNames, Styles: slots.Styles}, Variant: config.Variant(variantRawString(inputRaw, "variant")), AllowClear: clear, AutoComplete: tooltipOpt[string](inputRaw, "autoComplete")}
	if inputAuditHasCallback(inputRaw) {
		registry, err := SwitchSemanticRegistry()
		if err != nil {
			return p, err
		}
		p.Input.Resolve, err = registry.Ref("go:input-" + id + "-" + layer + "@1")
		if err != nil {
			return p, err
		}
	}
	return p, nil
}

func inputAuditComponent(profile inputAuditProfile) (templ.Component, error) {
	if profile.ReferenceOnly != "" {
		return nil, fmt.Errorf("input audit: reference only: %s", profile.ReferenceOnly)
	}
	raw := profile.Input
	prefix, err := inputAuditNode(raw["prefix"], false)
	if err != nil {
		return nil, err
	}
	suffix, err := inputAuditNode(raw["suffix"], false)
	if err != nil {
		return nil, err
	}
	clear, err := inputAuditClear(raw["allowClear"], false)
	if err != nil {
		return nil, err
	}
	slots := inputAuditSlots(raw, false, false)
	p := input.Props{ID: "native-input", DefaultValue: option.Some("native draft"), Prefix: prefix, Suffix: suffix, AllowClear: clear, ShowCount: tooltipGet[bool](raw, "showCount"), ReadOnly: tooltipGet[bool](raw, "readOnly"), Disabled: tooltipOpt[bool](raw, "disabled"), Size: variantRawString(raw, "size"), Status: variantRawString(raw, "status"), Variant: config.Variant(variantRawString(raw, "variant")), Class: variantRawString(raw, "className"), RootClass: variantRawString(raw, "rootClassName"), ClassNames: slots.ClassNames, Styles: slots.Styles, Style: cardAuditStyle(raw, "style"), AutoComplete: tooltipOpt[string](raw, "autoComplete")}
	if raw["defaultValue"] != nil {
		p.DefaultValue = tooltipOpt[string](raw, "defaultValue")
	}
	if string(raw["maxLength"]) != "{\"$undefined\":true}" && raw["maxLength"] != nil {
		var tag map[string]json.RawMessage
		if json.Unmarshal(raw["maxLength"], &tag) != nil || tag["$undefined"] == nil {
			p.MaxLength = tooltipOpt[int](raw, "maxLength")
		}
	}
	if inputAuditHasCallback(raw) {
		p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			return inputAuditSlots(raw, true, info.Props.(input.Props).Disabled.Or(false))
		}
	}
	var node templ.Component = input.New(p)
	if profile.Feedback != nil {
		node = form.Item(form.ItemProps{HasFeedback: tooltipOpt[bool](profile.Feedback, "hasFeedback"), ValidateStatus: tooltipOpt[form.ValidateStatus](profile.Feedback, "validateStatus")}, node)
	}
	if profile.Form != nil {
		formNode := form.New(form.Props[variantValues]{ID: "input-audit-form", Variant: config.Variant(variantRawString(profile.Form, "variant")), Size: config.Size(variantRawString(profile.Form, "size"))}, node)
		// The sealed native factory uses Form component=false. This audit still
		// bridges its context through a real Go Form; suppress only the inherited
		// list reset from that extra host. Public component=false remains pending.
		node = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			scope, err := render.FromContext(ctx)
			if err != nil {
				return err
			}
			if err = scope.RegisterStyle("input-audit-form-context-style", "input-audit-form", "#input-audit-form{list-style:inherit}"); err != nil {
				return err
			}
			return formNode.Render(ctx, w)
		})
	}
	if profile.Compact != nil {
		node = space.Compact(space.CompactProps{Size: config.Size(variantRawString(profile.Compact, "size"))}, node)
	}
	node = element.HTML("div")(templ.Attributes{"id": "native-input-holder", "data-antgo-reset": "false"}, node)
	if profile.Provider != nil {
		provider, err := inputAuditProvider(profile.Provider, profile.ID, "provider")
		if err != nil {
			return nil, err
		}
		node = config.Provider(provider, node)
	}
	if profile.OuterProvider != nil {
		provider, err := inputAuditProvider(profile.OuterProvider, profile.ID, "outer")
		if err != nil {
			return nil, err
		}
		node = config.Provider(provider, node)
	}
	hostStyle := semantic.Style{"width": "600px", "font-family": "Courier", "font-size": "27px", "line-height": "2", "color": "rgb(1,2,3)"}
	for k, v := range spinStyle(profile.HostStyle) {
		hostStyle[k] = v
	}
	node = tooltipAuditStyled("native-input-host-style", hostStyle, element.HTML("div"), templ.Attributes{"id": "native-host", "data-antgo-reset": "false"}, node)
	algorithms := []theme.Algorithm{theme.DefaultAlgorithm}
	if len(profile.Theme) > 0 {
		algorithms = nil
		for _, value := range profile.Theme {
			algorithms = append(algorithms, theme.Algorithm(value))
		}
	}
	return config.Provider(config.Props{ID: "native-input-scope", Theme: &theme.Config{Hashed: option.Some(false), Algorithm: algorithms, CSSVar: &theme.CSSVar{Key: "native-input-semantics"}}}, node), nil
}

func InputNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		profiles, err := inputAuditProfiles()
		if err != nil {
			return err
		}
		for _, profile := range profiles {
			if profile.ID == id {
				node, err := inputAuditComponent(profile)
				if err != nil {
					return err
				}
				return node.Render(ctx, w)
			}
		}
		return fmt.Errorf("input audit: unknown profile")
	})
}
