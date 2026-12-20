// Package qrcode draws on a browser canvas by default and supports server-rendered SVG.
package qrcode

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/qrcodeeval"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/qrcodestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"strings"

	"github.com/a-h/templ"
)

type Type string

const (
	// Canvas 使用浏览器画布，是默认输出格式。
	Canvas Type = "canvas"
	// SVG 输出内联矢量图，支持浏览器和服务端渲染。
	SVG Type = "svg"
)

// RenderMode selects where the initial QR code is encoded.
type RenderMode = rendering.Mode

const (
	Auto    = rendering.Auto
	Browser = rendering.Browser
	Server  = rendering.Server
)

type ErrorLevel string

const (
	L ErrorLevel = "L"
	M ErrorLevel = "M"
	Q ErrorLevel = "Q"
	H ErrorLevel = "H"
)

type Status string

const (
	Active  Status = "active"
	Expired Status = "expired"
	Loading Status = "loading"
	Scanned Status = "scanned"
)

type IconSize struct{ Width, Height float64 }
type Locale struct{ Expired, Refresh, Scanned string }
type Refresh struct{}
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type StatusRenderInfo struct {
	Status    Status
	Locale    Locale
	OnRefresh event.Binding[Refresh]
	// RefreshAttrs marks a real templ or element.HTML click target; no wrapper is required.
	RefreshAttrs templ.Attributes
}

// RefreshButton connects the existing Button controller to this QRCode's no-argument refresh event.
func (info StatusRenderInfo) RefreshButton(props button.Props, children ...templ.Component) templ.Component {
	node := button.New(props, children...)
	if !info.OnRefresh.IsSet() {
		return node
	}
	attrs := maps.Clone(info.RefreshAttrs)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return node.Render(buttonfamily.With(ctx, buttonfamily.Frame{Component: "button", Attributes: attrs}), w)
	})
}

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	// Value accepts a string or []string. An empty string omits the element; an empty list encodes an empty payload.
	Value                any
	Bind                 state.Binding[string]
	BindSize             state.Binding[float64]
	BindErrorLevel       state.Binding[string]
	IconSizeRatio        option.Value[float64]
	Type                 Type
	RenderMode           RenderMode
	Size, MarginSize     option.Value[float64]
	Icon                 string
	IconSize             any
	Color, BgColor       option.Value[string]
	ErrorLevel           ErrorLevel
	BoostLevel, Bordered option.Value[bool]
	Status               Status
	OnRefresh            event.Binding[Refresh]
	StatusRender         func(StatusRenderInfo) content.Node
	ClassNames           semantic.ClassNames
	Styles               semantic.Styles
	Style                semantic.Style
	ResolveSemantic      semantic.Resolver
}

var parts = []string{"root", "cover"}
var renderedParts = []string{"root", "cover", "code", "image"}

// Styles loads structural rules explicitly when zeroRuntime is enabled.
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("qrcode-static")
		return nil
	})
}

type view struct {
	Props                                                                                         Props
	ID, StateKey, Prefix, Theme, CSSVar, Hash, Class, CallerClass, Config, Foreground, Background string
	Attrs, CodeAttrs                                                                              templ.Attributes
	State                                                                                         protocol.SemanticState
	Plan                                                                                          protocol.QRCodePlan
	Status                                                                                        templ.Component
}

