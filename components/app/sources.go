package app

import (
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"reflect"
	"slices"
)

// freezeSources snapshots declarations before their Holders are constructed at
// render time. Components and event/model descriptors retain their identities.
func freezeSources(p Props) Props {
	p.MessageSources = slices.Clone(p.MessageSources)
	for i := range p.MessageSources {
		source := &p.MessageSources[i]
		source.Attrs = maps.Clone(source.Attrs)
		source.Style = maps.Clone(source.Style)
		source.ClassNames = maps.Clone(source.ClassNames)
		source.Styles = semantic.Clone(semantic.Slots{Styles: source.Styles}).Styles
	}
	p.NotificationSources = slices.Clone(p.NotificationSources)
	for i := range p.NotificationSources {
		source := &p.NotificationSources[i]
		source.Attrs = maps.Clone(source.Attrs)
		source.Style = maps.Clone(source.Style)
		source.ClassNames = maps.Clone(source.ClassNames)
		source.Styles = semantic.Clone(semantic.Slots{Styles: source.Styles}).Styles
		switch close := source.Closable.(type) {
		case notification.ClosableConfig:
			close.Attrs = maps.Clone(close.Attrs)
			source.Closable = close
		case *notification.ClosableConfig:
			if close != nil {
				copy := *close
				copy.Attrs = maps.Clone(close.Attrs)
				source.Closable = &copy
			}
		}
	}
	p.ModalSources = slices.Clone(p.ModalSources)
	for i := range p.ModalSources {
		p.ModalSources[i].Props = freezeModalProps(p.ModalSources[i].Props)
	}
	return p
}
func freezeButtonProps(p *button.Props) *button.Props {
	if p == nil {
		return nil
	}
	copy := *p
	copy.Attrs = maps.Clone(p.Attrs)
	copy.Style = maps.Clone(p.Style)
	copy.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	copy.Events = slices.Clone(p.Events)
	return &copy
}
func freezeModalProps(p modal.Props) modal.Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.BodyAttrs = maps.Clone(p.BodyAttrs)
	p.WrapAttrs = maps.Clone(p.WrapAttrs)
	p.MaskAttrs = maps.Clone(p.MaskAttrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	p.RootStyle = maps.Clone(p.RootStyle)
	p.BodyStyle = maps.Clone(p.BodyStyle)
	p.MaskStyle = maps.Clone(p.MaskStyle)
	p.WrapStyle = maps.Clone(p.WrapStyle)
	p.OkButtonProps = freezeButtonProps(p.OkButtonProps)
	p.CancelButtonProps = freezeButtonProps(p.CancelButtonProps)
	if p.OkButtonLoading != nil {
		copy := *p.OkButtonLoading
		p.OkButtonLoading = &copy
	}
	if p.CancelButtonLoading != nil {
		copy := *p.CancelButtonLoading
		p.CancelButtonLoading = &copy
	}
	if p.Focusable != nil {
		copy := *p.Focusable
		p.Focusable = &copy
	}
	if p.MousePosition != nil {
		copy := *p.MousePosition
		p.MousePosition = &copy
	}
	if raw := reflect.ValueOf(p.Width); raw.IsValid() && raw.Kind() == reflect.Map && raw.Type().Key().Kind() == reflect.String {
		copy := map[string]any{}
		for _, key := range raw.MapKeys() {
			copy[key.String()] = raw.MapIndex(key).Interface()
		}
		p.Width = copy
	}
	if mask, ok := p.Mask.(*modal.MaskConfig); ok && mask != nil {
		copy := *mask
		p.Mask = &copy
	}
	switch close := p.Closable.(type) {
	case modal.ClosableConfig:
		close.Attrs = maps.Clone(close.Attrs)
		p.Closable = close
	case *modal.ClosableConfig:
		if close != nil {
			copy := *close
			copy.Attrs = maps.Clone(close.Attrs)
			p.Closable = &copy
		}
	}
	return p
}
