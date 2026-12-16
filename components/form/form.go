// Package form provides typed Form stores and shared input ownership.
package form

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/grid"
	antgoConfig "github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"slices"
	"strings"
)

type NamePath = state.NamePath

func Path(parts ...any) NamePath { return state.Path(parts...) }

type Ref[T any] struct {
	refBase
	model state.Ref[T]
}

func NewRef[T any](id string, initial option.Value[T]) Ref[T] {
	model := state.NewPartial("form-"+id, initial)
	return Ref[T]{refBase: refBase{id: id, shape: valuesCodec[T], source: func(ctx context.Context) (string, error) {
		raw, _, err := state.Bind(model).Source(ctx)
		if err != nil {
			return "", err
		}
		binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		return binding.Model, err
	}}, model: model}
}
func (r Ref[T]) Values() state.Ref[T] { return r.model }

// SetVariant updates the raw Form declaration without resetting fields or replacing DOM.
// An empty value clears this Form's override and resumes component/global defaults.
func (r refBase) SetVariant(variant antgoConfig.Variant) event.Command {
	if variant != "" && !variantcontext.Valid(variant) {
		return invalidAction(fmt.Errorf("form: invalid variant"))
	}
	return r.action(event.NewCommand("form.variant", r.id, protocol.VariantChange{Variant: string(variant)}))
}
func (r refBase) Reset() event.Command {
	return r.action(event.NewCommand[any]("form.reset", r.id, nil))
}
func (r refBase) Submit() event.Command {
	return r.action(event.NewCommand[any]("form.submit", r.id, nil))
}
func (r Ref[T]) SetFieldsValue(value T) state.Assignment { return state.Merge(r.model, value) }
func SetFieldValue[T, V any](ref Ref[T], name NamePath, value V) state.Assignment {
	return state.Patch(ref.model, name, value)
}

type Submit[T any] struct {
	// Values is the typed view of registered fields. Missing array slots have
	// Go zero values; Field distinguishes them from present null/zero values.
	Values T `json:"values"`
	values json.RawMessage
}

func (Submit[T]) AntGoDataSchema() (json.RawMessage, error) {
	c, err := submissionCodec[T]()
	if err != nil {
		return nil, err
	}
	return protocol.Marshal("Codec", protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"values": c}, Required: []string{"values"}})
}

func valuesCodec[T any]() (protocol.Codec, error) {
	c, err := codec.For[T]()
	if err != nil {
		return c, err
	}
	if c.Kind != "object" {
		return c, fmt.Errorf("form: values require an object codec")
	}
	c = codec.Partial(c)
	c.Nullable = nil
	return c, nil
}

type ErrorField struct {
	Name     []any    `json:"name"`
	Errors   []string `json:"errors"`
	Warnings []string `json:"warnings"`
}
type Failed[T any] struct {
	// Message is the first rule error, or undefined for an obsolete attempt
	// without a field error. Values retains the registered submission projection.
	Message     value.Value  `json:"message"`
	Values      T            `json:"values"`
	ErrorFields []ErrorField `json:"errorFields"`
	OutOfDate   bool         `json:"outOfDate"`
	values      json.RawMessage
}

func (Failed[T]) AntGoDataSchema() (json.RawMessage, error) {
	c, err := submissionCodec[T]()
	if err != nil {
		return nil, err
	}
	field, err := codec.For[FieldErrors]()
	if err != nil {
		return nil, err
	}
	message, err := codec.For[value.Value]()
	if err != nil {
		return nil, err
	}
	errors := protocol.Codec{Kind: "array", Items: &field}
	return protocol.Marshal("Codec", protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"message": message, "values": c, "errorFields": errors, "outOfDate": {Kind: "boolean"}}, Required: []string{"message", "values", "errorFields", "outOfDate"}})
}

