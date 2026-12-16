package form

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"io"
)

type ProviderProps struct {
	ID string
	// PrefixCls is ignored by the fixed upstream transparent Provider.
	PrefixCls    string
	Key          key.Value
	OnFormChange event.Binding[ProviderChange]
	OnFormFinish event.Binding[ProviderFinish]
}
type ProviderChange struct {
	Name          value.Value         `json:"name"`
	ChangedFields []FieldState        `json:"changedFields"`
	Forms         map[string]Instance `json:"forms"`
}
type ProviderFinish struct {
	Name   value.Value         `json:"name"`
	Values value.Value         `json:"values"`
	Forms  map[string]Instance `json:"forms"`
}

// Provider coordinates named Forms without adding a layout wrapper.
func Provider(props ProviderProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, props.ID, "form-provider", props.Key)
		if err != nil {
			return err
		}
		settings, err := configuration.CurrentSettings(ctx)
		if err != nil {
			return err
		}
		parent := ""
		if settings.FormProvider != nil {
			parent = *settings.FormProvider
		}
		onChange, err := control.Event(ctx, props.OnFormChange)
		if err != nil {
			return err
		}
		onFinish, err := control.Event(ctx, props.OnFormFinish)
		if err != nil {
			return err
		}
		for _, binding := range []*protocol.Binding{onChange, onFinish} {
			if binding != nil && binding.Kind == "validation" {
				return fmt.Errorf("form: Provider callback cannot be a validation endpoint")
			}
		}
		config, err := protocol.Marshal("FormProviderConfig", protocol.FormProviderConfig{Parent: parent, OnChange: onChange, OnFinish: onFinish})
		if err != nil {
			return err
		}
		manager, err := configuration.From(ctx)
		if err != nil {
			return err
		}
		ctx, err = manager.Register(ctx, "form-provider-"+id, theme.Config{}, protocol.ConfigSpec{FormProvider: &id})
		if err != nil {
			return err
		}
		ctx, merged := render.Children(ctx, children)
		scope.Require("form")
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		return providerTemplate(id, string(config), themeID, render.Group(merged...)).Render(ctx, w)
	})
}
