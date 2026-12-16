// Package backtop 提供固定 Ant Design 6.6.7 的旧版返回顶部组件。
package backtop

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/backtopstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"math"
	"reflect"
	"slices"
	"strings"
)

type Click = event.DOMEvent
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Style                           semantic.Style
	VisibilityHeight, Duration      option.Value[float64]
	// Target未指定时使用组件的ownerDocument；显式目标沿container.Ref声明解析。
	Target  container.Ref
	Child   content.Node
	OnClick event.Binding[Click]
}
type view struct {
	ID, Prefix, Theme, StateKey, CSSVar, Hash, Class, Caller, Config, SourceID string
	Attrs                                                                      templ.Attributes
	Visible, DurationSet, Consumer, Vars                                       bool
	Duration                                                                   string
	Child                                                                      templ.Component
}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	return p
}
func validate(p Props) error {
	for _, entry := range []struct {
		name  string
		value option.Value[float64]
	}{{"VisibilityHeight", p.VisibilityHeight}, {"Duration", p.Duration}} {
		if entry.value.IsNull() {
			return fmt.Errorf("backtop: %s cannot be null", entry.name)
		}
		if number, ok := entry.value.Get(); ok && (math.IsNaN(number) || math.IsInf(number, 0) || math.Abs(number) > 9007199254740991) {
			return fmt.Errorf("backtop: %s must be finite and safe", entry.name)
		}
	}
	if err := p.Target.Validate(); err != nil {
		return err
	}
	if err := p.Child.Validate(); err != nil {
		return err
	}
	return render.Attributes(p.Attrs, "id", "class", "style", "duration")
}

func hasChild(node templ.Component) bool {
	if node == nil {
		return false
	}
	value := reflect.ValueOf(node)
	if (value.Kind() == reflect.Func || value.Kind() == reflect.Pointer) && value.IsNil() {
		return false
	}
	return !(value.Kind() == reflect.Func && value.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer())
}

// New只执行一次实际child来源。隐藏内容在有限来源中准备，显示时移动原节点。
func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := cloneProps(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		if err := validate(p); err != nil {
			return err
		}
		ctx, actual := render.Children(ctx, nodes)
		node := p.Child
		if !node.IsSet() && slices.ContainsFunc(actual, hasChild) {
			node = content.View(render.Group(actual...))
		}
		if !node.Truthy() {
			node = content.View(defaultChild())
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		consumer, err := configuration.TokenConsumer(ctx, "BackTop")
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "back-top", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("backtop: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, p.ID, "backtop", p.Key)
		if err != nil {
			return err
		}
		sourceID, err := scope.InstanceID(ctx, id+"-source", "backtop-source", key.Value{})
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = backtopstyles.Register(scope.RegisterSharedStyle, prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls, themeID, resolved.Token); err != nil {
				return err
			}
		}
		state := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", p.Style)}}
		if err = semanticstyles.Validate([]protocol.SemanticState{state}, "root"); err != nil {
			return err
		}
		target, err := configuration.EncodeScrollTarget(p.Target)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		click, err := control.Event(ctx, p.OnClick)
		if err != nil {
			return err
		}
		visible := p.VisibilityHeight.Or(400) == 0
		descriptor := &childContext{Owner: id, Prefix: prefix}
		var body bytes.Buffer
		err = func() error {
			if !visible {
				defer scope.DeferStyles()()
			}
			return contents.Render(node, nil).Render(context.WithValue(ctx, childKey{}, descriptor), &body)
		}()
		if err != nil {
			return err
		}
		if descriptor.Roots > 1 {
			return fmt.Errorf("backtop: Child renderer must declare one native root")
		}
		state.Styles = append(state.Styles, descriptor.Styles...)
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{state}, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		warnings := append([]protocol.DevWarning{}, devwarning.Add(ctx, "BackTop", "deprecated", "`BackTop` is deprecated. Please use `FloatButton.BackTop` instead.", false)...)
		wire := protocol.BackTopConfig{VisibilityHeight: p.VisibilityHeight.Or(400), Duration: p.Duration.Or(450), Target: target, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: zero, ChildRef: descriptor.Roots == 1, Events: events, OnClick: click, Semantics: []protocol.SemanticState{state}, Warnings: warnings}
		encoded, err := protocol.Marshal("BackTopConfig", wire)
		if err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		caller := templ.Classes(p.Class, p.RootClass).String()
		// 固定上游未自动带上组件变量类，仅调用者显式添加时启用这些变量。
		vars := slices.Contains(strings.Fields(caller), prefix+"-css-var")
		v := view{ID: id, Prefix: prefix, Theme: themeID, StateKey: render.StateKey(p.ID, p.Key), CSSVar: settings.CSSVar.Key, Hash: hash, Class: templ.Classes(prefix, templ.KV(prefix+"-rtl", settings.Direction == config.RTL), caller).String(), Caller: caller, Config: string(encoded), SourceID: sourceID, Attrs: attrs, Visible: visible, DurationSet: p.Duration.IsSet(), Duration: themeengine.NumberString(p.Duration.Or(450)), Consumer: consumer, Vars: vars, Child: templ.Raw(body.String())}
		scope.Require("backtop")
		return template(v).Render(ctx, w)
	})
}

// Styles加载zeroRuntime模式的静态BackTop样式。
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("backtop-static")
		return nil
	})
}
