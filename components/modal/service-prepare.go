package modal

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/modalstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"math"
	"strconv"
)

func methodFinite(n float64) bool { return !math.IsNaN(n) && !math.IsInf(n, 0) }
func methodNumber(n float64) protocol.ComputedValue {
	s := strconv.FormatFloat(n, 'g', -1, 64)
	return protocol.ComputedValue{Kind: "number", Number: &s}
}
func methodComputed(v any) (protocol.ComputedValue, error) {
	switch q := v.(type) {
	case nil:
		return protocol.ComputedValue{Kind: "null"}, nil
	case string, bool:
		raw, _ := json.Marshal(q)
		kind := "string"
		if _, ok := q.(bool); ok {
			kind = "boolean"
		}
		return protocol.ComputedValue{Kind: kind, Scalar: raw}, nil
	case json.Number:
		n, err := q.Float64()
		if err != nil || !methodFinite(n) {
			return protocol.ComputedValue{}, fmt.Errorf("modal method: renderer data number must be finite")
		}
		return methodNumber(n), nil
	case []any:
		items := map[string]protocol.ComputedValue{}
		for i, item := range q {
			encoded, err := methodComputed(item)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			items[strconv.Itoa(i)] = encoded
		}
		return protocol.ComputedValue{Kind: "array", Array: &protocol.ComputedArray{Length: len(q), Items: items}}, nil
	case map[string]any:
		fields := map[string]protocol.ComputedValue{}
		for name, item := range q {
			encoded, err := methodComputed(item)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			fields[name] = encoded
		}
		return protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: fields}}, nil
	}
	return protocol.ComputedValue{}, fmt.Errorf("modal method: unsupported renderer data")
}

func methodKeyWire(k key.Value) (*protocol.ComputedValue, error) {
	if !k.IsSet() {
		return nil, nil
	}
	var pair []string
	if err := json.Unmarshal([]byte(k.Canonical()), &pair); err != nil || len(pair) != 2 {
		return nil, fmt.Errorf("modal method: invalid key")
	}
	if pair[0] == "string" {
		s, _ := json.Marshal(pair[1])
		q := protocol.ComputedValue{Kind: "string", Scalar: s}
		return &q, nil
	}
	n, err := strconv.ParseFloat(pair[1], 64)
	if err != nil || !methodFinite(n) || math.Abs(n) > 9007199254740991 {
		return nil, fmt.Errorf("modal method: unsafe numeric key")
	}
	q := methodNumber(n)
	return &q, nil
}

type methodParentWire struct {
	owner                                                    string
	key                                                      protocol.ComputedValue
	cancelOverride, okLoadingOverride, cancelLoadingOverride bool
}

