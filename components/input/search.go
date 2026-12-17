package input

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/searchcontrol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"slices"
	"strings"

	"github.com/a-h/templ"
)

// SearchEvent contains the value proposed by clear, or the current native value
// for a button/Enter search. Event is a serializable snapshot of that trigger.
type SearchEvent struct {
	Value  string         `json:"value"`
	Source string         `json:"source"`
	Event  event.DOMEvent `json:"event"`
}

// SearchProps composes the ordinary Input contract. Class/RootClass/Style and
// the root semantic slot belong to Compact; the remaining slots belong to Input.
// EnterButton accepts bool, content.Node or ordinary Go/templ button content.
// Native element.New/HTML button declarations and button.New declarations are cloned;
// arbitrary Go/templ output remains ordinary standard-button content.
// AddonAfter accepts content.Node or templ.Component as a sibling of the
// search button in the same Compact group.
type SearchProps struct {
	Props
	InputPrefixCls   string
	EnterButton      any
	AddonAfter       any
	SearchIcon       any
	Loading          bool
	OnSearch         event.Binding[SearchEvent]
	ButtonClassNames button.Semantic
	ButtonStyle      semantic.Style
}

type searchKey struct{}
type searchState struct {
	Wire     *protocol.InputSearch
	StateKey string
	States   []protocol.SemanticState
	Selected string
	RawID    string
}

