package message

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
)

const StaticHolderID = "antgo-message-global"

func registerGlobal(ctx context.Context) error {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	scope.RequireRootContent("message", NewHolder(HolderProps{ID: StaticHolderID}))
	return nil
}

type noticeAction struct {
	ref                Ref
	args               Args
	kind, source       string
	keys               []key.Value
	static, sourceMode bool
	err                error
}

func joint(raw any) (Args, error) {
	switch v := raw.(type) {
	case Args:
		return cloneArgs(v), nil
	case string:
		return Args{Content: content.Text(v)}, nil
	case content.Node:
		return Args{Content: v}, nil
	default:
		return Args{}, fmt.Errorf("message: content requires Args, string or content.Node; got %T", raw)
	}
}
func open(ref Ref, raw any, kind Type, static bool) event.Command {
	p, err := joint(raw)
	if kind != "" {
		p.Type = kind
	}
	return event.Send(noticeAction{ref: ref, args: p, kind: "message.open", static: static, err: err})
}
func Open(raw any) event.Command            { return open(Ref{}, raw, "", true) }
func Success(raw any) event.Command         { return open(Ref{}, raw, SuccessType, true) }
func Info(raw any) event.Command            { return open(Ref{}, raw, InfoType, true) }
func Warning(raw any) event.Command         { return open(Ref{}, raw, WarningType, true) }
func Error(raw any) event.Command           { return open(Ref{}, raw, ErrorType, true) }
func Loading(raw any) event.Command         { return open(Ref{}, raw, LoadingType, true) }
func (r Ref) Open(raw any) event.Command    { return open(r, raw, "", false) }
func (r Ref) Success(raw any) event.Command { return open(r, raw, SuccessType, false) }
func (r Ref) Info(raw any) event.Command    { return open(r, raw, InfoType, false) }
func (r Ref) Warning(raw any) event.Command { return open(r, raw, WarningType, false) }
func (r Ref) Error(raw any) event.Command   { return open(r, raw, ErrorType, false) }
func (r Ref) Loading(raw any) event.Command { return open(r, raw, LoadingType, false) }
func (r Ref) OpenSource(k key.Value) event.Command {
	return event.Send(noticeAction{ref: r, kind: "message.open", source: k.Canonical(), sourceMode: true})
}
func (r Ref) Destroy(keys ...key.Value) event.Command {
	return event.Send(noticeAction{ref: r, kind: "message.destroy", keys: append([]key.Value{}, keys...)})
}
func Destroy(keys ...key.Value) event.Command {
	return event.Send(noticeAction{kind: "message.destroy", keys: append([]key.Value{}, keys...), static: true})
}

func (a noticeAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	if !a.static && a.ref.ID() == "" {
		return nil, fmt.Errorf("message: zero Ref")
	}
	if a.static {
		if err := registerGlobal(ctx); err != nil {
			return nil, err
		}
	}
	data := map[string]any{}
	switch a.kind {
	case "message.open":
		if a.sourceMode {
			if a.source == "" {
				return nil, fmt.Errorf("message: OpenSource requires a set key")
			}
			data["source"] = a.source
		} else {
			p, _, err := prepareArgs(ctx, a.args, HolderProps{}, &config.MessageConfig{}, false)
			if err != nil {
				return nil, err
			}
			data["args"] = p
		}
	case "message.destroy":
		if len(a.keys) > 1 {
			return nil, fmt.Errorf("message: Destroy accepts at most one key")
		}
		if len(a.keys) == 1 {
			v, err := keyWire(a.keys[0])
			if err != nil {
				return nil, err
			}
			if v == nil {
				return nil, fmt.Errorf("message: Destroy requires a set key")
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

// Config updates the App root service without keeping mutable Go global state.
func Config(p HolderProps) event.Command { return event.Send(configAction{cloneHolder(p)}) }
func (a configAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if err := registerGlobal(ctx); err != nil {
		return nil, err
	}
	p := a.props
	if p.BindStack.IsSet() || p.BindThreshold.IsSet() {
		return nil, fmt.Errorf("message: stack bindings require a Holder")
	}
	if p.ID != "" || p.Ref.ID() != "" || len(p.Sources) > 0 {
		return nil, fmt.Errorf("message: Config does not accept Holder identity or Sources")
	}
	out := map[string]any{}
	if p.Top != nil {
		v, err := offset(p.Top)
		if err != nil {
			return nil, err
		}
		out["top"] = v
	}
	if v, err := optionalNumber(p.MaxCount, "maxCount"); err != nil {
		return nil, err
	} else if v != nil {
		out["maxCount"] = v
	}
	if v, err := duration(p.Duration, false); err != nil {
		return nil, err
	} else if v != nil {
		out["duration"] = v
	}
	for name, v := range map[string]boolOption{"pauseOnHover": {p.PauseOnHover}, "rtl": {p.RTL}} {
		if v.value.IsNull() {
			return nil, fmt.Errorf("message: %s cannot be null", name)
		}
		if flag, ok := v.value.Get(); ok {
			out[name] = flag
		}
	}
	if p.PrefixCls != "" {
		out["prefix"] = p.PrefixCls
	}
	if p.TransitionName.IsNull() {
		return nil, fmt.Errorf("message: TransitionName cannot be null")
	}
	if transition, ok := p.TransitionName.Get(); ok {
		out["transitionName"] = transition
	}
	if p.GetContainer != nil {
		v, err := target(p.GetContainer, "")
		if err != nil {
			return nil, err
		}
		out["container"] = v
	}
	if p.Stack != nil {
		enabled, threshold, err := stack(p.Stack)
		if err != nil {
			return nil, err
		}
		out["stack"] = enabled
		if threshold != nil {
			out["threshold"] = *threshold
		}
	}
	if len(p.ClassNames) > 0 || len(p.Styles) > 0 || p.ResolveSemantic != nil {
		v, err := holderSemantic(ctx, p, &config.MessageConfig{})
		if err != nil {
			return nil, err
		}
		out["semantics"] = v
	}
	return event.NewCommand("message.config", StaticHolderID, out).JSON(ctx)
}