type Props[T any] struct {
	Events                          event.DOMEvents
	ID, Class, RootClass, PrefixCls string
	// Component accepts a native container tag, element.Renderer, or false.
	Component            any
	Name                 option.Value[string]
	Key                  key.Value
	Attrs                templ.Attributes
	Ref                  Ref[T]
	InitialValues        option.Value[T]
	Fields               []FieldData
	LabelCol, WrapperCol *grid.ColProps
	LabelAlign           string
	LabelWrap, Colon     option.Value[bool]
	// RequiredMark accepts bool, "optional", or a RequiredMarkRender.
	RequiredMark any
	// Tooltip supplies defaults for items that declare a tooltip.
	Tooltip            *TooltipConfig
	ClassNames         semantic.ClassNames
	Styles             semantic.Styles
	Style              semantic.Style
	ResolveSemantic    semantic.Resolver
	Layout             string
	Disabled           option.Value[bool]
	Size               antgoConfig.Size
	Variant            antgoConfig.Variant
	Preserve           option.Value[bool]
	ClearOnDestroy     bool
	ValidateMessages   antgoConfig.ValidateMessages
	ValidateTriggers   []string
	ScrollToFirstError option.Value[bool]
	ScrollOptions      ScrollOptions
	FeedbackIcons      FeedbackIcons
	OnValuesChange     event.Binding[ValuesChange]
	OnFieldsChange     event.Binding[FieldsChange]
	OnFinish           event.Binding[Submit[T]]
	OnFinishFailed     event.Binding[Failed[T]]
}
type formKey struct{}
type renderForm struct {
	presentation formPresentation
	fragment     bool
	id, prefix   string
	layout       string
	fields       map[string]bool
	bind         func(context.Context, NamePath, protocol.Codec) (json.RawMessage, json.RawMessage, error)
	model        protocol.Model
	store        json.RawMessage
	preserve     bool
	lists        []protocol.FormList
	errorLists   []NamePath
	dynamic      *listRender
	registered   map[string]NamePath
	triggers     []string
	feedback     feedbackSet
}
type formView struct {
	HideRequired bool
	Style        formStyle
	RootClass    string
	Element      formElement

	CSSVar                                                       string
	ID, Prefix, Class, Direction, Config, StateKey, Layout, Size string
	Attrs                                                        templ.Attributes
	Content                                                      templ.Component
}

func New[T any](props Props[T], children ...templ.Component) templ.Component {
	return renderComponent(props, false, children...)
}

// Items renders complete Items for a Region inside an existing Form. Pass the
// same explicit Ref and Form configuration as New; no second Form is mounted.
func Items[T any](props Props[T], children ...templ.Component) templ.Component {
	return renderComponent(props, true, children...)
}