func New(props Props, _ ...templ.Component) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		var wire protocol.QRCodeConfig
		if err := resolveBindings(ctx, &p, &wire); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		policy := render.PreferBrowser
		if p.Type == Canvas {
			policy = render.BrowserOnly
		}
		p.RenderMode, err = render.ResolveMode(p.RenderMode, settings.RenderMode, policy)
		if err != nil {
			return fmt.Errorf("qrcode: %w", err)
		}
		if p.Type == "" {
			p.Type = Canvas
			if p.RenderMode == Server {
				p.Type = SVG
			}
		}
		if p.ErrorLevel == "" {
			p.ErrorLevel = M
		}
		if p.Status == "" {
			p.Status = Active
		}
		value, present, err := validate(p)
		if err != nil {
			return err
		}
		defaults := settings.QRCode
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		prefix, err := config.Prefix(ctx, "qrcode", p.PrefixCls)
		if err != nil {
			return err
		}
		resolved, err := configuration.CurrentStyle(ctx)
		if err != nil {
			return err
		}
		hash := resolved.Hash
		zero := resolved.ZeroRuntime
		if p.BgColor.IsNull() {
			return fmt.Errorf("qrcode: BgColor cannot be null")
		}
		p.BgColor = option.Some(p.BgColor.Or("transparent"))
		p.Size = option.Some(p.Size.Or(160))
		p.Bordered = option.Some(p.Bordered.Or(true))
		bound := p.Bind.IsSet() || p.BindSize.IsSet() || p.BindErrorLevel.IsSet()
		if bound && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("qrcode: local bindings cannot execute Go semantic callbacks")
		}
		semanticProps := cloneProps(p)
		state, err := semanticState(ctx, p, semanticProps, defaults)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RequireSharedStyle(qrcodestyles.ID(prefix, hash, settings.CSSVar.Prefix), func() string { return qrcodestyles.CSS(prefix, hash, settings.CSSVar.Prefix) }); err != nil {
				return err
			}
		}
		scope.Require("qrcode")
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warnings := []protocol.DevWarning{}
		if !present && !p.Bind.IsSet() {
			warnings = append(warnings, devwarning.Add(ctx, "QRCode", "usage", "need to receive `value` props", strict)...)
		}
		if p.Icon != "" && p.ErrorLevel == L {
			warnings = append(warnings, devwarning.Add(ctx, "QRCode", "usage", "ErrorLevel `L` is not recommended to be used with `icon`, for scanning result would be affected by low level.", strict)...)
		}
		if !present && !p.Bind.IsSet() {
			return nil
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("qrcode: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, p.ID, "qrcode", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		width, height, err := iconDimensions(p.IconSize)
		if err != nil {
			return err
		}
		input := protocol.QRCodePlanInput{Value: value, Size: p.Size.Or(160), Level: string(p.ErrorLevel), MarginSize: number(p.MarginSize), BoostLevel: boolean(p.BoostLevel), Icon: p.Icon != "", IconWidth: width, IconHeight: height}
		var plan protocol.QRCodePlan
		if p.RenderMode == Server {
			plan, err = qrcodeeval.Plan(ctx, input)
			if err != nil {
				return err
			}
		}
		foreground, ok := p.Color.Get()
		if !ok {
			foreground, ok = resolved.Token["colorText"].(string)
			if !ok {
				return fmt.Errorf("qrcode: missing theme colorText")
			}
		}
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{state}, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		refresh, err := control.Event(ctx, p.OnRefresh)
		if err != nil {
			return err
		}
		wire.Input, wire.Type, wire.Status = input, string(p.Type), string(p.Status)
		mode := string(p.RenderMode)
		wire.RenderMode = &mode
		wire.Icon, wire.Color, wire.BgColor = p.Icon, text(p.Color), p.BgColor.Or("transparent")
		wire.Semantics, wire.HashClass, wire.ZeroRuntime = []protocol.SemanticState{state}, hash, zero
		wire.Events, wire.Warnings, wire.OnRefresh = events, warnings, refresh
		encoded, err := protocol.Marshal("QRCodeConfig", wire)
		if err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["data-antgo-render-mode"] = string(p.RenderMode)
		if !present && p.Bind.IsSet() {
			attrs["hidden"] = true
		}
		codeAttrs := templ.Attributes{"role": "img"}
		if p.RenderMode == Server {
			codeAttrs["viewBox"] = "0 0 " + numeral(plan.NumCells) + " " + numeral(plan.NumCells)
		}
		for name, value := range attrs {
			if name == "role" || strings.HasPrefix(name, "aria-") {
				codeAttrs[name] = value
				delete(attrs, name)
			}
		}
		caller := templ.Classes(prefix, p.Class, p.RootClass, defaults.Class, templ.KV(prefix+"-borderless", !p.Bordered.Or(true)), state.ClassNames["root"]).String()
		var status templ.Component = templ.NopComponent
		if p.Status != Active {
			messages := Locale{}
			messages.Expired, err = settings.Locale.Text("QRCode", "expired")
			if err != nil {
				return err
			}
			messages.Refresh, err = settings.Locale.Text("QRCode", "refresh")
			if err != nil {
				return err
			}
			messages.Scanned, err = settings.Locale.Text("QRCode", "scanned")
			if err != nil {
				return err
			}
			info := StatusRenderInfo{Status: p.Status, Locale: messages, OnRefresh: p.OnRefresh, RefreshAttrs: templ.Attributes{}}
			if p.OnRefresh.IsSet() {
				info.RefreshAttrs["data-antgo-qrcode-refresh"] = id
			}
			if p.StatusRender != nil {
				node := p.StatusRender(info)
				if err = node.Validate(); err != nil {
					return err
				}
				status = contents.Render(node, nil)
			} else {
				status = defaultStatus(prefix, info)
			}
		}
		return template(view{Props: p, ID: id, StateKey: render.StateKey(p.ID, p.Key), Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Class: caller, CallerClass: templ.Classes(p.Class, p.RootClass, defaults.Class).String(), Config: string(encoded), Foreground: foreground, Background: p.BgColor.Or("transparent"), Attrs: attrs, CodeAttrs: codeAttrs, State: state, Plan: plan, Status: status}).Render(ctx, w)
	})
}
func defaultStatus(prefix string, info StatusRenderInfo) templ.Component {
	switch info.Status {
	case Loading:
		return spin.New(spin.Props{})
	case Scanned:
		return message(prefix+"-scanned", info.Locale.Scanned)
	case Expired:
		nodes := []templ.Component{message(prefix+"-expired", info.Locale.Expired)}
		if info.OnRefresh.IsSet() {
			nodes = append(nodes, info.RefreshButton(button.Props{Type: button.Link, Icon: icons.Builtin("reload", nil)}, contents.Render(content.Text(info.Locale.Refresh), nil)))
		}
		return render.Group(nodes...)
	}
	return templ.NopComponent
}
func number(p option.Value[float64]) *float64 {
	if value, ok := p.Get(); ok {
		return &value
	}
	return nil
}
func boolean(p option.Value[bool]) *bool {
	if value, ok := p.Get(); ok {
		return &value
	}
	return nil
}
func text(p option.Value[string]) *string {
	if value, ok := p.Get(); ok {
		return &value
	}
	return nil
}
func numeral(value float64) string { return themeengine.NumberString(value) }
func rawValue(value any) (json.RawMessage, bool, error) {
	switch value := value.(type) {
	case nil:
		return json.RawMessage("null"), false, nil
	case string:
		encoded, err := json.Marshal(value)
		return encoded, value != "", err
	case []string:
		encoded, err := json.Marshal(append([]string{}, value...))
		return encoded, true, err
	default:
		return nil, false, fmt.Errorf("qrcode: Value requires string or []string")
	}
}

