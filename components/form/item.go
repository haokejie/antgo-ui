package form

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"math"
	"slices"
	"strconv"
	"time"
)

type Rule struct {
	Type, Pattern, Message            string
	Required, Whitespace, WarningOnly option.Value[bool]
	Min, Max, Len                     option.Value[float64]
	Enum                              []any
	EqualTo                           NamePath
	Validator                         ValidatorRef
	ValidateTriggers                  []string
	// Fields validates named properties or decimal array indices. The parent
	// and these rules run before the array's DefaultField.
	Fields       map[string]Rule
	DefaultField *Rule
	Transform    expr.Expression
}

func Required(message string) Rule { return Rule{Required: option.Some(true), Message: message} }

func expressionWire(value expr.Expression, normalize bool) (*protocol.Expression, error) {
	raw, err := value.JSON(normalize)
	if err != nil || raw == nil {
		return nil, err
	}
	node, err := protocol.Decode[protocol.Expression]("Expression", raw)
	return &node, err
}

type ItemProps struct {
	LabelCol, WrapperCol *grid.ColProps
	LabelAlign           string
	Colon                option.Value[bool]
	// HTMLFor accepts a target ID or option.Null[string]() to omit label activation.
	HTMLFor any
	// Tooltip accepts text, content.Node, TooltipConfig or tooltip.Props.
	Tooltip                                        any
	Name                                           NamePath
	ID, Label, Class, RootClass, PrefixCls, Layout string
	Help                                           option.Value[string]
	HideHelp                                       bool
	Extra                                          string
	LabelContent, HelpContent, ExtraContent        content.Node
	Rules                                          []Rule
	Dependencies                                   []NamePath
	MessageVariables                               map[string]string
	Normalize                                      []string
	NormalizeExpr                                  expr.Expression
	ValidateTrigger                                string
	ValidateTriggers                               []string
	ValidateDebounce                               time.Duration
	ValidateParallel                               bool
	ValidateFirst                                  bool
	Preserve                                       option.Value[bool]
	Required                                       option.Value[bool]
	InitialValue                                   option.Value[any]
	Hidden                                         bool
	NoStyle                                        bool
	HasFeedback                                    option.Value[bool]
	ValidateStatus                                 option.Value[ValidateStatus]
	FeedbackIcons                                  FeedbackIcons
}
type styledItemKey struct{}
type styledItem struct{ id, errors, form string }

type itemView struct {
	itemLayout
	Style                                                                   formStyle
	Layout, RootClass                                                       string
	ID, FormID, Prefix, Class, Label, Help, Extra, Config, Control, ErrorID string
	Hidden, NoStyle, Required, HelpSet, HideHelp                            bool
	Content                                                                 templ.Component
	LabelNode, HelpNode, ExtraNode                                          templ.Component
	Status, InitialStatus, Presentation                                     string
	HasFeedback                                                             bool
}

