package tour

import (
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"

	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/tourstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"math"
	"strconv"
	"strings"
)

type panelView struct {
	Owner, Prefix, CloseLabel                                 string
	Index, Total                                              int
	S                                                         Step
	Sem                                                       protocol.SemanticState
	Closable                                                  bool
	CloseAttrs                                                templ.Attributes
	Shared                                                    map[string]string
	Title, Description, Cover, CloseIcon, Indicators, Actions templ.Component
}
type sourceView struct {
	Source string
	Panel  templ.Component
}
type view struct {
	ID, Prefix, Theme, CSSVar, StateKey, Config string
	Consumer                                    bool
	Sources                                     []sourceView
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("tour-static")
		}
		return e
	})
}
func New(props Props) templ.Component {
	frozen := clone(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		p := clone(frozen)
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		id, e := scope.InstanceID(ctx, p.ID, "tour", p.Key)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "tour", p.PrefixCls)
		if e != nil {
			return e
		}
		theme, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		if p.Type != "" && p.Type != Default && p.Type != Primary {
			return fmt.Errorf("tour: invalid Type")
		}
		if p.Keyboard.IsNull() || p.ZIndex.IsNull() {
			return fmt.Errorf("tour: null option")
		}
		current, currentControlled, currentBinding, e := resolveValue(ctx, p.Current, p.DefaultCurrent, p.BindCurrent, 0)
		if e != nil {
			return e
		}
		open, openControlled, openBinding, e := resolveValue(ctx, p.Open, p.DefaultOpen, p.BindOpen, true)
		if e != nil {
			return e
		}
		d := settings.Tour
		if d == nil {
			d = &config.TourConfig{}
		}
		resolved, e := config.Current(ctx)
		if e != nil {
			return e
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		consumer, e := configuration.TokenConsumer(ctx, "Tour")
		if e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RegisterSharedStyle(tourstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), tourstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); e != nil {
				return e
			}
		}
		g, e := gapOptions(ctx, p.Gap)
		if e != nil {
			return e
		}
		container, fallback, inline := "", settings.PopupContainer, false
		switch c := p.PopupContainer.(type) {
		case nil:
			container = ""
			fallback = settings.PopupContainer
		case string:
			container = c
		case bool:
			if c {
				return fmt.Errorf("tour: PopupContainer bool must be false")
			}
			inline = true
		default:
			return fmt.Errorf("tour: PopupContainer requires selector or false")
		}
		global, e := semantics(ctx, p, d, current)
		if e != nil {
			return e
		}
		wire := map[string]any{"current": current, "currentControlled": currentControlled, "openControlled": openControlled, "steps": []any{}, "keyboard": p.Keyboard.Or(true), "disabledInteraction": p.DisabledInteraction, "gap": g, "inline": inline, "container": container, "containerFallback": fallback, "callerClass": strings.TrimSpace(templ.Classes(p.RootClass, d.Class).String()), "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "rtl": settings.Direction == config.RTL, "maskSemantics": global}
		if p.Open.IsSet() || p.DefaultOpen.IsSet() || p.BindOpen.IsSet() {
			wire["open"] = open
		}
		if p.Open.IsSet() || p.BindOpen.IsSet() {
			wire["rawOpen"] = open
		}
		if currentBinding != nil {
			wire["currentBinding"] = currentBinding
		}
		if openBinding != nil {
			wire["openBinding"] = openBinding
		}
		if z, ok := p.ZIndex.Get(); ok {
			if math.IsNaN(z) || math.IsInf(z, 0) {
				return fmt.Errorf("tour: nonfinite ZIndex")
			}
			wire["zIndex"] = z
		}
		change, e := control.Event(ctx, p.OnChange)
		if e != nil {
			return e
		}
		if change != nil {
			wire["onChange"] = change
		}
		closeBinding, e := control.Event(ctx, p.OnClose)
		if e != nil {
			return e
		}
		if closeBinding != nil {
			wire["onClose"] = closeBinding
		}
		finish, e := control.Event(ctx, p.OnFinish)
		if e != nil {
			return e
		}
		if finish != nil {
			wire["onFinish"] = finish
		}
		sources := []sourceView{}
		steps := []any{}
		seen := map[string]bool{}
		slots := sharedSlots{}
		closeLabel, e := settings.Locale.Text("global", "close")
		if e != nil {
			return e
		}
		for i, s := range p.Steps {
			if s.Type != "" && s.Type != Default && s.Type != Primary {
				return fmt.Errorf("tour: invalid step Type")
			}
			k := s.Key.Canonical()
			if k == "" {
				k = "step:" + strconv.Itoa(i)
			}
			if seen[k] {
				return fmt.Errorf("tour: duplicate Step.Key")
			}
			seen[k] = true
			plan, icon, e := rules(ctx, p, s, d)
			if e != nil {
				return e
			}
			global, e := semantics(ctx, p, d, i)
			if e != nil {
				return e
			}
			panel, e := panelSemantics(global, s)
			if e != nil {
				return e
			}
			if p.Class != "" {
				global.ClassNames = semanticstyles.MergeClasses(global.ClassNames, semantic.ClassNames{"root": p.Class})
			}
			primary := s.Type == Primary || s.Type == "" && p.Type == Primary
			source := "step-" + strconv.Itoa(i)
			maskStyle := semantic.Style{}
			if m, ok := plan["maskProperties"].(map[string]any); ok {
				for k, v := range m {
					maskStyle[k] = fmt.Sprint(v)
				}
			}
			scrollWire := map[string]any{}
			switch v := plan["scroll"].(type) {
			case bool:
				scrollWire["boolean"] = v
			case map[string]any:
				scrollWire = v
			}
			stepWire := map[string]any{"key": k, "source": source, "target": s.Target.ID, "placement": plan["placement"], "arrow": plan["arrow"], "pointAtCenter": plan["pointAtCenter"], "mask": plan["mask"], "maskColor": plan["maskColor"], "maskStyle": semanticstyles.OrderedStyle("mask", maskStyle), "scroll": scrollWire, "closable": plan["closable"], "primary": primary, "callerClass": s.Class, "popupStyle": semanticstyles.OrderedStyle("root", s.Style), "semantics": panel, "maskSemantics": global}
			for _, b := range []struct {
				name    string
				binding func() (*protocol.Binding, error)
			}{{"onClose", func() (*protocol.Binding, error) { return control.Event(ctx, s.OnClose) }}, {"onPrev", func() (*protocol.Binding, error) { return control.Event(ctx, s.OnPrev) }}, {"onNext", func() (*protocol.Binding, error) { return control.Event(ctx, s.OnNext) }}, {"onFinish", func() (*protocol.Binding, error) { return control.Event(ctx, s.OnFinish) }}} {
				v, e := b.binding()
				if e != nil {
					return e
				}
				if v != nil {
					stepWire[b.name] = v
				}
			}
			closeAttrs := templ.Attributes{}
			if m, ok := plan["closeAttrs"].(map[string]any); ok {
				for k, v := range m {
					if strings.HasPrefix(k, "aria-") || strings.HasPrefix(k, "data-") || k == "role" {
						closeAttrs[k] = v
					}
				}
			}
			if !icon.Truthy() {
				icon = content.View(icons.Builtin("close", templ.Attributes{"class": prefix + "-close-icon"}))
			}
			shared := map[string]string{}
			part := func(name string, n content.Node) templ.Component {
				return slots.part(Role{id, i, name}, n, shared)
			}
			indicators := templ.Component(defaultIndicators(id, prefix, i, len(p.Steps), panel))
			if p.IndicatorsRender != nil {
				indicators = part("indicators", p.IndicatorsRender(i, len(p.Steps)))
			}
			actions, e := prepareActions(ctx, id, prefix, i, len(p.Steps), primary, s, settings.Locale)
			if e != nil {
				return e
			}
			if p.ActionsRender != nil {
				origin := actions
				actions = templ.ComponentFunc(func(actionCtx context.Context, w io.Writer) error {
					count := 0
					once := templ.ComponentFunc(func(c context.Context, w io.Writer) error {
						count++
						if count > 1 {
							return fmt.Errorf("tour: ActionsRender origin consumed more than once")
						}
						return origin.Render(c, w)
					})
					result := p.ActionsRender(once, ActionInfo{i, len(p.Steps)})
					if result == nil {
						return fmt.Errorf("tour: ActionsRender returned nil")
					}
					return result.Render(actionCtx, w)
				})
			}
			v := panelView{Shared: shared, Owner: id, Prefix: prefix, CloseLabel: closeLabel, Index: i, Total: len(p.Steps), S: s, Sem: panel, Closable: plan["closable"] == true, CloseAttrs: closeAttrs, Title: part("title", s.Title), Description: part("description", s.Description), Cover: part("cover", s.Cover), CloseIcon: part("close", icon), Indicators: indicators, Actions: withRole(Role{id, i, "actions"}, actions)}
			var b bytes.Buffer
			done := scope.DeferStyles()
			e = panelTemplate(v).Render(control.WithoutField(ctx), &b)
			done()
			if e != nil {
				return e
			}
			sources = append(sources, sourceView{source, templ.Raw(b.String())})
			steps = append(steps, stepWire)
		}
		wire["steps"] = steps
		raw, e := json.Marshal(wire)
		if e != nil {
			return e
		}
		c, e := protocol.Decode[protocol.TourConfig]("TourConfig", raw)
		if e != nil {
			return e
		}
		encoded, e := protocol.Marshal("TourConfig", c)
		if e != nil {
			return e
		}
		var css struct{ CSS string }
		if e = run(ctx, "prepareStyle", map[string]any{"id": id, "config": c}, &css); e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id), id, css.CSS); e != nil {
			return e
		}
		scope.Require("tour")
		return declaration(view{id, prefix, theme, settings.CSSVar.Key, render.StateKey(p.ID, p.Key), string(encoded), consumer, sources}).Render(ctx, w)
	})
}
func withRole(r Role, child templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return child.Render(context.WithValue(ctx, roleKey{}, r), w)
	})
}

func (v view) consumerAttrs() templ.Attributes {
	if v.Consumer {
		return templ.Attributes{"data-antgo-token-consumer": "Tour"}
	}
	return templ.Attributes{}
}
func (v panelView) partAttrs(part string) templ.Attributes {
	attrs := templ.Attributes{"class": strings.TrimSpace(templ.Classes(v.Prefix+"-"+part, v.Sem.ClassNames[part]).String()), "data-antgo-tour-part": part, "data-antgo-tour-part-owner": v.Owner}
	if slot, ok := v.Shared[part]; ok {
		attrs["data-antgo-tour-shared"] = slot
	}
	return attrs
}
func (v panelView) closeAttrs() templ.Attributes {
	a := v.partAttrs("close")
	a["type"] = "button"
	a["aria-label"] = v.CloseLabel
	a["data-antgo-tour-action"] = "close"
	a["data-antgo-tour-action-owner"] = v.Owner
	for k, x := range v.CloseAttrs {
		a[k] = x
	}
	return a
}
