package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"maps"
	"math"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf16"
)

// Sealed independent inputs only, never expected results.
//
//go:embed input-count-audit.json
var countAuditInputs []byte

//go:embed input-count-utf16-inputs.json
var countUTF16Inputs []byte

type countAuditProfile struct {
	ID         string
	Input      map[string]json.RawMessage
	Provider   map[string]json.RawMessage
	Theme      []theme.Algorithm
	ThemeToken theme.Token
	Control    string
}
type countAuditAction struct {
	Op, Method string
	Start, End int
	Direction  string
	Args       []json.RawMessage
	Value      json.RawMessage
}
type countAuditDynamic struct {
	ID      string
	Initial countAuditProfile
	Actions []countAuditAction
}

func countAuditData() ([]countAuditProfile, []countAuditDynamic, error) {
	var data struct {
		StaticProfiles  []countAuditProfile
		DynamicProfiles []countAuditDynamic
	}
	err := json.Unmarshal(countAuditInputs, &data)
	return data.StaticProfiles, data.DynamicProfiles, err
}
func countAuditStrategy(raw json.RawMessage) (expr.Expression, error) {
	var marker map[string]string
	if len(raw) == 0 || string(raw) == "null" {
		return expr.Expression{}, nil
	}
	if err := json.Unmarshal(raw, &marker); err != nil {
		return expr.Expression{}, err
	}
	value := expr.Value()
	switch marker["$strategy"] {
	case "utf16":
		return expr.Call("length", value), nil
	case "codepoints":
		return expr.Call("length", expr.CodePoints(value)), nil
	case "graphemes":
		return expr.Call("length", expr.Graphemes(value)), nil
	case "weighted":
		return expr.Reduce(expr.CodePoints(value), expr.Literal(0), expr.Call("add", expr.Accumulator(), expr.If(expr.Call("greater", expr.Call("codepoint", expr.Item()), expr.Literal(127)), expr.Literal(2), expr.Literal(1)))), nil
	case "fraction":
		return expr.Call("divide", expr.Call("length", value), expr.Literal(2)), nil
	case "negative":
		return expr.Call("subtract", expr.Literal(0), expr.Call("length", value)), nil
	case "nan":
		return expr.Call("divide", expr.Literal(0), expr.Literal(0)), nil
	case "infinity":
		return expr.Call("divide", expr.Literal(1), expr.Literal(0)), nil
	}
	return expr.Expression{}, fmt.Errorf("count audit: unsupported strategy %s", raw)
}
func countAuditShow(raw json.RawMessage, legacy bool) (any, error) {
	if len(raw) == 0 || string(raw) == "null" {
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
		return option.Value[bool]{}, nil
	}
	if legacy {
		if object["formatter"] == nil {
			return input.ShowCountOptions{}, nil
		}
		return countAuditShow(object["formatter"], false)
	}
	switch variantRawString(object, "$show") {
	case "summary":
		return input.CountText(expr.Call("concat", expr.String(countInfo("value")), expr.Literal("|"), expr.String(countInfo("count")), expr.Literal("|"), expr.If(expr.Call("equal", countInfo("maxLength"), expr.Undefined()), expr.Literal("unset"), expr.String(countInfo("maxLength"))))), nil
	case "label":
		return input.CountText(expr.Literal("legacy formatter")), nil
	case "constant":
		var value any
		if err := json.Unmarshal(object["result"], &value); err != nil {
			return nil, err
		}
		if marker, ok := value.(map[string]any); ok && marker["$number"] == "-0" {
			value = math.Copysign(0, -1)
		}
		return input.CountText(expr.Literal(value)), nil
	case "element":
		return input.CountElement("b", map[string]expr.Expression{"class": expr.Literal("count-strong"), "title": expr.Call("concat", expr.Literal("count "), expr.String(countInfo("count")))}, input.CountText(expr.Call("concat", expr.Literal("计数:"), expr.String(countInfo("count"))))), nil
	case "fragment":
		return input.CountFragment(input.CountText(expr.Literal("[")), input.CountElement("i", nil, input.CountText(countInfo("count"))), input.CountText(expr.Array(expr.Literal("]"), expr.Literal(0)))), nil
	case "array":
		return input.CountText(expr.Array(expr.Literal("["), expr.String(countInfo("count")), expr.Literal(nil), expr.Literal(false), expr.Literal(0), expr.Literal("]"))), nil
	}
	return nil, fmt.Errorf("count audit: unsupported formatter %s", raw)
}
func countAuditExceed(raw json.RawMessage) (expr.Expression, error) {
	if len(raw) == 0 {
		return expr.Expression{}, nil
	}
	var marker map[string]string
	if err := json.Unmarshal(raw, &marker); err != nil {
		return expr.Expression{}, err
	}
	value, max := countInfo("value"), countInfo("max")
	switch marker["$exceed"] {
	case "trimUTF16":
		return expr.Call("slice", value, expr.Literal(0), max), nil
	case "trimCodepoints":
		return expr.Call("join", expr.Call("slice", expr.CodePoints(value), expr.Literal(0), max), expr.Literal("")), nil
	case "trimGraphemes":
		return graphemeClip(), nil
	case "identity":
		return value, nil
	case "grow":
		return expr.Call("concat", value, expr.Literal("!")), nil
	}
	return expr.Expression{}, fmt.Errorf("count audit: unsupported exceed formatter %s", raw)
}
func countAuditComponent(profile countAuditProfile, dom event.Binding[event.DOMEvent], change event.Binding[input.Change], clear event.Binding[input.Clear], echo state.Ref[string]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		raw := profile.Input
		p := input.Props{Ref: input.NewRef("native-input"), DefaultValue: option.Some("A😀B"), MaxLength: tooltipOpt[int](raw, "maxLength"), Type: variantRawString(raw, "type"), PrefixCls: variantRawString(raw, "prefixCls"), ReadOnly: tooltipGet[bool](raw, "readOnly"), Disabled: tooltipOpt[bool](raw, "disabled"), OnChange: change, OnClear: clear, Events: event.DOMEvents{{Type: "input", Binding: dom}, {Type: event.Focus, Binding: dom}, {Type: event.Blur, Binding: dom}, {Type: "compositionstart", Binding: dom}, {Type: "compositionend", Binding: dom}}}
		var err error
		p.Prefix, err = inputAuditNode(raw["prefix"], false)
		if err != nil {
			return err
		}
		p.Suffix, err = inputAuditNode(raw["suffix"], false)
		if err != nil {
			return err
		}
		p.AllowClear, err = inputAuditClear(raw["allowClear"], false)
		if err != nil {
			return err
		}
		p.ShowCount, err = countAuditShow(raw["showCount"], true)
		if err != nil {
			return err
		}
		if len(raw["count"]) > 0 && string(raw["count"]) != "null" {
			var c map[string]json.RawMessage
			if err = json.Unmarshal(raw["count"], &c); err != nil {
				return err
			}
			count := &input.CountConfig{}
			if rawMax, ok := c["max"]; ok {
				var marker map[string]json.RawMessage
				if json.Unmarshal(rawMax, &marker) != nil || marker["$undefined"] == nil {
					if string(rawMax) == "null" {
						count.Max = option.Null[float64]()
					} else {
						var max float64
						if err := json.Unmarshal(rawMax, &max); err != nil {
							return fmt.Errorf("count audit: invalid finite max: %w", err)
						}
						count.Max = option.Some(max)
					}
				}
			}
			count.Strategy, err = countAuditStrategy(c["strategy"])
			if err != nil {
				return err
			}
			count.Show, err = countAuditShow(c["show"], false)
			if err != nil {
				return err
			}
			count.ExceedFormatter, err = countAuditExceed(c["exceedFormatter"])
			if err != nil {
				return err
			}
			p.Count = count
		}
		slots := inputAuditSlots(raw, false, false)
		p.ClassNames, p.Styles = slots.ClassNames, slots.Styles
		initial := "A😀B"
		if raw["defaultValue"] != nil {
			initial = tooltipGet[string](raw, "defaultValue")
			p.DefaultValue = option.Some(initial)
		}
		if raw["value"] != nil && !strings.Contains(string(raw["value"]), "$undefined") {
			initial = tooltipGet[string](raw, "value")
			p.DefaultValue = option.Value[string]{}
			p.Value = option.Some(initial)
		}
		if profile.Control == "echo" {
			p.Value = option.Value[string]{}
			p.DefaultValue = option.Value[string]{}
			p.Bind = state.Bind(echo)
		}
		var body templ.Component = input.New(p)
		if profile.Provider != nil {
			provider, e := inputAuditProvider(profile.Provider, profile.ID, "count")
			if e != nil {
				return e
			}
			body = config.Provider(provider, body)
		}
		algorithms := profile.Theme
		if len(algorithms) == 0 {
			algorithms = []theme.Algorithm{theme.DefaultAlgorithm}
		}
		body = config.Provider(config.Props{ID: "native-input-scope", Theme: &theme.Config{Algorithm: algorithms, Token: profile.ThemeToken, CSSVar: &theme.CSSVar{Key: "native-input-count"}}}, body)
		return body.Render(ctx, w)
	})
}
func countAuditAfter(p countAuditDynamic, step int) (countAuditProfile, error) {
	result := p.Initial
	result.Input = maps.Clone(result.Input)
	for i, a := range p.Actions {
		if i > step {
			break
		}
		if a.Op == "setControlledValue" {
			result.Input["value"] = a.Value
		}
		if a.Op == "patch" {
			var patch struct {
				Control *string
				Input   map[string]json.RawMessage
			}
			if err := json.Unmarshal(a.Value, &patch); err != nil {
				return result, err
			}
			for key, value := range patch.Input {
				result.Input[key] = value
			}
			if patch.Control != nil {
				result.Control = *patch.Control
			}
		}
	}
	return result, nil
}
func countAuditPath(id string, step int) string {
	return "/actions/input-count-audit/" + id + "/" + strconv.Itoa(step)
}

