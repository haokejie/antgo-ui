package card

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/cardcontext"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
)

// TabItem is a Tabs item with Card's deprecated Tab label alias.
// An explicitly supplied Label, including null or empty text, takes precedence.
type TabItem struct {
	Key                                          string
	Label, Tab, Icon, Body, CloseIcon, MenuLabel content.Node
	// BodySource loads the panel on first activation and is exclusive with Body.
	BodySource *content.AsyncSource
	// HasLabel preserves an explicitly supplied undefined Label (the zero Node).
	// Nonzero Label values already carry their own presence.
	HasLabel                  bool
	Disabled, ForceRender     bool
	Closable, DestroyOnHidden option.Value[bool]
	DestroyInactiveTabPane    option.Value[bool]
	Class                     string
	Style                     semantic.Style
}

// TabChange carries the selected key from Card's managed Tabs.
type TabChange = tabs.Change

// composeTabs preserves Card's last-spread precedence without owning tab state.
func composeTabs(p Props, size Size, b base) (templ.Component, error) {
	if p.TabList == nil {
		return nil, nil
	}
	t := tabs.Props{}
	if p.TabProps != nil {
		t = p.TabProps.Clone()
	}
	if t.Size == "" {
		t.Size = config.Large
		if size == Small {
			t.Size = config.Small
		}
	}
	if p.ActiveTabKey.IsSet() {
		t.ActiveKey = p.ActiveTabKey
		// The binding is the Go model form of the same activeKey property.
		t.BindActiveKey = state.Binding[string]{}
	} else if v, ok := p.DefaultActiveTabKey.Get(); ok {
		t.DefaultActiveKey = option.Some(v)
	}
	t.Extra = tabs.Extra{}
	t.ExtraContent = content.Node{}
	switch v := p.TabBarExtraContent.(type) {
	case nil:
	case content.Node:
		t.ExtraContent = v
	case tabs.Extra:
		t.Extra = v
	default:
		return nil, fmt.Errorf("card: TabBarExtraContent requires content.Node or tabs.Extra")
	}
	t.Class = b.prefix + "-head-tabs"
	t.Items = make([]tabs.Item, len(p.TabList))
	for i, item := range p.TabList {
		label := item.Label
		if !item.HasLabel && !label.IsSet() {
			label = item.Tab
		}
		t.Items[i] = tabs.Item{
			Key: item.Key, Label: label, MenuLabel: item.MenuLabel, Icon: item.Icon,
			Body: item.Body, BodySource: item.BodySource,
			CloseIcon: item.CloseIcon, Closable: item.Closable, Disabled: item.Disabled,
			ForceRender: item.ForceRender, DestroyOnHidden: item.DestroyOnHidden,
			DestroyInactiveTabPane: item.DestroyInactiveTabPane,
			Class:                  item.Class, Style: item.Style,
		}
	}
	if t.ID == "" && t.Ref.ID() == "" {
		t.ID = b.id + "-tabs"
	}
	child := tabs.New(t)
	if !p.OnTabChange.IsSet() {
		return child, nil
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		change, err := control.Event(ctx, p.OnTabChange)
		if err != nil {
			return err
		}
		return child.Render(cardcontext.WithTabChange(ctx, change), w)
	}), nil
}