func source[T any](ctx context.Context, b state.Binding[T]) (*protocol.ValueBinding, T, error) {
	raw, value, err := b.Source(ctx)
	if err != nil {
		return nil, value, err
	}
	binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return nil, value, err
	}
	switch any(value).(type) {
	case float64:
		err = control.ValidateNumberBinding(ctx, &binding, "qrcode")
	case string:
		err = control.ValidateStringBinding(ctx, &binding, "qrcode")
	}
	return &binding, value, err
}
func resolveBindings(ctx context.Context, p *Props, wire *protocol.QRCodeConfig) error {
	if p.Bind.IsSet() {
		if p.Value != nil {
			return fmt.Errorf("qrcode: Value and Bind are mutually exclusive")
		}
		b, value, err := source(ctx, p.Bind)
		if err != nil {
			return err
		}
		wire.Binding, p.Value = b, value
	}
	if p.BindSize.IsSet() {
		if p.Size.IsSet() {
			return fmt.Errorf("qrcode: Size and BindSize are mutually exclusive")
		}
		b, size, err := source(ctx, p.BindSize)
		if err != nil {
			return err
		}
		if !finite(size) || size <= 0 {
			return fmt.Errorf("qrcode: bound size requires a positive finite number")
		}
		wire.SizeBinding, p.Size = b, option.Some(size)
	}
	if p.BindErrorLevel.IsSet() {
		if p.ErrorLevel != "" {
			return fmt.Errorf("qrcode: ErrorLevel and BindErrorLevel are mutually exclusive")
		}
		b, level, err := source(ctx, p.BindErrorLevel)
		if err != nil {
			return err
		}
		if level == "" {
			return fmt.Errorf("qrcode: bound error level must be L, M, Q or H")
		}
		wire.LevelBinding, p.ErrorLevel = b, ErrorLevel(level)
	}
	if p.IconSizeRatio.IsSet() {
		ratio, ok := p.IconSizeRatio.Get()
		if !ok || !finite(ratio) || ratio <= 0 || ratio > 1 || p.IconSize != nil {
			return fmt.Errorf("qrcode: IconSizeRatio requires a value in (0,1] and conflicts with IconSize")
		}
		wire.IconRatio = &ratio
		p.IconSize = ratio * p.Size.Or(160)
	}
	return nil
}
