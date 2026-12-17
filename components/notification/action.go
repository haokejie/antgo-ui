package notification

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
)

const StaticHolderID = "antgo-notification-global"

func registerGlobal(ctx context.Context) error {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	scope.RequireRootContent("notification", NewHolder(HolderProps{ID: StaticHolderID}))
	return nil
}

type noticeAction struct {
	ref          Ref
	args         Args
	kind, source string
	keys         []key.Value
	static       bool
	sourceMode   bool
}

func (r Ref) Open(p Args) event.Action {
	return noticeAction{ref: r, args: cloneArgs(p), kind: "notification.open"}
}
func (r Ref) Success(p Args) event.Action { p.Type = SuccessType; return r.Open(p) }
func (r Ref) Info(p Args) event.Action    { p.Type = InfoType; return r.Open(p) }
func (r Ref) Warning(p Args) event.Action { p.Type = WarningType; return r.Open(p) }
func (r Ref) Error(p Args) event.Action   { p.Type = ErrorType; return r.Open(p) }
func (r Ref) OpenSource(k key.Value) event.Action {
	return noticeAction{ref: r, kind: "notification.open", source: k.Canonical(), sourceMode: true}
}
func (r Ref) Destroy(keys ...key.Value) event.Action {
	return noticeAction{ref: r, kind: "notification.destroy", keys: append([]key.Value{}, keys...)}
}

func Open(p Args) event.Action {
	return noticeAction{args: cloneArgs(p), kind: "notification.open", static: true}
}
func Success(p Args) event.Action { p.Type = SuccessType; return Open(p) }
func Info(p Args) event.Action    { p.Type = InfoType; return Open(p) }
func Warning(p Args) event.Action { p.Type = WarningType; return Open(p) }
func Error(p Args) event.Action   { p.Type = ErrorType; return Open(p) }
func Destroy(keys ...key.Value) event.Action {
	return noticeAction{kind: "notification.destroy", keys: append([]key.Value{}, keys...), static: true}
}

func (a noticeAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if !a.static && a.ref.ID() == "" {
		return nil, fmt.Errorf("notification: zero Ref")
	}
	if a.static {
		if err := registerGlobal(ctx); err != nil {
			return nil, err
		}
	}
	data := map[string]any{}
	switch a.kind {
	case "notification.open":
		if a.sourceMode {
			if a.source == "" {
				return nil, fmt.Errorf("notification: OpenSource requires a set key")
			}
			data["source"] = a.source
		} else {
			p, _, err := prepareArgs(ctx, a.args, HolderProps{}, &config.NotificationConfig{}, false)
			if err != nil {
				return nil, err
			}
			if a.args.Closable == nil && !a.args.CloseIcon.IsSet() {
				delete(p, "closable")
				delete(p, "closeAttrs")
			}
			data["args"] = p
		}
	case "notification.destroy":
		if len(a.keys) > 1 {
			return nil, fmt.Errorf("notification: Destroy accepts at most one key")
		}
		if len(a.keys) == 1 {
			v, err := keyWire(a.keys[0])
			if err != nil {
				return nil, err
			}
			if v == nil {
				return nil, fmt.Errorf("notification: Destroy requires a set key")
			}
			data["key"] = v
		}
	}
	target := a.ref.ID()
	if a.static {
		target = StaticHolderID
	}
	return event.NewCommand(a.kind, target, data).JSON(ctx)
}

type configAction struct{ props HolderProps }

// Config 声明 App 根静态 Holder 的默认配置，不保存 Go 全局可变状态。
func Config(p HolderProps) event.Action { return configAction{cloneHolder(p)} }
func (a configAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if err := registerGlobal(ctx); err != nil {
		return nil, err
	}
	p := a.props
	if p.BindStack.IsSet() || p.BindThreshold.IsSet() {
		return nil, fmt.Errorf("notification: stack bindings require a Holder")
	}
	out := map[string]any{}
	if p.Ref.ID() != "" || p.ID != "" || len(p.Sources) > 0 || p.Stack != nil || len(p.ClassNames) > 0 || len(p.Styles) > 0 || p.ResolveSemantic != nil {
		return nil, fmt.Errorf("notification: static Config accepts global notification options only")
	}
	for name, v := range map[string]option.Value[float64]{"top": p.Top, "bottom": p.Bottom, "maxCount": p.MaxCount} {
		n, err := optionalNumber(v, name)
		if err != nil {
			return nil, err
		}
		if n != nil {
			out[name] = n
		}
	}
	d, err := duration(p.Duration, false)
	if err != nil {
		return nil, err
	}
	if d != nil {
		out["duration"] = d
	}
	if p.Placement != "" {
		if _, err = placement(p.Placement); err != nil {
			return nil, err
		}
		out["placement"] = p.Placement
	}
	for name, v := range map[string]option.Value[bool]{"showProgress": p.ShowProgress, "pauseOnHover": p.PauseOnHover, "rtl": p.RTL} {
		if v.IsNull() {
			return nil, fmt.Errorf("notification: %s cannot be null", name)
		}
		if b, ok := v.Get(); ok {
			out[name] = b
		}
	}
	if p.PrefixCls != "" {
		out["prefix"] = p.PrefixCls
	}
	if p.GetContainer != nil {
		v, e := target(p.GetContainer, "")
		if e != nil {
			return nil, e
		}
		out["container"] = v
	}
	if p.CloseIcon.IsSet() {
		wire, e := contentWire(p.CloseIcon, false)
		if e != nil {
			return nil, e
		}
		out["closeIcon"] = wire
	}
	if p.Closable != nil {
		v, ok := p.Closable.(bool)
		if !ok {
			return nil, fmt.Errorf("notification: static Config.Closable requires bool")
		}
		out["closable"] = v
	}
	return event.NewCommand("notification.config", StaticHolderID, out).JSON(ctx)
}