func (r Rule) wire() (protocol.FormRule, error) {
	out, err := r.wireDepth(0)
	if err == nil {
		_, err = protocol.Marshal("FormRule", out)
	}
	return out, err
}
func (r Rule) wireDepth(depth int) (protocol.FormRule, error) {
	out := protocol.FormRule{}
	transform, err := expressionWire(r.Transform, false)
	if err != nil {
		return out, err
	}
	out.Transform = transform
	if depth > 16 {
		return out, fmt.Errorf("form: rule nesting limit")
	}
	if r.Fields != nil {
		if r.Type != "array" && r.Type != "object" {
			return out, fmt.Errorf("form: Fields requires an array or object rule")
		}
		out.Fields = make(map[string]protocol.FormRule, len(r.Fields))
		for name, field := range r.Fields {
			if r.Type == "array" {
				index, e := strconv.ParseUint(name, 10, 32)
				if e != nil || index >= 1<<32-1 || strconv.FormatUint(index, 10) != name {
					return out, fmt.Errorf("form: invalid array rule index %q", name)
				}
			}
			child, e := field.wireDepth(depth + 1)
			if e != nil {
				return out, fmt.Errorf("form: rule for %q: %w", name, e)
			}
			out.Fields[name] = child
		}
	}
	if r.DefaultField != nil {
		if r.Type != "array" {
			return out, fmt.Errorf("form: DefaultField requires an array rule")
		}
		child, err := r.DefaultField.wireDepth(depth + 1)
		if err != nil {
			return out, err
		}
		out.DefaultField = &child
	}
	if r.ValidateTriggers != nil {
		events, err := validationTriggers("", r.ValidateTriggers, nil)
		if err != nil {
			return out, err
		}
		out.Triggers = &protocol.FormTriggers{Events: events}
	}
	if r.Validator.IsSet() {
		if r.EqualTo.IsSet() {
			return out, fmt.Errorf("form: Validator and EqualTo are mutually exclusive")
		}
		descriptor := *r.Validator.descriptor
		out.Validator = &descriptor
	}
	if r.Type != "" {
		out.Type = &r.Type
	}
	for _, entry := range []struct {
		value  option.Value[bool]
		target **bool
	}{{r.Required, &out.Required}, {r.Whitespace, &out.Whitespace}, {r.WarningOnly, &out.WarningOnly}} {
		if entry.value.IsNull() {
			return out, fmt.Errorf("form: rule flag cannot be null")
		}
		if value, ok := entry.value.Get(); ok {
			*entry.target = &value
		}
	}
	for _, entry := range []struct {
		value  option.Value[float64]
		target **float64
	}{{r.Min, &out.Min}, {r.Max, &out.Max}, {r.Len, &out.Len}} {
		if entry.value.IsNull() {
			return out, fmt.Errorf("form: rule range cannot be null")
		}
		if value, ok := entry.value.Get(); ok {
			if math.IsNaN(value) || math.IsInf(value, 0) {
				return out, fmt.Errorf("form: invalid rule range")
			}
			*entry.target = &value
		}
	}
	if n, ok := r.Len.Get(); ok && (n < 0 || math.Trunc(n) != n) {
		return out, fmt.Errorf("form: len requires a nonnegative integer")
	}
	if r.Pattern != "" {
		out.Pattern = &r.Pattern
	}
	if r.Message != "" {
		out.Message = &r.Message
	}
	if r.Enum != nil {
		out.Enum = make([]json.RawMessage, len(r.Enum))
		for i, value := range r.Enum {
			data, err := json.Marshal(value)
			if err != nil {
				return out, err
			}
			out.Enum[i] = data
		}
	}
	if r.EqualTo.IsSet() {
		if r.Message == "" {
			return out, fmt.Errorf("form: EqualTo requires an explicit message")
		}
		data, err := r.EqualTo.MarshalJSON()
		if err != nil {
			return out, err
		}
		if err = json.Unmarshal(data, &out.EqualTo); err != nil {
			return out, err
		}
	}
	return out, nil
}
func Item(props ItemProps, children ...templ.Component) templ.Component {
	return renderItem(props, false, children...)
}

// ItemContent restores an existing ancestor Item's render context for Items.
// Pass unchanged parent Props, from outermost to innermost, without re-emitting
// their layout. A named parent's control keeps its original ID.
func ItemContent(props ItemProps, children ...templ.Component) templ.Component {
	return renderItem(props, true, children...)
}

