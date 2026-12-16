package config_test

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func modalConfigContext(t *testing.T, registry *content.Registry) context.Context {
	t.Helper()
	ctx := contents.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry)
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	return ctx
}

func TestModalDefaultsPreserveFalseNullAndWholeObjectReplacement(t *testing.T) {
	props := config.Props{Modal: &config.ModalConfig{
		Config:    semantic.Config{ClassNames: semantic.ClassNames{"container": "original"}, Styles: semantic.Styles{"body": {"color": "red"}}},
		Centered:  option.Some(false),
		Mask:      config.ModalMaskConfig{Enabled: option.Some(false), Blur: option.Some(false), Closable: option.Some(false)},
		Closable:  config.ModalClosableConfig{Disabled: option.Some(false), CloseIcon: content.Bool(false), Attrs: templ.Attributes{"aria-label": "关闭详情", "data-order": 0}},
		CloseIcon: content.Null(),
		InfoIcon:  content.Null(), SuccessIcon: content.Bool(false), ErrorIcon: content.Number(0), WarningIcon: content.Text(""),
		Focusable: &config.ModalFocusableConfig{Trap: option.Some(false), FocusTriggerAfterClose: option.Some(false)},
	}}
	read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		p := current.Modal
		if p == nil || !p.Centered.IsSet() || p.Centered.Or(true) || p.CloseIcon.Kind() != "null" || p.Focusable.Trap.Or(true) || p.Focusable.FocusTriggerAfterClose.Or(true) {
			t.Fatal("Modal丢失显式false或null内容")
		}
		if p.InfoIcon.Kind() != "null" || p.SuccessIcon.Kind() != "bool" || p.SuccessIcon.BoolValue() || p.ErrorIcon.Kind() != "number" || p.WarningIcon.Kind() != "text" || p.WarningIcon.TextValue() != "" {
			t.Fatal("Modal method icons lost explicit empty values")
		}
		mask := p.Mask.(config.ModalMaskConfig)
		if mask.Enabled.Or(true) || mask.Blur.Or(true) || mask.Closable.Or(true) {
			t.Fatal("Modal mask丢失显式false")
		}
		close := p.Closable.(config.ModalClosableConfig)
		if close.Disabled.Or(true) || close.CloseIcon.Kind() != "bool" || close.CloseIcon.BoolValue() || close.Attrs["aria-label"] != "关闭详情" || close.Attrs["data-order"] != float64(0) {
			t.Fatal("Modal closable内容或属性改变")
		}
		close.Attrs["aria-label"] = "returned mutation"
		p.Styles["body"]["color"] = "blue"
		p.ClassNames["container"] = "changed"
		next, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if next.Modal.Closable.(config.ModalClosableConfig).Attrs["aria-label"] != "关闭详情" || next.Modal.Styles["body"]["color"] != "red" || next.Modal.ClassNames["container"] != "original" {
			t.Fatal("CurrentConfig返回可修改的共享Modal对象")
		}
		return nil
	})
	empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		p := current.Modal
		if p == nil || p.Centered.IsSet() || p.Mask != nil || p.Closable != nil || p.Focusable != nil || p.CloseIcon.IsSet() || p.InfoIcon.IsSet() || p.SuccessIcon.IsSet() || p.ErrorIcon.IsSet() || p.WarningIcon.IsSet() || len(p.ClassNames) != 0 {
			t.Fatal("空Modal对象没有完整替换继承配置")
		}
		return nil
	})
	boolean := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if current.Modal.Mask != false || current.Modal.Closable != false {
			t.Fatal("Modal boolean union改变类型")
		}
		return nil
	})
	body := config.Provider(props, read,
		config.Provider(config.Props{Modal: &config.ModalConfig{}}, empty),
		config.Provider(config.Props{Modal: &config.ModalConfig{Mask: false, Closable: false}}, boolean))
	props.Modal.Closable.(config.ModalClosableConfig).Attrs["aria-label"] = "construction mutation"
	props.Modal.Styles["body"]["color"] = "green"
	props.Modal.ClassNames["container"] = "construction mutation"
	if err := body.Render(modalConfigContext(t, nil), io.Discard); err != nil {
		t.Fatal(err)
	}
}

func TestModalDefaultsValidatePartsUnionsAndContentReferences(t *testing.T) {
	registry, err := content.NewRegistry(content.Definition{Name: "go:modal-close@1", Content: templ.NopComponent})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:modal-close@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := modalConfigContext(t, registry)
	if err = config.Provider(config.Props{Modal: &config.ModalConfig{CloseIcon: content.Use(ref), Closable: config.ModalClosableConfig{CloseIcon: content.Use(ref)}}}).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrong := ref
	wrong.Registry = strings.Repeat("0", 64)
	for name, defaults := range map[string]*config.ModalConfig{
		"private panel":     {Config: semantic.Config{ClassNames: semantic.ClassNames{"panel": "invalid"}}},
		"mask shape":        {Mask: "false"},
		"closable shape":    {Closable: 0},
		"centered null":     {Centered: option.Null[bool]()},
		"disabled null":     {Closable: config.ModalClosableConfig{Disabled: option.Null[bool]()}},
		"focusable null":    {Focusable: &config.ModalFocusableConfig{Trap: option.Null[bool]()}},
		"close class":       {Closable: config.ModalClosableConfig{Attrs: templ.Attributes{"class": "invalid"}}},
		"owned close attr":  {Closable: config.ModalClosableConfig{Attrs: templ.Attributes{"data-antgo-modal-owner": "invalid"}}},
		"unregistered ref":  {CloseIcon: content.Use(wrong)},
		"info ref":          {InfoIcon: content.Use(wrong)},
		"success ref":       {SuccessIcon: content.Use(wrong)},
		"error ref":         {ErrorIcon: content.Use(wrong)},
		"warning ref":       {WarningIcon: content.Use(wrong)},
		"closable ref":      {Closable: config.ModalClosableConfig{CloseIcon: content.Use(wrong)}},
		"unregistered view": {CloseIcon: content.View(templ.NopComponent)},
	} {
		t.Run(name, func(t *testing.T) {
			if err := config.Provider(config.Props{Modal: defaults}).Render(ctx, io.Discard); err == nil {
				t.Fatal("非法Modal Provider被接受")
			}
		})
	}
}

func TestModalProviderDoesNotConsumeLocalClosableCallbacks(t *testing.T) {
	callback := event.Do[struct{}](event.NewCommand[any]("component.focus", "local-close", nil))
	read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		close := current.Modal.Closable.(config.ModalClosableConfig)
		if close.OnClose.IsSet() || close.AfterClose.IsSet() {
			t.Fatal("固定原生不消费Provider closable回调")
		}
		return nil
	})
	if err := config.Provider(config.Props{Modal: &config.ModalConfig{Closable: config.ModalClosableConfig{OnClose: callback, AfterClose: callback}}}, read).Render(modalConfigContext(t, nil), io.Discard); err != nil {
		t.Fatal(err)
	}
}