func renderComponent[T any](props Props[T], itemsOnly bool, children ...templ.Component) templ.Component {
	props = cloneFormLayout(props)
	feedback := snapshotFeedback(props.FeedbackIcons)
	scroll, scrollErr := configuration.Scroll(props.ScrollToFirstError, props.ScrollOptions)
	messages, messageErr := configuration.Messages(props.ValidateMessages)
	triggers, triggerErr := validationTriggers("", props.ValidateTriggers, []string{"change"})
	initial := props.InitialValues
	var snapshot []byte
	var initialErr error
	var controlledFields *protocol.FormFields
	var fieldsErr error
	if props.Fields != nil {
		c, err := valuesCodec[T]()
		if err == nil {
			var fields protocol.FormFields
			fields, err = encodeFields(c, props.Fields)
			controlledFields = &fields
		}
		fieldsErr = err
	}
	if initial.IsSet() {
		snapshot, initialErr = json.Marshal(initial)
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if itemsOnly && (!state.Bind(props.Ref.model).IsSet() || props.Ref.id == "" || render.RegionID(ctx) == "") {
			return fmt.Errorf("form: Items requires an explicit Ref and Region context")
		}
		if feedback.err != nil {
			return feedback.err
		}
		if scrollErr != nil {
			return scrollErr
		}
		if messageErr != nil {
			return messageErr
		}
		if triggerErr != nil {
			return triggerErr
		}
		if initialErr != nil {
			return initialErr
		}
		if fieldsErr != nil {
			return fieldsErr
		}
		if props.Name.IsNull() {
			return fmt.Errorf("form: name cannot be null")
		}
		if props.InitialValues.IsNull() {
			return fmt.Errorf("form: initialValues cannot be null")
		}
		if props.Preserve.IsNull() {
			return fmt.Errorf("form: preserve cannot be null")
		}
		if props.Variant != "" && !variantcontext.Valid(props.Variant) {
			return fmt.Errorf("form: invalid variant")
		}
		element, err := resolveFormElement(props.Component)
		if err != nil {
			return err
		}
		ancestorNative, _ := ctx.Value(nativeFormKey{}).(bool)
		if !itemsOnly && element.tag == "form" && ancestorNative {
			return fmt.Errorf("form: nested form elements are invalid")
		}
		if !itemsOnly {
			wasItemInput := control.IsFormItemInput(ctx)
			ctx = control.WithFormItemInput(control.WithoutStatus(control.WithoutField(ctx)), wasItemInput)
			if element.tag == "form" {
				ctx = context.WithValue(ctx, nativeFormKey{}, true)
			}
		}
		if err := render.Attributes(props.Attrs, "id", "class", "novalidate", "method", "action", "dir"); err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id := props.ID
		stateKeyID := id
		if state.Bind(props.Ref.model).IsSet() {
			if props.Ref.id == "" {
				return fmt.Errorf("form: Ref requires a nonempty ID")
			}
			if id != "" && id != props.Ref.id {
				return fmt.Errorf("form: ID and Ref disagree")
			}
			if initial.IsSet() {
				return fmt.Errorf("form: Ref and InitialValues are mutually exclusive")
			}
			id = props.Ref.id
			stateKeyID = id
		}
		id, err = scope.InstanceID(ctx, id, "form", props.Key)
		if err != nil {
			return err
		}
		rawVariant := string(props.Variant)
		if itemsOnly {
			inherited := variantcontext.Current(ctx)
			if inherited != nil && inherited.Owner != id {
				return fmt.Errorf("form: Items variant owner mismatch")
			}
			if inherited != nil {
				rawVariant = inherited.Variant
			}
			if props.Variant != "" && (inherited == nil || string(props.Variant) != inherited.Variant) {
				return fmt.Errorf("form: Items cannot change the Form variant")
			}
		} else {
			ctx = variantcontext.With(ctx, &protocol.FormVariantContext{Owner: id, Variant: rawVariant})
		}
		ref := props.Ref
		if ref.id == "" {
			var values option.Value[T]
			if snapshot != nil {
				if err = json.Unmarshal(snapshot, &values); err != nil {
					return err
				}
			}
			ref = NewRef[T](id, values)
		}
		source, _, err := state.Bind(ref.model).Source(ctx)
		if err != nil {
			return err
		}
		binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", source)
		if err != nil {
			return err
		}
		var model protocol.Model
		for _, item := range scope.Models() {
			if item.Name == binding.Model {
				model = item
				break
			}
		}
		if model.Codec.Kind != "object" {
			return fmt.Errorf("form: values require an object codec")
		}
		settings, err := antgoConfig.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := antgoConfig.Prefix(ctx, "form", props.PrefixCls)
		if err != nil {
			return err
		}
		layout := props.Layout
		if layout == "" {
			layout = "horizontal"
		}
		if !slices.Contains([]string{"horizontal", "vertical", "inline"}, layout) {
			return fmt.Errorf("form: invalid layout")
		}
		style, err := prepareFormStyle(ctx, props.PrefixCls)
		if err != nil {
			return err
		}

		presentation, err := resolvePresentation(ctx, props, settings, layout)
		if err != nil {
			return err
		}
		var rootSemantic string
		if !itemsOnly && !element.transparent {
			if rootSemantic, err = presentation.register(scope, id, true); err != nil {
				return err
			}
		}
		dynamic, _ := ctx.Value(listRenderKey{}).(*listRender)
		if dynamic != nil && dynamic.form != id {
			return fmt.Errorf("form: List renderer belongs to another Form")
		}
		controller := &renderForm{presentation: presentation, layout: layout, fragment: itemsOnly, id: id, prefix: prefix, fields: map[string]bool{}, model: model, dynamic: dynamic, preserve: props.Preserve.Or(true), store: append(json.RawMessage{}, model.Initial...), triggers: triggers, feedback: feedback}
		if dynamic != nil {
			controller.registered = dynamic.registered
			if dynamic.values != nil {
				controller.store = append(json.RawMessage{}, dynamic.values...)
			}
		}
		if snapshot, ok := ctx.Value(updateKey{}).(*updateSnapshot); ok && itemsOnly && snapshot.form == id {
			controller.store = append(json.RawMessage{}, snapshot.current...)
			controller.registered = snapshot.registered
		}
		if controlledFields != nil {
			for _, field := range controlledFields.Fields {
				if field.Value == nil {
					continue
				}
				controller.store, err = codec.Assign(model.Codec, controller.store, listParts(field.Name), field.Value)
				if err != nil {
					return err
				}
			}
		}
		controller.bind = func(ctx context.Context, path NamePath, expected protocol.Codec) (json.RawMessage, json.RawMessage, error) {
			if _, _, err := state.Bind(ref.model).Source(ctx); err != nil {
				return nil, nil, err
			}
			return fieldSource(controller.model, controller.store, path, expected)
		}
		ctx = context.WithValue(ctx, formKey{}, controller)
		ctx, merged := render.Children(ctx, children)
		var content bytes.Buffer
		body := render.Group(merged...)
		if !itemsOnly && (props.Disabled.IsSet() || props.Size != "") {
			body = antgoConfig.Provider(antgoConfig.Props{ID: id + "-config", ComponentDisabled: props.Disabled, ComponentSize: props.Size}, body)
		}
		if err = body.Render(ctx, &content); err != nil {
			return err
		}
		for _, name := range controller.errorLists {
			parts, err := name.Parts()
			if err != nil {
				return err
			}
			found := false
			for _, list := range controller.lists {
				if sameListPath(wireListPath(parts), list.Name) {
					found = true
					break
				}
			}
			if !found {
				return fmt.Errorf("form: ErrorList target List is not registered")
			}
		}
		if err = scope.SetModelInitial(model.Name, controller.store); err != nil {
			return err
		}
		finish, err := control.Event(ctx, props.OnFinish)
		if err != nil {
			return err
		}
		valuesChange, err := control.Event(ctx, props.OnValuesChange)
		if err != nil {
			return err
		}
		fieldsChange, err := control.Event(ctx, props.OnFieldsChange)
		if err != nil {
			return err
		}
		failed, err := control.Event(ctx, props.OnFinishFailed)
		if err != nil {
			return err
		}
		listeners, err := control.DOMEvents(ctx, props.Events)
		if err != nil {
			return err
		}
		for _, listener := range listeners {
			if listener.Type == "submit" && !listener.Capture {
				return fmt.Errorf("form: submit is managed by Form; use OnFinish")
			}
		}
		wire := protocol.FormConfig{Events: listeners, HashClass: style.Hash, IconPrefix: style.IconPrefix, RootPrefix: settings.PrefixCls, Variant: rawVariant, Messages: messages, Model: binding.Model, Codec: model.Codec, Initial: model.Initial, OnFinish: finish, OnFailed: failed, OnValuesChange: valuesChange, OnFieldsChange: fieldsChange, Layout: layout, Preserve: controller.preserve, ClearOnDestroy: props.ClearOnDestroy, Lists: controller.lists, Triggers: protocol.FormTriggers{Events: triggers}}
		wire.Fields = controlledFields
		if name, ok := props.Name.Get(); ok {
			wire.Name = &name
		}
		providerSettings, err := configuration.CurrentSettings(ctx)
		if err != nil {
			return err
		}
		wire.Provider = providerSettings.FormProvider
		wire.ScrollToFirstError = scroll
		if dynamic != nil {
			if dynamic.region != "" {
				wire.FieldRegion = &dynamic.region
			}
			wire.OnList = dynamic.binding
			wire.Values = append(json.RawMessage{}, controller.store...)
		}
		encoded, err := protocol.Marshal("FormConfig", wire)
		if err != nil {
			return err
		}
		scope.Require("form")
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if itemsOnly {
			markerID, syncRegion := "", ""
			if dynamic != nil && dynamic.region != "" {
				syncRegion = dynamic.region
				markerID = syncRegion + "-form-sync"
			}
			marker, err := scope.InstanceID(ctx, markerID, "form-items", key.Value{})
			if err != nil {
				return err
			}
			return itemsTemplate(marker, id, prefix, theme, syncRegion, string(encoded), templ.Raw(content.String())).Render(ctx, w)
		}
		attrs := templ.Attributes{}
		for name, value := range props.Attrs {
			attrs[name] = value
		}
		attrs["data-antgo-theme"] = theme
		if !element.transparent {
			attrs["data-antgo-css-var"] = settings.CSSVar.Key
			attrs["data-antgo-css-var-caller"] = strings.Join(strings.Fields(templ.Classes(settings.Form.Class, props.Class, props.RootClass, presentation.state.ClassNames["root"]).String()), " ")
			if rootSemantic != "" {
				attrs["data-antgo-form-semantic"] = rootSemantic
				attrs["data-antgo-semantic-owner"] = id
				attrs["data-antgo-semantic-state"] = "static"
			}
		}
		size := props.Size
		if size == "" {
			size = settings.ComponentSize
		}
		view := formView{HideRequired: presentation.mark == "hidden", Style: style, RootClass: strings.TrimSpace(templ.Classes(props.RootClass, presentation.state.ClassNames["root"]).String()), Element: element, CSSVar: settings.CSSVar.Key, ID: id, Prefix: prefix, Class: strings.TrimSpace(templ.Classes(settings.Form.Class, props.Class).String()), Direction: string(settings.Direction), Config: string(encoded), StateKey: render.StateKey(stateKeyID, props.Key), Layout: layout, Size: string(size), Attrs: attrs, Content: templ.Raw(content.String())}
		var output bytes.Buffer
		if err = template(view).Render(ctx, &output); err != nil {
			return err
		}
		if style.Consumer && element.transparent {
			if err = configuration.TokenConsumerComment(ctx, w, "Form"); err != nil {
				return err
			}
		}
		if err = validateNativeForms(output.String(), ancestorNative); err != nil {
			return err
		}
		_, err = w.Write(output.Bytes())
		return err
	})
}
func fieldIdentity(path NamePath) (string, error) {
	data, err := path.MarshalJSON()
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:16]), nil
}

func (v formView) rootClasses() string {
	return templ.Classes(v.Prefix, v.Prefix+"-"+v.Layout, templ.KV(v.Prefix+"-hide-required-mark", v.HideRequired), v.Class, v.RootClass, templ.KV(v.Prefix+"-"+v.Size, v.Size == "small" || v.Size == "large"), templ.KV(v.Prefix+"-rtl", v.Direction == "rtl"), v.Style.Hash, v.Prefix+"-css-var").String()
}