func renderItem(props ItemProps, contentOnly bool, children ...templ.Component) templ.Component {
	props.LabelCol, props.WrapperCol = cloneCol(props.LabelCol), cloneCol(props.WrapperCol)
	props.Tooltip = cloneItemTooltip(props.Tooltip)
	feedback := snapshotFeedback(props.FeedbackIcons)
	initial, initialErr := initialJSON(props.InitialValue)
	wireRules := make([]protocol.FormRule, len(props.Rules))
	var err error
	for i, rule := range props.Rules {
		wireRules[i], err = rule.wire()
		if err != nil {
			break
		}
	}
	variables := make(map[string]string, len(props.MessageVariables))
	for key, value := range props.MessageVariables {
		variables[key] = value
	}
	snapshot, marshalErr := json.Marshal(wireRules)
	if err == nil {
		err = marshalErr
	}
	normalize := append([]string{}, props.Normalize...)
	normalizeExpr := props.NormalizeExpr
	if len(normalize) > 0 && normalizeExpr.IsSet() {
		err = fmt.Errorf("form: Normalize and NormalizeExpr are mutually exclusive")
	}
	if len(normalize) > 0 {
		normalizeExpr = expr.Value()
		for _, op := range normalize {
			if !slices.Contains([]string{"trim", "upper", "lower"}, op) {
				err = fmt.Errorf("form: unknown synchronous normalize operation %s", op)
				break
			}
			normalizeExpr = expr.Call(op, normalizeExpr)
		}
	}
	normalizeTree, normalizeErr := expressionWire(normalizeExpr, true)
	dependencies := append([]NamePath{}, props.Dependencies...)
	triggerNames := cloneTriggers(props.ValidateTriggers)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if initialErr != nil {
			return initialErr
		}
		if normalizeErr != nil {
			return normalizeErr
		}
		if err != nil {
			return err
		}
		p := props
		if normalizeTree != nil && !p.Name.IsSet() {
			return fmt.Errorf("form: normalize requires a named Item")
		}
		if p.Help.IsNull() {
			return fmt.Errorf("form: Help cannot be null")
		}
		if p.HideHelp && (p.Help.IsSet() || p.HelpContent.IsSet()) {
			return fmt.Errorf("form: Help and HideHelp are mutually exclusive")
		}
		if p.Label != "" && p.LabelContent.IsSet() || p.Help.IsSet() && p.HelpContent.IsSet() || p.Extra != "" && p.ExtraContent.IsSet() {
			return fmt.Errorf("form: use one declaration for each label, help and extra")
		}
		for _, node := range []content.Node{p.LabelContent, p.HelpContent, p.ExtraContent} {
			if err := node.Validate(); err != nil {
				return err
			}
		}

		var rules []protocol.FormRule
		if err := json.Unmarshal(snapshot, &rules); err != nil {
			return err
		}
		p.Normalize = normalize
		p.Dependencies = dependencies
		p.ValidateTriggers = triggerNames
		parent, ok := ctx.Value(formKey{}).(*renderForm)
		if !ok {
			return fmt.Errorf("form: Item requires Form context")
		}
		if contentOnly && (!parent.fragment || (p.ID == "" && !p.Name.IsSet())) {
			return fmt.Errorf("form: ItemContent requires Items and a stable parent ID or Name")
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id := p.ID
		if id == "" {
			if p.Name.IsSet() {
				hash, err := parent.fieldIdentity(p.Name)
				if err != nil {
					return err
				}
				id = parent.id + "-item-" + hash
			}
		}
		id, err = scope.InstanceID(ctx, id, "form-item", key.Value{})
		if err != nil {
			return err
		}
		style, err := prepareFormStyle(ctx, p.PrefixCls)
		if err != nil {
			return err
		}
		layout := p.Layout
		if layout != "" && layout != "horizontal" && layout != "vertical" {
			return fmt.Errorf("form: invalid Item layout")
		}
		if layout == "" {
			layout = parent.layout
		}
		view := itemView{Style: style, Layout: layout, RootClass: p.RootClass, ID: id, FormID: parent.id, Prefix: style.Prefix, Class: p.Class, Label: p.Label, Help: p.Help.Or(""), HelpSet: p.Help.IsSet(), HideHelp: p.HideHelp, Extra: p.Extra, Hidden: p.Hidden, NoStyle: p.NoStyle && !p.Hidden, ErrorID: id + "-errors"}
		if p.LabelContent.Renderable() {
			view.LabelNode = contents.Render(p.LabelContent, nil)
		}
		if p.HelpContent.IsSet() {
			view.HelpSet = true
			if p.HelpContent.Renderable() {
				view.HelpNode = contents.Render(p.HelpContent, nil)
			}
		}
		if p.ExtraContent.Renderable() {
			view.ExtraNode = contents.Render(p.ExtraContent, nil)
		}
		status, statusJSON, err := itemStatus(ctx, id, parent.id, view.Prefix, view.NoStyle, p.HasFeedback, p.ValidateStatus, feedback, parent.feedback)
		if err != nil {
			return err
		}
		view.Status, view.InitialStatus, view.HasFeedback = statusJSON, status.Initial, status.HasFeedback
		ctx = control.WithStatus(ctx, status)
		if initial != nil {
			if !p.Name.IsSet() {
				return fmt.Errorf("form: initialValue requires a named Item")
			}
			if parent.inList(p.Name) {
				return fmt.Errorf("form: Item initialValue inside List must use List InitialValue or Form initial values")
			}
			if err = parent.initialize(ctx, id, p.Name, initial, false); err != nil {
				return err
			}
		}
		if p.Preserve.IsNull() {
			return fmt.Errorf("form: preserve cannot be null")
		}
		if p.Required.IsNull() {
			return fmt.Errorf("form: required cannot be null")
		}
		styledParent, _ := ctx.Value(styledItemKey{}).(*styledItem)
		parentID := ""
		if styledParent != nil {
			parentID = styledParent.id
		}
		errorID := view.ErrorID
		if view.NoStyle {
			errorID = ""
			if styledParent != nil && !p.HideHelp {
				errorID = styledParent.errors
			}
		} else {
			styledError := view.ErrorID
			if p.HideHelp {
				styledError = ""
				errorID = ""
			}
			ctx = context.WithValue(ctx, styledItemKey{}, &styledItem{id: id, errors: styledError, form: parent.id})
		}
		var field *control.Field
		labelID := ""
		if (p.Label != "" || view.LabelNode != nil) && !view.NoStyle {
			labelID = id + "-label"
			if err = scope.ClaimID(labelID); err != nil {
				return err
			}
		}
		var config protocol.FormField
		if p.Name.IsSet() {
			pathData, err := p.Name.MarshalJSON()
			if err != nil {
				return err
			}
			canonical := string(pathData)
			if parent.fields[canonical] {
				return fmt.Errorf("form: duplicate named Item %s", canonical)
			}
			parent.fields[canonical] = true
			triggers, err := validationTriggers(p.ValidateTrigger, p.ValidateTriggers, parent.triggers)
			if err != nil {
				return err
			}
			if p.ValidateFirst && p.ValidateParallel {
				return fmt.Errorf("form: ValidateFirst and ValidateParallel are mutually exclusive")
			}
			if p.ValidateDebounce < 0 || p.ValidateDebounce%time.Millisecond != 0 || p.ValidateDebounce/time.Millisecond > 2147483647 {
				return fmt.Errorf("form: ValidateDebounce requires integral milliseconds in the timer range")
			}
			order := "all"
			if p.ValidateFirst {
				order = "first"
			}
			if p.ValidateParallel {
				order = "parallel"
			}
			config = protocol.FormField{MessageVariables: variables, NotifyParent: !p.HideHelp, NoStyle: view.NoStyle, Parent: parentID, Form: parent.id, Label: p.Label, Rules: []protocol.FormRule{}, Dependencies: [][]json.RawMessage{}, Normalize: normalizeTree, Triggers: protocol.FormTriggers{Events: triggers}, ValidationOrder: order, Debounce: int(p.ValidateDebounce / time.Millisecond), Preserve: p.Preserve.Or(parent.preserve), PreserveInherited: !p.Preserve.IsSet(), InitialValue: initial}
			if err = json.Unmarshal(pathData, &config.Name); err != nil {
				return err
			}
			if !config.Preserve && !parent.inList(p.Name) {
				var path []any
				if err = json.Unmarshal(pathData, &path); err != nil {
					return err
				}
				if _, numeric := path[len(path)-1].(float64); numeric {
					initial, err := codec.Data(parent.model.Codec, parent.model.Initial)
					if err != nil {
						return err
					}
					_, _, present, err := codec.At(parent.model.Codec, initial, path)
					if err != nil {
						return err
					}
					container, _, _, err := codec.At(parent.model.Codec, initial, path[:len(path)-1])
					if err != nil {
						return err
					}
					if !present && !codec.IsSparse(container) {
						return fmt.Errorf("form: preserve=false on an absent array slot requires a missing-value codec")
					}
				}
			}
			for _, wire := range rules {
				if err = ruleTriggers(wire, triggers); err != nil {
					return err
				}
				if err = validateRuleCodec(wire, parent.model.Codec); err != nil {
					return err
				}
				config.Rules = append(config.Rules, wire)
				if wire.Required != nil && *wire.Required && (wire.WarningOnly == nil || !*wire.WarningOnly) {
					view.Required = true
				}
			}
			view.Required = p.Required.Or(view.Required)
			for _, dependency := range p.Dependencies {
				raw, err := dependency.MarshalJSON()
				if err != nil {
					return err
				}
				var path []json.RawMessage
				if err = json.Unmarshal(raw, &path); err != nil {
					return err
				}
				config.Dependencies = append(config.Dependencies, path)
			}
			field = &control.Field{ID: id + "-control", Item: id, Form: parent.id, ErrorID: errorID, Required: view.Required, Source: func(ctx context.Context, expected protocol.Codec) (json.RawMessage, json.RawMessage, error) {
				if len(p.Normalize) > 0 && expected.Kind != "string" {
					return nil, nil, fmt.Errorf("form: normalization requires a string control")
				}
				return parent.bind(ctx, p.Name, expected)
			}}
			field.LabelID = labelID
			ctx = control.WithField(ctx, field)
		}
		view.Required = p.Required.Or(view.Required)
		if err := view.resolveLayout(ctx, parent.presentation, p, styledParent != nil && styledParent.form == parent.id, contentOnly); err != nil {
			return err
		}
		if !view.NoStyle && !contentOnly {
			row, err := gridcontext.Row(id+"-row", nil, nil)
			if err != nil {
				return err
			}
			ctx = gridcontext.With(ctx, row)
		}
		ctx, merged := render.Children(ctx, children)
		var content bytes.Buffer
		registered := len(parent.fields)
		if err = render.Group(merged...).Render(ctx, &content); err != nil {
			return err
		}
		if field != nil {
			if !field.Claimed && (!contentOnly || len(parent.fields) != registered) {
				return fmt.Errorf("form: named Item requires a value control")
			}
			if field.Claimed {
				view.Control = field.ID
				config.Control = field.ID
			}
			config.Binding = protocol.ValueBinding{Model: parent.model.Name, Path: config.Name}
			raw, err := protocol.Marshal("FormField", config)
			if err != nil {
				return err
			}
			view.Config = string(raw)
		}
		presentation := protocol.FormItemPresentation{Layout: layout, RootClass: p.RootClass, Class: view.Class, Label: view.Label, Help: view.Help, HelpSet: view.HelpSet, HideHelp: view.HideHelp, Extra: view.Extra, Hidden: view.Hidden, Required: view.Required, NoStyle: view.NoStyle}
		raw, err := protocol.Marshal("FormItemPresentation", presentation)
		if err != nil {
			return err
		}
		view.Presentation = string(raw)
		view.Content = templ.Raw(content.String())
		if contentOnly {
			status, err := protocol.Decode[protocol.FormItemStatus]("FormItemStatus", json.RawMessage(view.Status))
			if err != nil {
				return err
			}
			wire := protocol.FormItemContext{Owner: id, Presentation: presentation, Status: status}
			if field != nil {
				wire.Field = &config
			}
			raw, err := protocol.Marshal("FormItemContext", wire)
			if err != nil {
				return err
			}
			marker, err := scope.InstanceID(ctx, "", "form-item-content", key.Value{})
			if err != nil {
				return err
			}
			theme, err := render.ThemeID(ctx)
			if err != nil {
				return err
			}
			return itemContentTemplate(marker, id, view.Prefix, theme, string(raw), view.Content).Render(ctx, w)
		}
		var output bytes.Buffer
		if err = itemTemplate(view).Render(control.WithoutField(ctx), &output); err != nil {
			return err
		}
		if !view.NoStyle {
			if err = style.fallback(ctx); err != nil {
				return err
			}
		}
		if style.Consumer {
			if err = configuration.TokenConsumerComment(ctx, w, "Form"); err != nil {
				return err
			}
		}
		_, err = w.Write(output.Bytes())
		return err
	})
}
