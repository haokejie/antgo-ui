package mentions

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/inputeval"
	"github.com/haokejie/antgo-ui/internal/menucontext"
	"github.com/haokejie/antgo-ui/internal/popupcontent"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/mentionsstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"maps"
	"strings"
)

type view struct {
	ShowCount                                                                     bool
	CountView                                                                     inputeval.View
	P                                                                             Props
	ID, Root, Prefix, Theme, CSSVar, Config, StateKey, Classes, Value, ClearLabel string
	Attrs, RootAttrs                                                              templ.Attributes
	State                                                                         protocol.SemanticState
	ClearTabIndex                                                                 *int
	Disabled, AllowClear, Feedback                                                bool
	ClearIcon, FeedbackNode, Sources                                              templ.Component
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("mentions-static")
		}
		return e
	})
}
func New(props Props) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		p := cloneProps(frozen)
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("mentions: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		if p.Disabled.IsNull() || p.Rows.IsNull() || p.MaxLength.IsNull() || p.Split.IsNull() {
			return fmt.Errorf("mentions: null scalar option")
		}
		if p.Placement == "" {
			p.Placement = "bottom"
		}
		if p.Placement != "top" && p.Placement != "bottom" {
			return fmt.Errorf("mentions: invalid placement")
		}
		if p.Size != "" && p.Size != config.Small && p.Size != config.Middle && p.Size != config.Large {
			return fmt.Errorf("mentions: invalid size")
		}
		if p.Variant != "" && !variantcontext.Valid(p.Variant) {
			return fmt.Errorf("mentions: invalid variant")
		}
		if p.Status != "" && p.Status != "error" && p.Status != "warning" {
			return fmt.Errorf("mentions: invalid status")
		}
		if e := render.Attributes(p.Attrs, "id", "class", "style", "value", "disabled", "readonly", "autofocus", "rows", "maxlength", "name", "placeholder"); e != nil {
			return e
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		defaults := settings.Mentions
		if defaults == nil {
			defaults = &config.MentionsConfig{}
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		theme, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "mentions", p.PrefixCls)
		if e != nil {
			return e
		}
		p.ID, e = control.FieldID(ctx, p.ID)
		if e != nil {
			return e
		}
		id, e := scope.InstanceID(ctx, p.ID, "mentions", p.Key)
		if e != nil {
			return e
		}
		p.ID = id
		root := id + "-root"
		if e = scope.ClaimID(root); e != nil {
			return e
		}
		fieldRoot := control.FieldRoot(ctx)
		attrs := maps.Clone(p.Attrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		for k, v := range control.FieldAttrs(ctx, attrs) {
			attrs[k] = v
		}
		value, controlled, binding, e := control.Resolve(ctx, p.Value, p.DefaultValue, p.Bind, "")
		if e != nil {
			return e
		}
		condition, conditionDisabled, e := control.Condition(ctx, p.DisabledWhen)
		if e != nil {
			return e
		}
		baseDisabled := p.Disabled.Or(settings.ComponentDisabled)
		disabled := baseDisabled || conditionDisabled
		p.Variant = variantcontext.Resolve(ctx, p.Variant, option.Value[bool]{}, defaults.Variant, settings.Variant)
		variantSource := variantcontext.Source(ctx, frozen.Variant, option.Value[bool]{})
		if p.Size == "" {
			p.Size = settings.ComponentSize
		}
		status := p.Status
		if s := control.CurrentStatus(ctx); s != nil && status == "" && !p.HasStatus {
			status = s.Initial
		}
		semanticProps := cloneProps(p)
		semanticProps.Status = status
		states, e := semanticStates(ctx, semanticProps, defaults)
		if e != nil {
			return e
		}
		prefixes, e := prefixes(p.Prefix)
		if e != nil {
			return e
		}
		records, e := optionRecords(ctx, p)
		if e != nil {
			return e
		}
		filter, filterEnabled, e := expression(p.FilterOption)
		if e != nil {
			return e
		}
		var validate *protocol.Expression
		if raw, err := p.ValidateSearch.JSON(false); err != nil {
			return err
		} else if raw != nil {
			validate = &protocol.Expression{}
			if e = json.Unmarshal(raw, validate); e != nil {
				return e
			}
		}
		area, e := textArea(p)
		if e != nil {
			return e
		}
		area.OnResize, e = control.Event(ctx, p.OnResize)
		if e != nil {
			return e
		}
		label, e := settings.Locale.Text("global", "clear")
		if e != nil {
			return e
		}
		allowClear, clearIcon, clearLabel, clearTabIndex, e := resolveClear(p.AllowClear, defaults.AllowClear, label)
		if e != nil {
			return e
		}
		resolved, e := config.Current(ctx)
		if e != nil {
			return e
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		consumer, e := configuration.TokenConsumer(ctx, "Mentions")
		if e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RegisterSharedStyle(mentionsstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), mentionsstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); e != nil {
				return e
			}
		}
		var feedback templ.Component = templ.NopComponent
		hasFeedback := false
		if s := control.CurrentStatus(ctx); s != nil {
			if p.HasStatus {
				fieldRoot = mergeAttrs(fieldRoot, templ.Attributes{"data-antgo-status-explicit": "true"})
			}
			hasFeedback = s.HasFeedback
			if s.RenderFeedback != nil && s.HasFeedback {
				feedback = feedbackTemplate(s.ID, s.IconInitial, s.RenderFeedback(ctx))
			}
			fieldRoot = mergeAttrs(fieldRoot, templ.Attributes{"data-antgo-status-owner": s.ID, "data-antgo-field-status": status, "data-antgo-has-feedback": fmt.Sprint(s.HasFeedback)})
		}
		events, e := control.DOMEvents(ctx, p.Events)
		if e != nil {
			return e
		}
		// rc-mentions passes the root style to InternalMentions. With a suffix
		// BaseInput owns the outer span and InternalMentions omits its own div.
		if allowClear || hasFeedback {
			for _, state := range states {
				for i, style := range state.Styles {
					if style.Part == "root" {
						state.Styles[i] = semanticstyles.OrderedStyle("root")
					}
				}
			}
		}
		wire := map[string]any{"value": value, "controlled": controlled, "prefixes": prefixes, "split": p.Split.Or(" "), "options": records, "filter": filterEnabled, "loading": p.Loading, "disabled": baseDisabled, "readOnly": p.ReadOnly, "placement": p.Placement, "popupContainer": p.PopupContainer, "callerClass": templ.Classes(defaults.Class, p.Class).String(), "rootClass": p.RootClass, "popupClass": p.PopupClass, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "rtl": settings.Direction == config.RTL, "size": p.Size, "variant": p.Variant, "variantSource": variantSource, "status": p.Status, "semantics": states, "allowClear": allowClear, "clearLabel": clearLabel, "textArea": area, "events": events}
		var count protocol.InputCount
		var showCount bool
		if p.Count != nil {
			count, showCount, e = p.Count.Resolve()
			if e != nil {
				return e
			}
			wire["count"] = count
			wire["showCount"] = showCount
		}
		var countView inputeval.View
		if p.Count != nil || p.MaxLength.IsSet() {
			var maxLength *int
			if n, ok := p.MaxLength.Get(); ok {
				maxLength = &n
			}
			countView, e = inputeval.Evaluate(ctx, count, showCount, value, maxLength)
			if e != nil {
				return e
			}
		}
		if p.PopupContainer == "" {
			wire["popupContainer"] = settings.PopupContainer
		}
		if binding != nil {
			wire["binding"] = binding
		}
		if condition != nil {
			wire["disabledWhen"] = condition
		}
		if filter != nil {
			wire["filterExpr"] = filter
		}
		if validate != nil {
			wire["validateSearch"] = validate
		}
		bindings := map[string]func() (*protocol.Binding, error){"onChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnChange) }, "onSearch": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnSearch) }, "onSelect": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnSelect) }, "onClear": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnClear) }, "onFocus": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnFocus) }, "onBlur": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnBlur) }, "onKeyDown": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnKeyDown) }, "onKeyUp": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnKeyUp) }, "onPressEnter": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnPressEnter) }, "onResize": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnResize) }, "onPopupScroll": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnPopupScroll) }}
		for name, resolve := range bindings {
			b, err := resolve()
			if err != nil {
				return err
			}
			if b != nil {
				wire[name] = b
			}
		}
		var initial struct {
			CSS, Classes string
			State        protocol.SemanticState
		}
		wire["disabled"] = disabled
		wire["status"] = status
		if e = run(ctx, "prepare", map[string]any{"id": root, "prefix": prefix, "config": wire, "affix": allowClear || hasFeedback, "cssVar": settings.CSSVar.Key}, &initial); e != nil {
			return e
		}
		wire["disabled"] = baseDisabled
		wire["status"] = p.Status
		if e = scope.RegisterStyle(semanticstyles.ID(root), root, initial.CSS); e != nil {
			return e
		}
		encoded, e := protocol.Marshal("MentionsConfig", wire)
		if e != nil {
			return e
		}
		menuItems := []menu.Item{}
		var generatedKeys []string
		if e = run(ctx, "optionKeys", map[string]any{"options": records, "id": id}, &generatedKeys); e != nil {
			return e
		}
		for i, item := range p.Options {
			record := map[string]any{}
			if item.Data != nil {
				raw, err := json.Marshal(item.Data)
				if err != nil {
					return err
				}
				if err = json.Unmarshal(raw, &record); err != nil {
					return err
				}
			}
			disabled := item.Disabled
			if v, ok := record["disabled"].(bool); ok {
				disabled = v
			}
			label := item.Label
			if !label.IsSet() {
				switch v := record["label"].(type) {
				case string:
					label = content.Text(v)
				case float64:
					label = content.Number(v)
				}
			}
			menuItems = append(menuItems, menu.Item{Key: key.String(generatedKeys[i]), Label: label, Disabled: disabled, Class: item.Class, Style: item.Style})
		}
		empty, err := configuration.EmptyContent(ctx, "Mentions", p.NotFoundContent)
		if err != nil {
			return err
		}
		if !empty.IsSet() {
			text, err := settings.Locale.Text("Empty", "description")
			if err != nil {
				return err
			}
			empty = content.Text(text)
		}
		var loadingKey string
		if e = run(ctx, "loadingKey", id, &loadingKey); e != nil {
			return e
		}
		menuItems = append(menuItems, menu.Item{Key: key.String(root + "-empty"), Label: empty, Disabled: true}, menu.Item{Key: key.String(loadingKey), Label: content.View(spin.New(spin.Props{Size: spin.Small})), Disabled: true})
		selectable := true
		candidate := menu.New(menu.Props{ID: root + "-menu", Items: menuItems})
		origin := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			menuCtx := menucontext.With(ctx, menucontext.Frame{Primitive: true, OmitDirection: true, PrefixCls: prefix + "-dropdown-menu", Selectable: &selectable, SuppressStructuralStyle: true, Mode: "vertical"})
			return candidate.Render(menuCtx, w)
		})
		body, kind, err := popupcontent.Prepare(ctx, scope, root, origin, p.PopupRender)
		if err != nil {
			return err
		}
		sources := sourcesTemplate(root, kind, body)
		rootAttrs := mergeAttrs(fieldRoot)
		if consumer {
			rootAttrs["data-antgo-token-consumer"] = "Mentions"
		}
		scope.Require("mentions")
		return template(view{P: p, ShowCount: showCount, CountView: countView, ID: id, Root: root, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Config: string(encoded), StateKey: render.StateKey(id, p.Key), Classes: initial.Classes, Value: value, ClearLabel: clearLabel, Attrs: attrs, RootAttrs: rootAttrs, State: initial.State, Disabled: disabled, AllowClear: allowClear, ClearTabIndex: clearTabIndex, Feedback: hasFeedback, ClearIcon: clearIcon, FeedbackNode: feedback, Sources: sources}).Render(control.WithoutField(ctx), w)
	})
}
func mergeAttrs(values ...templ.Attributes) templ.Attributes {
	out := templ.Attributes{}
	for _, v := range values {
		for k, x := range v {
			out[k] = x
		}
	}
	return out
}
func (v view) rootAttrs() templ.Attributes {
	return mergeAttrs(v.RootAttrs, templ.Attributes{"id": v.Root, "class": v.Classes, "data-antgo-component": "mentions", "data-antgo-input-status": v.P.Status, "data-antgo-prefix": v.Prefix, "data-antgo-reset": "false", "data-antgo-mentions-style": v.Root, "data-antgo-theme": v.Theme, "data-antgo-css-var": v.CSSVar, "data-antgo-css-var-caller": templ.Classes(v.P.Class, v.P.RootClass, v.State.ClassNames["root"]).String(), "data-antgo-props": v.Config, "data-antgo-state-key": v.StateKey, "data-antgo-semantic-owner": v.Root, "data-antgo-semantic-state": v.State.Key, "data-antgo-semantic-part": "root", "data-antgo-semantic-part-owner": v.Root})
}
func (v view) countAttrs() templ.Attributes {
	attrs := templ.Attributes{"class": templ.Classes("rc-textarea-affix-wrapper",
		templ.KV("rc-textarea-disabled", v.Disabled), templ.KV("rc-textarea-affix-wrapper-disabled", v.Disabled),
		templ.KV("rc-textarea-affix-wrapper-readonly", v.P.ReadOnly), templ.KV("rc-textarea-out-of-range", v.CountView.OutOfRange)).String()}
	if v.CountView.DataCount != nil {
		attrs["data-count"] = *v.CountView.DataCount
	}
	return attrs
}
func (v view) nativeAttrs() templ.Attributes {
	a := mergeAttrs(v.Attrs, templ.Attributes{"id": v.ID, "class": strings.TrimSpace(templ.Classes("rc-textarea", v.State.ClassNames["textarea"], templ.KV("rc-textarea-out-of-range", !v.ShowCount && v.CountView.OutOfRange)).String()), "disabled": v.Disabled, "readonly": v.P.ReadOnly, "autofocus": v.P.AutoFocus, "data-antgo-reset": "false", "data-antgo-part": "mentions-textarea", "data-antgo-semantic-part": "textarea", "data-antgo-semantic-part-owner": v.Root})
	if v.P.Placeholder != "" {
		a["placeholder"] = v.P.Placeholder
	}
	if v.P.Name != "" {
		a["name"] = v.P.Name
	}
	a["rows"] = v.P.Rows.Or(1)
	if n, ok := v.P.MaxLength.Get(); ok {
		a["maxlength"] = n
	}
	return a
}