func Search(props SearchProps) templ.Component {
	props = cloneSearchProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		p := props
		p = cloneSearchProps(p)
		raw := cloneSearchProps(p)
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("input.Search: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := control.FieldID(ctx, p.ID)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stateKey := render.StateKey(id, p.Key)
		p.ID = scope.Identity(ctx, id, "input-search", p.Key)
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "input-search", p.PrefixCls)
		if err != nil {
			return err
		}
		// Search only adds a size class for an explicitly supplied or inherited
		// size. The internal Compact and its controls still use the resolved size.
		classSize := p.Size
		if p.Size == "" {
			if outer := compact.Current(ctx); outer != nil {
				p.Size, classSize = outer.Size, outer.Size
			} else {
				declared, err := configuration.DeclaredSize(ctx)
				if err != nil {
					return err
				}
				classSize = string(declared)
				p.Size = string(settings.ComponentSize)
			}
		}
		addon, err := slot(p.AddonAfter)
		if err != nil {
			return fmt.Errorf("input.Search AddonAfter: %w", err)
		}
		label, err := searchLabel(p.EnterButton)
		if err != nil {
			return err
		}
		withButton := label.Truthy()
		var icon templ.Component
		if label.Kind() == "bool" || label.Kind() == "" {
			if node, ok := p.SearchIcon.(content.Node); ok && !node.IsSet() {
				p.SearchIcon = nil
			}
			if p.SearchIcon == nil && settings.InputSearch != nil && settings.InputSearch.SearchIcon.IsSet() {
				p.SearchIcon = settings.InputSearch.SearchIcon
			}
			if p.SearchIcon == nil {
				icon = icons.Builtin("search", nil)
			} else {
				node, err := slot(p.SearchIcon)
				if err != nil {
					return err
				}
				if node.Renderable() {
					icon = contents.Render(node, nil)
				}
			}
		}
		binding, err := control.Event(ctx, p.OnSearch)
		if err != nil {
			return err
		}
		rootID, buttonID := p.ID+"-search", p.ID+"-search-button"
		variant, configured := searchVariant(ctx, p, settings)
		condition, initialDisabled, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		baseDisabled := p.Disabled.Or(settings.ComponentDisabled)
		states, selected, err := resolveSearchSemantics(ctx, raw, settings, p.Size, baseDisabled, condition != nil, baseDisabled || initialDisabled, variant, configured)
		if err != nil {
			return err
		}
		kind := "standard"
		var clone templ.Component
		if declaration, ok := label.Component().(searchcontrol.Element); ok {
			variants := []string{}
			seen := map[string]bool{}
			for _, state := range states {
				value := strings.SplitN(state.Key, ":", 2)[1]
				if !seen[value] {
					variants = append(variants, value)
					seen[value] = true
				}
			}
			configuredVariant := ""
			if configured {
				configuredVariant = string(variant)
			}
			result, matched, err := declaration.AntGoSearchClone(searchcontrol.Override{ID: buttonID, Class: prefix + "-btn", Size: p.Size, Variant: configuredVariant, Variants: variants, Disabled: baseDisabled, DisabledWhen: p.DisabledWhen, Loading: p.Loading})
			if err != nil {
				return err
			}
			if matched {
				clone, buttonID, kind = result.Component, result.ID, result.Kind
			}
		}
		css, err := semanticstyles.SearchCSS(rootID, states)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(rootID), rootID, css); err != nil {
			return err
		}
		callerClass := strings.TrimSpace(p.Class + " " + p.RootClass)
		if settings.InputSearch != nil {
			callerClass = strings.TrimSpace(callerClass + " " + settings.InputSearch.Class)
		}
		search := &protocol.InputSearch{Kind: kind, RootID: rootID, ButtonID: buttonID, Prefix: prefix, WithButton: withButton, Loading: p.Loading, OnSearch: binding, Semantics: states}
		attrs := templ.Attributes{}
		for name, value := range p.Attrs {
			if strings.HasPrefix(name, "data-") || name == "hidden" {
				attrs[name] = value
				delete(p.Attrs, name)
			}
		}
		p.Class, p.RootClass, p.Style = "", "", nil
		p.ClassNames, p.Styles, p.ResolveSemantic = nil, nil, nil
		p.PrefixCls, p.Type = p.InputPrefixCls, "search"
		btnVariant := button.Variant("")
		if withButton {
			btnVariant = button.Solid
		}
		if variant == config.Borderless || variant == config.Filled || variant == config.Underlined {
			btnVariant = button.TextVariant
		}
		classes := templ.Classes(prefix, templ.KV(prefix+"-"+classSize, classSize != ""), callerClass, templ.KV(prefix+"-with-button", withButton), templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		input := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			return New(p.Props).Render(context.WithValue(ctx, searchKey{}, &searchState{Wire: search, StateKey: stateKey, States: states, Selected: selected.Key, RawID: id}), w)
		})
		buttonClass := prefix + "-btn"

		btn := button.Props{ID: buttonID, Size: button.Size(p.Size), Disabled: p.Disabled, DisabledWhen: p.DisabledWhen, Loading: button.LoadingConfig{Active: p.Loading}, Color: "default", Variant: btnVariant, Icon: icon, ClassNames: button.Semantic{Root: selected.ClassNames["button.root"], Icon: selected.ClassNames["button.icon"], Content: selected.ClassNames["button.content"]}}
		btn.HasContent = option.Some(label.Renderable())
		if withButton {
			btn.Color = "primary"
		}
		// The label must not inherit a Form field or Search protocol ownership.
		searchButton := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			ctx = searchcontrol.With(control.WithoutField(ctx), searchcontrol.Control{Owner: rootID, Input: p.ID, Kind: kind})
			if clone != nil {
				return clone.Render(ctx, w)
			}
			variants := []string{}
			for _, state := range states {
				v := strings.SplitN(state.Key, ":", 2)[1]
				if !slices.Contains(variants, v) {
					variants = append(variants, v)
				}
			}
			selectedVariant := ""
			if configured {
				selectedVariant = string(variant)
			}
			ctx = searchcontrol.WithPresentation(ctx, searchcontrol.Override{Class: buttonClass, Variant: selectedVariant, Variants: variants, Standard: true, WithButton: withButton, Semantics: states})
			return button.New(btn, contents.ButtonLabel{Node: label}).Render(compact.WithSearchButton(ctx, rootID), w)
		})
		ctx = compact.WithSearchRoot(ctx, compact.SearchRoot{InputID: p.ID, Prefix: prefix, Size: p.Size, Variant: string(variant), WithButton: withButton, State: selected.Key, Class: selected.ClassNames["root"]})
		children := []templ.Component{input, searchButton}
		if addon.Truthy() && addon.Kind() != "bool" {
			children = append(children, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				return contents.Render(addon, nil).Render(control.WithoutField(ctx), w)
			}))
		}
		return space.Compact(space.CompactProps{ID: rootID, Class: classes, Size: config.Size(p.Size), Attrs: attrs}, children...).Render(ctx, w)
	})
}

func searchLabel(value any) (content.Node, error) {
	if value == nil {
		return content.Bool(false), nil
	}
	if flag, ok := value.(bool); ok {
		return content.Bool(flag), nil
	}
	node, err := slot(value)
	if err != nil {
		return node, err
	}
	if !node.IsSet() {
		return content.Bool(false), nil
	}
	return node, nil
}
