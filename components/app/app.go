package app

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/appcontext"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/appstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"regexp"
	"slices"
	"strings"
)

var tagName = regexp.MustCompile(`^[a-zA-Z][a-zA-Z0-9-]*$`)

func validateComponent(raw any) error {
	switch v := raw.(type) {
	case nil:
		return nil
	case bool:
		if !v {
			return nil
		}
	case string:
		if !tagName.MatchString(v) {
			return fmt.Errorf("app: invalid Component tag")
		}
		if slices.Contains([]string{"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr", "script", "style", "textarea", "title"}, strings.ToLower(v)) {
			return fmt.Errorf("app: Component %q cannot contain App services and children", v)
		}
		return nil
	}
	return fmt.Errorf("app: Component requires a tag name or false")
}
func field(raw value.Value, name string) (value.Value, error) {
	v, _, e := raw.Lookup(name)
	return v, e
}
func wire(raw value.Value) (protocol.ComputedValue, error) {
	data, e := raw.MarshalJSON()
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	return computed.Decode(data)
}
func rootElement(tag string, attrs templ.Attributes, body templ.Component) templ.Component {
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
		if e := body.Render(ctx, w); e != nil {
			return e
		}
		_, e := io.WriteString(w, "</"+tag+">")
		return e
	})
}
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e == nil {
			scope.Require("app-static")
		}
		return e
	})
}
func New(props Props, children ...templ.Component) templ.Component {
	p := freezeSources(props)
	p.Style = maps.Clone(props.Style)
	nodes := slices.Clone(children)
	ownMessage, messageError := encodeMessage(p.Message)
	ownNotification, notificationError := encodeNotification(p.Notification)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if messageError != nil {
			return messageError
		}
		if notificationError != nil {
			return notificationError
		}
		if e := validateComponent(p.Component); e != nil {
			return e
		}
		ctx, actual := render.Children(ctx, nodes)
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("app: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, e := scope.InstanceID(ctx, stable, "app", p.Key)
		if e != nil {
			return e
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		resolved, e := config.Current(ctx)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "app", p.PrefixCls)
		if e != nil {
			return e
		}
		theme, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		defaults := settings.App
		if defaults == nil {
			defaults = &config.AppConfig{}
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		rawProps := map[string]protocol.ComputedValue{"message": ownMessage, "notification": ownNotification}
		for name, raw := range map[string]any{"prefixCls": p.PrefixCls, "className": p.Class, "rootClassName": p.RootClass} {
			node, e := encode(raw)
			if e != nil {
				return e
			}
			rawProps[name] = node
		}
		if p.Style != nil {
			node, e := encode(p.Style)
			if e != nil {
				return e
			}
			rawProps["style"] = node
		}
		if p.Component != nil {
			node, e := encode(p.Component)
			if e != nil {
				return e
			}
			rawProps["component"] = node
		}
		parentMessage, parentNotification := object(map[string]protocol.ComputedValue{}), object(map[string]protocol.ComputedValue{})
		if parent, ok := appcontext.Current(ctx); ok {
			if parentMessage, e = computed.Decode(parent.MessageConfig); e != nil {
				return e
			}
			if parentNotification, e = computed.Decode(parent.NotificationConfig); e != nil {
				return e
			}
		}
		cx := map[string]protocol.ComputedValue{}
		for name, raw := range map[string]any{"prefixCls": prefix, "direction": settings.Direction, "className": defaults.Class, "style": defaults.Style, "hashClass": hash, "cssVarClass": settings.CSSVar.Key} {
			node, e := encode(raw)
			if e != nil {
				return e
			}
			cx[name] = node
		}
		cx["appConfig"] = object(map[string]protocol.ComputedValue{"message": parentMessage, "notification": parentNotification})
		var plan value.Value
		if e = run(ctx, "prepare", map[string]any{"props": object(rawProps), "context": object(cx)}, &plan); e != nil {
			return e
		}
		merged, e := field(plan, "mergedConfig")
		if e != nil {
			return e
		}
		messageValue, e := field(merged, "message")
		if e != nil {
			return e
		}
		notificationValue, e := field(merged, "notification")
		if e != nil {
			return e
		}
		messageWire, e := wire(messageValue)
		if e != nil {
			return e
		}
		notificationWire, e := wire(notificationValue)
		if e != nil {
			return e
		}
		instance := NewRef(id).Instance()
		mh, e := messageHolder(messageWire, instance.Message, p.MessageSources)
		if e != nil {
			return e
		}
		nh, e := notificationHolder(notificationWire, instance.Notification, p.NotificationSources)
		if e != nil {
			return e
		}
		messageRaw, e := json.Marshal(messageWire)
		if e != nil {
			return e
		}
		notificationRaw, e := json.Marshal(notificationWire)
		if e != nil {
			return e
		}
		frame := appcontext.Frame{ID: id, Message: instance.Message.ID(), Notification: instance.Notification.ID(), Modal: instance.Modal.ID(), MessageConfig: messageRaw, NotificationConfig: notificationRaw}
		ctx, e = appcontext.With(ctx, frame)
		if e != nil {
			return e
		}
		holderNodes := []templ.Component{modal.NewHolder(modal.HolderProps{Ref: instance.Modal, Sources: p.ModalSources}), message.NewHolder(mh), notification.NewHolder(nh)}
		holderNodes = append(holderNodes, actual...)
		body := render.Group(holderNodes...)
		if !resolved.Effective.ZeroRuntime.Or(false) && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RegisterSharedStyle(appstyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls), appstyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls)); e != nil {
				return e
			}
		}
		consumer, e := configuration.TokenConsumer(ctx, "App")
		if e != nil {
			return e
		}
		scope.Require("app")
		var wrapped bool
		v, e := field(plan, "hasWrapper")
		if e != nil {
			return e
		}
		if e = v.Decode(&wrapped); e != nil {
			return e
		}
		if wrapped {
			v, e := field(plan, "component")
			if e != nil {
				return e
			}
			var tag string
			if e = v.Decode(&tag); e != nil {
				return e
			}
			rootProps, e := field(plan, "rootProps")
			if e != nil {
				return e
			}
			classes, e := field(rootProps, "className")
			if e != nil {
				return e
			}
			var className string
			if e = classes.Decode(&className); e != nil {
				return e
			}
			styleValue, e := field(rootProps, "style")
			if e != nil {
				return e
			}
			var style semantic.Style
			if e = styleValue.Decode(&style); e != nil {
				return e
			}
			orderValue, e := field(plan, "styleOrder")
			if e != nil {
				return e
			}
			var order []string
			if e = orderValue.Decode(&order); e != nil {
				return e
			}
			state := protocol.SemanticState{Key: "app", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{{Part: "root", Properties: style, Order: order}}}
			css, e := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{state}, 8)
			if e != nil {
				return e
			}
			if css != "" {
				if e = scope.RegisterStyle(semanticstyles.ID(id), id, css); e != nil {
					return e
				}
			}
			styleConfig, e := protocol.Marshal("AppConfig", protocol.AppConfig{HashClass: hash, RootPrefix: settings.PrefixCls, ZeroRuntime: resolved.Effective.ZeroRuntime.Or(false)})
			if e != nil {
				return e
			}
			attrs := templ.Attributes{"id": id, "class": className, "data-antgo-component": "app", "data-antgo-props": string(styleConfig), "data-antgo-app-style": "", "data-antgo-prefix": prefix, "data-antgo-theme": theme, "data-antgo-css-var": settings.CSSVar.Key, "data-antgo-semantic-owner": id, "data-antgo-semantic-state": "app", "data-antgo-state-key": render.StateKey(stable, p.Key)}
			if consumer {
				attrs["data-antgo-token-consumer"] = "App"
			}
			body = rootElement(tag, attrs, body)
		} else if consumer {
			child := body
			body = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				if e := configuration.TokenConsumerComment(ctx, w, "App"); e != nil {
					return e
				}
				return child.Render(ctx, w)
			})
		}
		warnings, e := field(plan, "warnings")
		if e != nil {
			return e
		}
		var messages []string
		if e = warnings.Decode(&messages); e != nil {
			return e
		}
		for _, warning := range messages {
			devwarning.Add(ctx, "App", "usage", warning, true)
		}
		var output bytes.Buffer
		if e = body.Render(ctx, &output); e != nil {
			return e
		}
		annotated, e := appcontext.Annotate(output.Bytes(), frame)
		if e != nil {
			return e
		}
		_, e = w.Write(annotated)
		return e
	})
}