func InputCountAuditEndpoints(mux *http.ServeMux, app *antgo.App, dom event.Binding[event.DOMEvent], change event.Binding[input.Change], clear event.Binding[input.Clear]) error {
	_, dynamic, err := countAuditData()
	if err != nil {
		return err
	}
	for _, profile := range dynamic {
		for step, action := range profile.Actions {
			if action.Op != "patch" && !(action.Op == "setControlledValue" && profile.Initial.Control != "echo") {
				continue
			}
			endpoint, err := event.NewEndpoint[button.Click](countAuditPath(profile.ID, step), func(context.Context, button.Click) (event.Result, error) {
				next, err := countAuditAfter(profile, step)
				if err != nil {
					return event.Result{}, err
				}
				return event.Result{Fragments: []event.Fragment{event.Replace("input-count-audit-region", countAuditComponent(next, dom, change, clear, state.New("input-count-audit-echo", tooltipGet[string](next.Input, "value"))))}, Commands: []event.Command{event.Send(state.Set(state.New("input-count-audit-signal", "none"), strconv.Itoa(step)))}}, nil
			}, event.WithRegions("input-count-audit-region"))
			if err != nil {
				return err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		}
	}
	return nil
}

func InputCountNativeAudit(id string, dom event.Binding[event.DOMEvent], change event.Binding[input.Change], clear event.Binding[input.Clear]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if strings.HasPrefix(id, "utf16:") {
			var inputs struct {
				Cases []struct {
					ID, Literal string
					Start, End  int
				}
			}
			if err := json.Unmarshal(countUTF16Inputs, &inputs); err != nil {
				return err
			}
			for _, c := range inputs.Cases {
				if "utf16:"+c.ID == id {
					body := input.New(input.Props{ID: "native-input", DefaultValue: option.Some("AB"), Count: &input.CountConfig{Show: input.CountText(expr.Call("slice", expr.Literal(c.Literal), expr.Literal(c.Start), expr.Literal(c.End)))}})
					return inputCountAuditTemplate(antgo.Region("input-count-audit-region", body), antgo.Group()).Render(ctx, w)
				}
			}
			return fmt.Errorf("count audit: unknown UTF16 case")
		}
		static, dynamic, err := countAuditData()
		if err != nil {
			return err
		}
		var profile *countAuditProfile
		var sequence *countAuditDynamic
		for _, p := range static {
			if "static:"+p.ID == id {
				profile = &p
				break
			}
		}
		for _, p := range dynamic {
			if "dynamic:"+p.ID == id {
				profile = &p.Initial
				sequence = &p
				break
			}
		}
		if profile == nil {
			return fmt.Errorf("count audit: unknown profile %q", id)
		}
		echo := state.New("input-count-audit-echo", tooltipGet[string](profile.Input, "value"))
		drivers := []templ.Component{}
		signal := state.New("input-count-audit-signal", "none")
		initial := "A😀B"
		if profile.Input["defaultValue"] != nil {
			initial = tooltipGet[string](profile.Input, "defaultValue")
		}
		if profile.Input["value"] != nil {
			initial = tooltipGet[string](profile.Input, "value")
		}
		length := len(utf16.Encode([]rune(initial)))
		drivers = append(drivers, button.New(button.Props{ID: "count-audit-initial", OnClick: event.Do[button.Click](input.NewRef("native-input").SetSelectionRange(length, length), state.Set(signal, "initial"))}, antgo.Text("init")))

		if sequence != nil {
			for step, action := range sequence.Actions {
				var binding event.Binding[button.Click]
				var control event.Action
				ref := input.NewRef("native-input")
				switch action.Op {
				case "range":
					if action.Direction == "" {
						control = ref.SetSelectionRange(action.Start, action.End)
					} else {
						control = ref.SetSelectionRange(action.Start, action.End, input.SelectionDirection(action.Direction))
					}
				case "ref":
					switch action.Method {
					case "focus":
						var options struct {
							Cursor        input.Cursor
							PreventScroll bool
						}
						if len(action.Args) > 0 {
							if err := json.Unmarshal(action.Args[0], &options); err != nil {
								return err
							}
						}
						control = ref.Focus(input.FocusOptions{Cursor: options.Cursor, PreventScroll: options.PreventScroll})
					case "blur":
						control = ref.Blur()
					case "select":
						control = ref.Select()
					default:
						return fmt.Errorf("count audit: unsupported Ref")
					}
				case "setControlledValue":
					if profile.Control == "echo" {
						var value string
						if err := json.Unmarshal(action.Value, &value); err != nil {
							return err
						}
						control = state.Set(echo, value)
					}
				}
				if control != nil {
					binding = event.Do[button.Click](control, state.Set(signal, strconv.Itoa(step)))
				} else if action.Op == "patch" || action.Op == "setControlledValue" {
					endpoint, err := event.NewEndpoint[button.Click](countAuditPath(sequence.ID, step), func(context.Context, button.Click) (event.Result, error) { return event.Result{}, nil }, event.WithRegions("input-count-audit-region"))
					if err != nil {
						return err
					}
					binding = endpoint.Binding()
				}
				if binding.IsSet() {
					drivers = append(drivers, button.New(button.Props{ID: "count-audit-step-" + strconv.Itoa(step), OnClick: binding}, antgo.Text("step")))
				}
			}
		}
		drivers = append(drivers, input.New(input.Props{ID: "count-audit-signal", ReadOnly: true, Bind: state.Bind(signal)}))
		return inputCountAuditTemplate(antgo.Region("input-count-audit-region", countAuditComponent(*profile, dom, change, clear, echo)), antgo.Group(drivers...)).Render(ctx, w)
	})
}