func MethodContentOwner(holder string, k key.Value) string {
	sum := sha256.Sum256([]byte(k.Canonical()))
	return holder + "-modal-method-" + hex.EncodeToString(sum[:12])
}
func methodValue(raw any) (protocol.ComputedValue, error) {
	b, e := json.Marshal(raw)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	var data any
	d := json.NewDecoder(bytes.NewReader(b))
	d.UseNumber()
	if e = d.Decode(&data); e != nil {
		return protocol.ComputedValue{}, e
	}
	return methodComputed(data)
}
func methodNode(n content.Node) any {
	switch n.Kind() {
	case "":
		return nil
	case "null":
		return nil
	case "text":
		return n.TextValue()
	case "number":
		return n.NumberValue()
	case "bool":
		return n.BoolValue()
	default:
		return map[string]string{"content": "go"}
	}
}
func methodLookup(v value.Value, name string) value.Value { x, _, _ := v.Lookup(name); return x }
func methodText(v value.Value, name string) string {
	var s string
	_ = methodLookup(v, name).Decode(&s)
	return s
}
func methodElement(tag string, attrs templ.Attributes, body templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, e := io.WriteString(w, "<"+tag); e != nil {
			return e
		}
		if e := templ.RenderAttributes(ctx, w, attrs); e != nil {
			return e
		}
		if _, e := io.WriteString(w, ">"); e != nil {
			return e
		}
		if body != nil {
			if e := body.Render(ctx, w); e != nil {
				return e
			}
		}
		_, e := io.WriteString(w, "</"+tag+">")
		return e
	})
}
func methodSource(ctx context.Context, holder, source string, p MethodProps) (protocol.ModalServiceItem, templ.Component, error) {
	var empty protocol.ModalServiceItem
	if p.Props.Open.IsSet() || p.Props.Bind.IsSet() {
		return empty, nil, fmt.Errorf("modal method: Open/Bind belong to the service")
	}
	settings, e := config.CurrentConfig(ctx)
	if e != nil {
		return empty, nil, e
	}
	resolved, e := config.Current(ctx)
	if e != nil {
		return empty, nil, e
	}
	scope, e := render.FromContext(ctx)
	if e != nil {
		return empty, nil, e
	}
	prefix, e := config.Prefix(ctx, "modal", p.PrefixCls)
	if e != nil {
		return empty, nil, e
	}
	if p.Type == "" {
		p.Type = ConfirmType
	}
	switch p.Type {
	case InfoType, SuccessType, ErrorType, WarningType, ConfirmType:
	default:
		return empty, nil, fmt.Errorf("modal method: invalid type")
	}
	keyWire, e := methodKeyWire(p.Key)
	if e != nil || keyWire == nil {
		return empty, nil, fmt.Errorf("modal method: source requires a safe typed key")
	}
	cfg := map[string]any{"type": p.Type, "className": p.Class, "wrapClassName": p.WrapClass, "title": methodNode(p.Title), "content": methodNode(p.Content)}
	if !p.Title.IsSet() {
		delete(cfg, "title")
	}
	if !p.Content.IsSet() {
		delete(cfg, "content")
	}
	if p.Icon.IsSet() {
		cfg["icon"] = methodNode(p.Icon)
	}
	if p.OkText.IsSet() {
		cfg["okText"] = methodNode(p.OkText)
	}
	if p.CancelText.IsSet() {
		cfg["cancelText"] = methodNode(p.CancelText)
	}
	if p.Width != nil {
		cfg["width"] = p.Width
	}
	if p.ZIndex.IsSet() {
		cfg["zIndex"] = p.ZIndex.Or(0)
	}
	if p.Centered.IsSet() {
		cfg["centered"] = p.Centered.Or(false)
	}
	if p.OkCancel.IsSet() {
		cfg["okCancel"] = p.OkCancel.Or(false)
	}
	if p.AutoFocusButton.IsNull() {
		cfg["autoFocusButton"] = nil
	} else if s, ok := p.AutoFocusButton.Get(); ok {
		if s != "ok" && s != "cancel" {
			return empty, nil, fmt.Errorf("modal method: AutoFocusButton requires ok, cancel or null")
		}
		cfg["autoFocusButton"] = s
	}
	if s, ok := p.TransitionName.Get(); ok {
		cfg["transitionName"] = s
	}
	if s, ok := p.MaskTransitionName.Get(); ok {
		cfg["maskTransitionName"] = s
	}
	locale := map[string]any{}
	for _, name := range []string{"okText", "cancelText", "justOkText"} {
		s, e := settings.Locale.Text("Modal", name)
		if e != nil {
			return empty, nil, e
		}
		locale[name] = s
	}
	comp := map[string]any{}
	defaults := settings.Modal
	if defaults == nil {
		defaults = &config.ModalConfig{}
	}
	for name, node := range map[string]content.Node{"infoIcon": defaults.InfoIcon, "successIcon": defaults.SuccessIcon, "errorIcon": defaults.ErrorIcon, "warningIcon": defaults.WarningIcon} {
		if node.IsSet() {
			comp[name] = methodNode(node)
		}
	}
	mode := "hook"
	if p.static {
		mode = "static"
	}
	cv, e := methodValue(cfg)
	if e != nil {
		return empty, nil, e
	}
	cx, e := methodValue(map[string]any{"mode": mode, "prefixCls": prefix, "rootPrefixCls": settings.PrefixCls, "direction": settings.Direction, "locale": locale, "component": comp, "zIndexPopupBase": resolved.Token["zIndexPopupBase"]})
	if e != nil {
		return empty, nil, e
	}
	var plan struct{ Modal, Content, Buttons value.Value }
	if e = methodRun(ctx, "prepare", map[string]any{"config": cv, "context": cx}, &plan); e != nil {
		return empty, nil, e
	}
	props := clone(p.Props)
	if p.static {
		if inline, ok := props.GetContainer.(bool); ok && !inline {
			props.GetContainer = nil
		}
	}
	props.Open = option.Some(false)
	props.ConfirmLoading = false
	props.OnOk = event.Binding[event.DOMEvent]{}
	props.OnCancel = event.Binding[event.DOMEvent]{}
	props.AfterClose = event.Binding[struct{}]{}
	props.Footer = content.Null()
	props.FooterRender = nil
	props.Class = methodText(plan.Modal, "className")
	props.WrapClass = methodText(plan.Modal, "wrapClassName")
	props.Width = methodLookup(plan.Modal, "width")
	if z, e := methodLookup(plan.Modal, "zIndex").Float64(); e == nil {
		props.ZIndex = option.Some(z)
	}
	props.TransitionName = option.Some(methodText(plan.Modal, "transitionName"))
	props.MaskTransitionName = option.Some(methodText(plan.Modal, "maskTransitionName"))
	if props.Closable == nil {
		props.Closable = false
	}
	if !props.MaskClosable.IsSet() {
		props.MaskClosable = option.Some(false)
	}
	suffix := sha256.Sum256([]byte(source))
	modalID := MethodContentOwner(holder, p.Key) + "-" + hex.EncodeToString(suffix[:5]) + "-dialog"
	props.ID = modalID
	props.Ref = Ref{}
	props.Key = p.Key
	props.methodParent = &methodParentWire{owner: holder, key: *keyWire, cancelOverride: p.CancelButtonProps != nil && p.CancelButtonProps.OnClick.IsSet(), okLoadingOverride: p.OkButtonLoading != nil, cancelLoadingOverride: p.CancelButtonLoading != nil}
	var okCancel, hasTitle, hasIcon bool
	_ = methodLookup(plan.Content, "okCancel").Decode(&okCancel)
	_ = methodLookup(plan.Content, "hasTitle").Decode(&hasTitle)
	_ = methodLookup(plan.Content, "hasIcon").Decode(&hasIcon)
	icon := p.Icon
	if !icon.IsSet() {
		switch p.Type {
		case InfoType:
			icon = defaults.InfoIcon
		case SuccessType:
			icon = defaults.SuccessIcon
		case ErrorType:
			icon = defaults.ErrorIcon
		default:
			icon = defaults.WarningIcon
		}
		if !icon.IsSet() {
			name := map[MethodType]string{InfoType: "info-circle", SuccessType: "check-circle", ErrorType: "close-circle", WarningType: "exclamation-circle", ConfirmType: "exclamation-circle"}[p.Type]
			icon = content.View(icons.Builtin(name, nil))
		}
	}
	buttons := clone(p.Props)
	buttons.methodParent = props.methodParent
	buttons.ConfirmLoading = false
	buttons.ID = modalID
	buttons.Footer = p.Props.Footer
	buttons.FooterRender = p.Props.FooterRender
	buttons.OkText = methodTextNode(methodLookup(plan.Content, "okText"), p.OkText)
	buttons.CancelText = methodTextNode(methodLookup(plan.Content, "cancelText"), p.CancelText)
	if buttons.FooterRender == nil && !buttons.Footer.IsSet() {
		buttons.FooterRender = func(info FooterRenderInfo) content.Node {
			parts := []templ.Component{}
			if okCancel {
				parts = append(parts, info.CancelBtn())
			}
			parts = append(parts, info.OkBtn())
			return content.View(render.Group(parts...))
		}
	}
	props.Body = content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		bodyClass := methodText(plan.Content, "bodyClassName")
		if bodyClass == "" {
			bodyClass = prefix + "-confirm-body"
		}
		paragraph := []templ.Component{}
		if hasTitle {
			paragraph = append(paragraph, methodElement("span", templ.Attributes{"class": prefix + "-confirm-title"}, renderNode(modalID, "title", p.Title)))
		}
		paragraph = append(paragraph, methodElement("div", templ.Attributes{"class": prefix + "-confirm-content", "data-antgo-semantic-part": "body", "data-antgo-semantic-part-owner": modalID, "data-antgo-modal-baseclass": prefix + "-confirm-content"}, renderNode(modalID, "body", p.Content)))
		body := []templ.Component{}
		if hasIcon {
			body = append(body, renderNode(modalID, "icon", icon))
		}
		body = append(body, methodElement("div", templ.Attributes{"class": prefix + "-confirm-paragraph"}, render.Group(paragraph...)))
		all := []templ.Component{methodElement("div", templ.Attributes{"class": bodyClass}, render.Group(body...))}
		if p.Props.Footer.Kind() != "null" {
			f, _, e := footer(ctx, buttons, modalID)
			if e != nil {
				return e
			}
			all = append(all, methodElement("div", templ.Attributes{"class": prefix + "-confirm-btns"}, f))
		}
		return methodElement("div", templ.Attributes{"class": prefix + "-confirm-body-wrapper"}, render.Group(all...)).Render(ctx, w)
	}))
	hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
	if !resolved.Effective.ZeroRuntime.Or(false) && render.FragmentID(ctx) == "" {
		if e = scope.RegisterSharedStyle(modalstyles.ConfirmIDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), modalstyles.ConfirmCSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); e != nil {
			return empty, nil, e
		}
	}
	auto, e := computed.Decode(mustMethodJSON(methodLookup(plan.Content, "autoFocusButton")))
	if e != nil {
		return empty, nil, e
	}
	item := protocol.ModalServiceItem{Key: *keyWire, Type: string(p.Type), Source: source, ModalID: modalID, AutoFocusButton: auto}
	if item.OnOk, e = control.Event(ctx, p.OnOk); e != nil {
		return empty, nil, e
	}
	if item.OnCancel, e = control.Event(ctx, p.OnCancel); e != nil {
		return empty, nil, e
	}
	if item.AfterClose, e = control.Event(ctx, p.AfterClose); e != nil {
		return empty, nil, e
	}
	itemRaw, e := protocol.Marshal("ModalServiceItem", item)
	if e != nil {
		return empty, nil, e
	}
	dialog := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return New(props).Render(render.WithIDNamespace(ctx, modalID), w)
	})
	node := methodElement("template", templ.Attributes{"data-antgo-modal-service-source": source, "data-antgo-modal-service-item": string(itemRaw)}, methodElement("template", templ.Attributes{"data-antgo-modal-service-role": "modal"}, dialog))
	return item, node, nil
}
func methodTextNode(v value.Value, original content.Node) content.Node {
	if original.IsSet() {
		return original
	}
	if v.IsNull() {
		return content.Null()
	}
	var s string
	if v.Decode(&s) == nil {
		return content.Text(s)
	}
	var n float64
	if v.Decode(&n) == nil {
		return content.Number(n)
	}
	var b bool
	if v.Decode(&b) == nil {
		return content.Bool(b)
	}
	return content.Node{}
}
func mustMethodJSON(v value.Value) []byte { raw, _ := v.MarshalJSON(); return raw }
