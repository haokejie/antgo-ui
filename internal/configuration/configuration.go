// Package configuration owns request-local theme scopes; render stays independent
// of public config and theme APIs. App supplies its neutral event callbacks.
package configuration

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"html"
	"maps"
	"slices"

	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/appcontext"
	"github.com/haokejie/antgo-ui/internal/avatarcontext"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/floatcontext"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/layoutcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/radiocontext"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/internal/tooltipcontext"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/theme"
)

const RootScope = "antgo-theme-root"

type managerKey struct{}
type registryKey struct{}

func WithRegistry(ctx context.Context, registry *theme.Registry) context.Context {
	return context.WithValue(ctx, registryKey{}, registry)
}
func registryFrom(ctx context.Context) *theme.Registry {
	registry, _ := ctx.Value(registryKey{}).(*theme.Registry)
	return registry
}

type record struct {
	live      bool
	namespace themestyle.Namespace
	settings  protocol.ConfigResolved
	language  locale.Locale
	wire      protocol.ThemeScope
	result    theme.Resolved
	fragment  string
	created   bool
}
type resolution struct {
	value theme.Resolved
	wire  *protocol.ThemeResolved
}

type Manager struct {
	registry *theme.Registry
	records  map[string]record
	order    []string
	regions  map[string]string
	layouts  map[string]protocol.LayoutContext
	memo     map[string]resolution
	results  map[string]*protocol.ThemeResolved
}

func From(ctx context.Context) (*Manager, error) {
	value, ok := ctx.Value(managerKey{}).(*Manager)
	if !ok {
		return nil, fmt.Errorf("config: missing request configuration")
	}
	return value, nil
}
func Initialize(ctx context.Context, config theme.Config, settings protocol.ConfigSpec, explicit ...bool) (context.Context, *Manager, error) {
	m := &Manager{registry: registryFrom(ctx), records: map[string]record{}, regions: map[string]string{}, memo: map[string]resolution{}}
	ctx = context.WithValue(ctx, managerKey{}, m)
	if err := m.add(ctx, RootScope, "", "", config, settings, "", true, len(explicit) > 0 && explicit[0]); err != nil {
		return ctx, nil, err
	}
	next, err := withTooltipGroup(render.WithTheme(ctx, RootScope), RootScope, settings)
	return next, m, err
}

// Only a local unique=true creates a provider. Replacing the Tooltip defaults
// object, unique=false, or changing theme never removes an outer provider.
func withTooltipGroup(ctx context.Context, id string, settings protocol.ConfigSpec) (context.Context, error) {
	if settings.Tooltip != nil && settings.Tooltip.Unique != nil && *settings.Tooltip.Unique {
		metadata, err := render.TooltipProviderContext(ctx)
		if err != nil {
			return ctx, err
		}
		return tooltipcontext.WithProvider(ctx, "config:"+id, ctx, metadata), nil
	}
	return ctx, nil
}
func (m *Manager) add(ctx context.Context, id, parent, owner string, config theme.Config, preferences protocol.ConfigSpec, fragment string, created bool, explicit bool) error {
	if !themecss.ValidID(id) {
		return fmt.Errorf("config: invalid scope id %q", id)
	}
	previousRecord, exists := m.records[id]
	// An endpoint may declare both a parent and a nested Region. Its request
	// then includes scopes that the parent fragment is about to rebuild.
	// Only restored scopes owned by that rendered Region chain can be replaced;
	// the existing style-ID reservation remains authoritative for this response.
	replacing := exists && created && !previousRecord.created && fragment != "" && previousRecord.wire.Definition.Owner != "" && render.WithinRegion(ctx, previousRecord.wire.Definition.Owner)
	if exists && !replacing {
		return fmt.Errorf("config: duplicate scope id %q", id)
	}
	if id == RootScope && (parent != "" || owner != "") || id != RootScope && parent == "" {
		return fmt.Errorf("config: invalid root or parent scope")
	}
	var previous *theme.Resolved
	var parentSettings *protocol.ConfigResolved
	var parentNamespace *themestyle.Namespace
	if parent != "" {
		record, ok := m.records[parent]
		if !ok {
			return fmt.Errorf("config: unknown parent scope %s", parent)
		}
		previous = &record.result
		parentSettings = &record.settings
		parentNamespace = &record.namespace
	}
	if preferences.Alert != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Alert.Semantic, "Alert"); err != nil {
			return err
		}
		nodes := []*protocol.ContentNode{preferences.Alert.CloseIcon, preferences.Alert.SuccessIcon, preferences.Alert.InfoIcon, preferences.Alert.WarningIcon, preferences.Alert.ErrorIcon}
		if preferences.Alert.Close != nil {
			nodes = append(nodes, preferences.Alert.Close.Icon)
		}
		for _, node := range nodes {
			if node != nil && node.Ref != nil {
				if err := contents.Registry(ctx).Validate(content.Ref{Name: node.Ref.Name, Registry: node.Ref.Registry}); err != nil {
					return err
				}
			}
		}
	}
	if preferences.Breadcrumb != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Breadcrumb.Semantic, "Breadcrumb"); err != nil {
			return err
		}
		for _, raw := range []*protocol.ContentNode{preferences.Breadcrumb.Separator, preferences.Breadcrumb.DropdownIcon} {
			node, err := contents.Decode(raw)
			if err != nil {
				return err
			}
			if node.Kind() == "ref" {
				if err := contents.Registry(ctx).Validate(node.Reference()); err != nil {
					return err
				}
			}
		}
	}
	if preferences.Menu != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Menu.Semantic, "Menu"); err != nil {
			return err
		}
		if ref := preferences.Menu.ExpandIcon; ref != nil {
			if err := contents.Registry(ctx).ValidateRoot(content.Ref{Name: ref.Name, Registry: ref.Registry}); err != nil {
				return err
			}
		}
	}
	if preferences.Collapse != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Collapse.Semantic, "Collapse"); err != nil {
			return err
		}
		if ref := preferences.Collapse.ExpandIcon; ref != nil {
			if err := contents.Registry(ctx).ValidateRoot(content.Ref{Name: ref.Name, Registry: ref.Registry}); err != nil {
				return err
			}
		}
	}
	if preferences.Tag != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Tag.Semantic, "Tag"); err != nil {
			return err
		}
		if preferences.Tag.CloseIcon != nil && preferences.Tag.CloseIcon.Ref != nil {
			ref := preferences.Tag.CloseIcon.Ref
			if err := contents.Registry(ctx).Validate(content.Ref{Name: ref.Name, Registry: ref.Registry}); err != nil {
				return err
			}
		}
		if preferences.Tag.CloseRenderer != nil {
			ref := preferences.Tag.CloseRenderer
			if err := contents.Registry(ctx).ValidateRoot(content.Ref{Name: ref.Name, Registry: ref.Registry}); err != nil {
				return err
			}
		}
	}
	if preferences.Spin != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Spin.Semantic, "Spin"); err != nil {
			return err
		}

		spinDefaults, err := DecodeSpin(preferences.Spin)
		if err != nil {
			return err
		}
		node, empty := SpinChoice(spinDefaults)
		if err := ValidateSpinDefault(node, empty, contents.Registry(ctx)); err != nil {
			return err
		}
	}
	if preferences.Space != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Space.Semantic, "Space"); err != nil {
			return err
		}
	}
	if preferences.Empty != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Empty.Semantic, "Empty"); err != nil {
			return err
		}
		if err := contents.ValidateImage(ctx, preferences.Empty.Image); err != nil {
			return err
		}
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Switch, "Switch"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Divider, "Divider"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Skeleton, "Skeleton"); err != nil {
		return err
	}
	if preferences.Pagination != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Pagination.Semantic, "Pagination"); err != nil {
			return err
		}
	}
	if preferences.Drawer != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Drawer.Semantic, "Drawer"); err != nil {
			return err
		}
		nodes := []*protocol.ContentNode{preferences.Drawer.CloseIcon}
		if preferences.Drawer.Closable != nil {
			nodes = append(nodes, preferences.Drawer.Closable.CloseIcon)
		}
		for _, node := range nodes {
			if node != nil && node.Ref != nil {
				if err := contents.Registry(ctx).Validate(content.Ref{Name: node.Ref.Name, Registry: node.Ref.Registry}); err != nil {
					return err
				}
			}
		}
	}
	if preferences.Modal != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Modal.Semantic, "Modal"); err != nil {
			return err
		}
		nodes := []*protocol.ContentNode{preferences.Modal.CloseIcon, preferences.Modal.InfoIcon, preferences.Modal.SuccessIcon, preferences.Modal.ErrorIcon, preferences.Modal.WarningIcon}
		if preferences.Modal.Closable != nil {
			nodes = append(nodes, preferences.Modal.Closable.CloseIcon)
		}
		for _, node := range nodes {
			if node != nil && node.Ref != nil {
				if err := contents.Registry(ctx).Validate(content.Ref{Name: node.Ref.Name, Registry: node.Ref.Registry}); err != nil {
					return err
				}
			}
		}
	}
	if preferences.Popconfirm != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Popconfirm.Semantic, "Popconfirm"); err != nil {
			return err
		}
	}
	if preferences.Popover != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Popover.Semantic, "Popover"); err != nil {
			return err
		}
	}
	if preferences.Tooltip != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Tooltip.Semantic, "Tooltip"); err != nil {
			return err
		}
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Badge, "Badge"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Ribbon, "Ribbon"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Checkbox, "Checkbox"); err != nil {
		return err
	}
	if err := validateFormReferences(ctx, preferences.FormPresentation); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Radio, "Radio"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Progress, "Progress"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Result, "Result"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Descriptions, "Descriptions"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Segmented, "Segmented"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Slider, "Slider"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Tree, "Tree"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Masonry, "Masonry"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Listy, "Listy"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Typography, "Typography"); err != nil {
		return err
	}
	if err := validateImageReferences(ctx, preferences.Image); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Message, "Message"); err != nil {
		return err
	}
	if err := validateNotificationReferences(ctx, preferences.Notification); err != nil {
		return err
	}
	if err := validateUploadReferences(ctx, preferences.Upload); err != nil {
		return err
	}
	if err := validateMentionsReferences(ctx, preferences.Mentions); err != nil {
		return err
	}
	if err := validateDatePickerReferences(ctx, preferences.DatePicker); err != nil {
		return err
	}
	if err := validateTimePickerReferences(ctx, preferences.TimePicker); err != nil {
		return err
	}
	if err := validateColorPickerReferences(ctx, preferences.ColorPicker); err != nil {
		return err
	}
	if err := validateCascaderReferences(ctx, preferences.Cascader); err != nil {
		return err
	}
	if err := validateTreeSelectReferences(ctx, preferences.TreeSelect); err != nil {
		return err
	}
	if err := validateTableReferences(ctx, preferences.Table); err != nil {
		return err
	}
	if err := validateRangePickerReferences(ctx, preferences.RangePicker); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Calendar, "Calendar"); err != nil {
		return err
	}
	if err := validateTourReferences(ctx, preferences.Tour); err != nil {
		return err
	}
	if err := validateTransferReferences(ctx, preferences.Transfer); err != nil {
		return err
	}
	floatIcons := []*protocol.ContentNode{}
	if preferences.FloatButton != nil {
		floatIcons = append(floatIcons, preferences.FloatButton.BackTopIcon)
	}
	if preferences.FloatButtonGroup != nil {
		floatIcons = append(floatIcons, preferences.FloatButtonGroup.CloseIcon)
	}
	for _, icon := range floatIcons {
		node, err := contents.Decode(icon)
		if err != nil {
			return err
		}
		if node.Kind() == "ref" {
			if err := contents.Registry(ctx).Validate(node.Reference()); err != nil {
				return err
			}
		}
	}
	if preferences.FloatButtonGroup != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.FloatButtonGroup.Semantic, "FloatButtonGroup"); err != nil {
			return err
		}
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Splitter, "Splitter"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Steps, "Steps"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Timeline, "Timeline"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Qrcode, "QRCode"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Statistic, "Statistic"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Dropdown, "Dropdown"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.Anchor, "Anchor"); err != nil {
		return err
	}
	if preferences.Tabs != nil {
		nodes := []*protocol.ContentNode{preferences.Tabs.AddIcon, preferences.Tabs.RemoveIcon, preferences.Tabs.MoreIcon}
		if preferences.Tabs.More != nil {
			nodes = append(nodes, preferences.Tabs.More.Icon)
		}
		for _, node := range nodes {
			n, err := contents.Decode(node)
			if err != nil {
				return err
			}
			if n.Kind() == "ref" {
				if err = contents.Registry(ctx).Validate(n.Reference()); err != nil {
					return err
				}
			}
		}

		if err := semanticstyles.ValidateReference(ctx, &preferences.Tabs.Semantic, "Tabs"); err != nil {
			return err
		}
	}
	if preferences.Otp != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Otp.Semantic, "OTP"); err != nil {
			return err
		}
	}
	if preferences.TextArea != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.TextArea.Semantic, "TextArea"); err != nil {
			return err
		}
		if clear := preferences.TextArea.AllowClear; clear != nil {
			node, err := contents.Decode(clear.Icon)
			if err != nil {
				return err
			}
			if node.Kind() == "ref" {
				if err := contents.Registry(ctx).Validate(node.Reference()); err != nil {
					return err
				}
			}
		}
	}
	if preferences.InputPassword != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.InputPassword.Semantic, "InputPassword"); err != nil {
			return err
		}
		if icons := preferences.InputPassword.Icons; icons != nil {
			for _, icon := range []*protocol.ContentNode{icons.Hidden, icons.Visible} {
				n, err := contents.Decode(icon)
				if err != nil {
					return err
				}
				if n.Kind() == "ref" {
					if err = contents.Registry(ctx).Validate(n.Reference()); err != nil {
						return err
					}
				}
			}
		}
	}
	if preferences.Button != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Button.Semantic, "Button"); err != nil {
			return err
		}
		node, err := contents.Decode(preferences.Button.LoadingIcon)
		if err != nil {
			return err
		}
		if node.Kind() == "ref" {
			if err := contents.Registry(ctx).Validate(node.Reference()); err != nil {
				return err
			}
		}
	}
	if preferences.InputSearch != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.InputSearch.Semantic, "InputSearch"); err != nil {
			return err
		}
		n, err := contents.Decode(preferences.InputSearch.SearchIcon)
		if err != nil {
			return err
		}
		if n.Kind() == "ref" {
			if err = contents.Registry(ctx).Validate(n.Reference()); err != nil {
				return err
			}
		}
	}

	if preferences.Select != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Select.Semantic, "Select"); err != nil {
			return err
		}
		nodes := []*protocol.ContentNode{preferences.Select.ClearIcon, preferences.Select.LoadingIcon, preferences.Select.MenuItemSelectedIcon, preferences.Select.RemoveIcon, preferences.Select.SuffixIcon, preferences.Select.SearchIcon}
		if preferences.Select.AllowClear != nil {
			nodes = append(nodes, preferences.Select.AllowClear.Icon)
		}
		for _, raw := range nodes {
			n, err := contents.Decode(raw)
			if err != nil {
				return err
			}
			if n.Kind() == "ref" {
				if err = contents.Registry(ctx).Validate(n.Reference()); err != nil {
					return err
				}
			}
		}
	}
	if preferences.Input != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Input.Semantic, "Input"); err != nil {
			return err
		}
		if clear := preferences.Input.AllowClear; clear != nil && clear.Icon != nil {
			n, err := contents.Decode(clear.Icon)
			if err != nil {
				return err
			}
			if n.Kind() == "ref" {
				if err = contents.Registry(ctx).Validate(n.Reference()); err != nil {
					return err
				}
			}
		}
	}
	if preferences.InputNumber != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.InputNumber.Semantic, "InputNumber"); err != nil {
			return err
		}
		if clear := preferences.InputNumber.AllowClear; clear != nil && clear.Icon != nil {
			n, err := contents.Decode(clear.Icon)
			if err != nil {
				return err
			}
			if n.Kind() == "ref" {
				if err = contents.Registry(ctx).Validate(n.Reference()); err != nil {
					return err
				}
			}
		}
	}
	if preferences.Card != nil {
		if err := semanticstyles.ValidateReference(ctx, &preferences.Card.Semantic, "Card"); err != nil {
			return err
		}
	}
	if err := semanticstyles.ValidateReference(ctx, preferences.CardMeta, "CardMeta"); err != nil {
		return err
	}
	settings, err := resolveSettings(preferences, parentSettings)
	if err != nil {
		return err
	}
	languageData, err := json.Marshal(settings.Locale)
	if err != nil {
		return err
	}
	var language locale.Locale
	if err = json.Unmarshal(languageData, &language); err != nil {
		return err
	}
	data, err := config.MarshalJSON()
	if err != nil {
		return err
	}
	spec, err := protocol.Decode[protocol.ThemeSpec]("ThemeSpec", data)
	if err != nil {
		return err
	}
	if !explicit && spec.CssVar != nil {
		return fmt.Errorf("theme: cssVar requires an explicit theme definition")
	}
	namespace, err := themestyle.Resolve(id, settings.PrefixCls, explicit, spec.CssVar, parentNamespace)
	if err != nil {
		return err
	}
	var parentData []byte
	if previous != nil {
		parentData, err = previous.Effective.MarshalJSON()
		if err != nil {
			return err
		}
	}
	memoKey := string(parentData) + "\x00" + string(data)
	cached, ok := m.memo[memoKey]
	if !ok {
		result, err := m.registry.Resolve(config, previous)
		if err != nil {
			return err
		}
		if err = themecss.Validate(id, id == RootScope, result.Token, func(name string) map[string]any { return result.Components[name] }, namespace); err != nil {
			return err
		}
		wireResult := result
		if !devwarning.Enabled(ctx) {
			wireResult.TokenWarnings = nil
		}
		raw, err := json.Marshal(wireResult)
		if err != nil {
			return err
		}
		// A page can reach the same complete result through different providers.
		// Compare the actual output, including custom Go algorithms and warnings.
		resolved := m.results[string(raw)]
		if resolved == nil {
			decoded, err := protocol.Decode[protocol.ThemeResolved]("ThemeResolved", raw)
			if err != nil {
				return err
			}
			resolved = &decoded
			if m.results == nil {
				m.results = make(map[string]*protocol.ThemeResolved)
			}
			m.results[string(raw)] = resolved
		}
		cached = resolution{value: result, wire: resolved}
		m.memo[memoKey] = cached
	}
	result, resolved := cached.value, cached.wire
	inherit, explicitInherit := config.Inherit.Get()
	live := m.records[parent].live && (!explicitInherit || inherit)
	if live {
		if err := validateLiveAlgorithms(result.Effective); err != nil {
			return err
		}
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	if !replacing {
		if err = scope.ClaimID(themecss.StyleID(id)); err != nil {
			return err
		}
	}
	m.records[id] = record{live: live, namespace: namespace, wire: protocol.ThemeScope{Definition: protocol.ThemeDefinition{Id: id, Parent: parent, Owner: owner, Spec: spec, Config: preferences, ExplicitTheme: &explicit}, Result: resolved}, result: result, settings: settings, language: language, fragment: fragment, created: created}
	if !replacing {
		m.order = append(m.order, id)
	}
	return nil
}
func (m *Manager) Register(ctx context.Context, id string, config theme.Config, settings protocol.ConfigSpec, explicit ...bool) (context.Context, error) {
	parent, err := render.ThemeID(ctx)
	if err != nil {
		return ctx, err
	}
	fragment := render.FragmentID(ctx)
	if err = m.add(ctx, id, parent, render.RegionID(ctx), config, settings, fragment, true, len(explicit) > 0 && explicit[0]); err != nil {
		return ctx, err
	}
	return withTooltipGroup(render.WithTheme(ctx, id), id, settings)
}
func (m *Manager) All() []protocol.ThemeScope {
	result := make([]protocol.ThemeScope, 0, len(m.order))
	// References are page-local. Event fragments always carry full results.
	first := make(map[*protocol.ThemeResolved]string)
	for _, id := range m.order {
		scope := m.records[id].wire
		if from, ok := first[scope.Result]; ok {
			scope.ResultFrom = &from
			scope.Result = nil
		} else {
			first[scope.Result] = id
		}
		result = append(result, scope)
	}
	return result
}
func (m *Manager) Styles(nonce string, resources []string) ([]byte, error) {
	used := map[string]bool{}
	for _, id := range resources {
		used[id] = true
	}
	var out bytes.Buffer
	for _, id := range m.order {
		record := m.records[id]
		namespace := record.namespace
		definition := record.wire.Definition
		if parent, ok := m.records[definition.Parent]; ok && !*definition.ExplicitTheme && parent.namespace.Prefix == namespace.Prefix {
			namespace.Key = ""
		}
		css, err := themecss.Serialize(id, id == RootScope, record.result.Token, func(name string) map[string]any {
			if used[themecss.ComponentResource(name)] {
				return record.result.Components[name]
			}
			return nil
		}, namespace)
		if err != nil {
			return nil, err
		}
		fmt.Fprintf(&out, `<style id="%s" data-antgo-theme-style="%s"`, themecss.StyleID(id), id)
		if nonce != "" {
			fmt.Fprintf(&out, ` nonce="%s"`, html.EscapeString(nonce))
		}
		out.WriteByte('>')
		out.WriteString(css)
		out.WriteString("</style>")
	}
	return out.Bytes(), nil
}

func currentRecord(ctx context.Context) (record, error) {
	m, err := From(ctx)
	if err != nil {
		return record{}, err
	}
	id, err := render.ThemeID(ctx)
	if err != nil {
		return record{}, err
	}
	r, ok := m.records[id]
	if !ok {
		return record{}, fmt.Errorf("config: unknown scope %s", id)
	}
	return r, nil
}

// Style is a read-only view for internal renderers. Its token maps belong to
// the request. Never mutate them or pass them to application callbacks.
type Style struct {
	Hash        string
	ZeroRuntime bool
	Token       theme.Token
	Components  map[string]theme.Token
}

func CurrentStyle(ctx context.Context) (Style, error) {
	r, err := currentRecord(ctx)
	if err != nil {
		return Style{}, err
	}
	effective := r.result.Effective
	return Style{
		Hash:        themestyle.HashClass(r.namespace.Prefix, effective.Hashed.Or(true), devwarning.Enabled(ctx)),
		ZeroRuntime: effective.ZeroRuntime.Or(false),
		Token:       r.result.Token,
		Components:  r.result.Components,
	}, nil
}

func Current(ctx context.Context) (theme.Resolved, error) {
	record, err := currentRecord(ctx)
	if err != nil {
		return theme.Resolved{}, err
	}
	// Tokens contain validated scalar values. Copy only the mutable containers,
	// keeping caller-owned snapshots independent of the request's theme graph.
	result := record.result
	result.Token = maps.Clone(result.Token)
	result.Components = maps.Clone(result.Components)
	for name, token := range result.Components {
		result.Components[name] = maps.Clone(token)
	}
	result.TokenWarnings = maps.Clone(result.TokenWarnings)
	for name, warnings := range result.TokenWarnings {
		result.TokenWarnings[name] = slices.Clone(warnings)
	}
	effective := &result.Effective
	effective.Token = maps.Clone(effective.Token)
	effective.Algorithm = slices.Clone(effective.Algorithm)
	effective.Components = maps.Clone(effective.Components)
	for name, component := range effective.Components {
		component.Token = maps.Clone(component.Token)
		component.Algorithms = slices.Clone(component.Algorithms)
		effective.Components[name] = component
	}
	if effective.CSSVar != nil {
		css := *effective.CSSVar
		effective.CSSVar = &css
	}
	return result, nil
}

// DeclaredSize preserves the absent ConfigProvider size. Components whose
// upstream default is undefined must not consume the legacy middle default.
func DeclaredSize(ctx context.Context) (Size, error) {
	m, err := From(ctx)
	if err != nil {
		return "", err
	}
	id, err := render.ThemeID(ctx)
	if err != nil {
		return "", err
	}
	for id != "" {
		r, ok := m.records[id]
		if !ok {
			return "", fmt.Errorf("config: unknown scope %s", id)
		}
		if size := r.wire.Definition.Config.Size; size != nil {
			return Size(*size), nil
		}
		id = r.wire.Definition.Parent
	}
	return "", nil
}

func Restore(ctx context.Context, envelope protocol.Envelope) (context.Context, error) {
	if envelope.Context == nil {
		if len(envelope.Regions) > 0 {
			return ctx, fmt.Errorf("config: missing Region theme context")
		}
		next, _, err := Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
		return next, err
	}
	contextData := envelope.Context
	if len(contextData.Layouts) != len(envelope.Regions) {
		return ctx, fmt.Errorf("layout: Region metadata mismatch")
	}
	layouts := make(map[string]protocol.LayoutContext, len(contextData.Layouts))
	for id, layout := range contextData.Layouts {
		if _, ok := envelope.Regions[id]; !ok {
			return ctx, fmt.Errorf("layout: undeclared Region")
		}
		var err error
		layout, err = validateLayoutContext(layout)
		if err != nil {
			return ctx, err
		}
		layouts[id] = layout
	}

	var originLayout *protocol.LayoutContext
	if contextData.OriginLayout != nil {
		frame, err := validateLayoutContext(*contextData.OriginLayout)
		if err != nil {
			return ctx, err
		}
		originLayout = &frame
	}

	if len(contextData.Regions) != len(envelope.Regions) {
		return ctx, fmt.Errorf("config: Region context metadata mismatch")
	}
	for id := range envelope.Regions {
		if contextData.Regions[id] == "" {
			return ctx, fmt.Errorf("config: missing theme for Region %s", id)
		}
	}
	definitions := map[string]protocol.ThemeDefinition{}
	for _, definition := range contextData.Scopes {
		if _, exists := definitions[definition.Id]; exists {
			return ctx, fmt.Errorf("config: duplicate context scope")
		}
		definitions[definition.Id] = definition
		if contextData.Revisions[definition.Id] < 1 {
			return ctx, fmt.Errorf("config: invalid context scope revision")
		}
	}
	if len(contextData.Revisions) != len(definitions) {
		return ctx, fmt.Errorf("config: scope revision metadata mismatch")
	}
	if _, exists := definitions[RootScope]; !exists {
		return ctx, fmt.Errorf("config: missing root theme")
	}
	registry := registryFrom(ctx)
	if contextData.Registry != registry.Stamp() {
		return ctx, fmt.Errorf("config: theme registry mismatch")
	}
	m := &Manager{registry: registry, records: map[string]record{}, regions: contextData.Regions, layouts: layouts, memo: map[string]resolution{}}
	ctx = context.WithValue(ctx, managerKey{}, m)
	visiting := map[string]bool{}
	var visit func(string, int) error
	visit = func(id string, depth int) error {
		if _, ok := m.records[id]; ok {
			return nil
		}
		if depth > 64 || visiting[id] {
			return fmt.Errorf("config: cyclic/deep theme context")
		}
		definition, ok := definitions[id]
		if !ok {
			return fmt.Errorf("config: missing parent theme %s", id)
		}
		visiting[id] = true
		if definition.Parent != "" {
			if err := visit(definition.Parent, depth+1); err != nil {
				return err
			}
		}
		raw, err := protocol.Marshal("ThemeSpec", definition.Spec)
		if err != nil {
			return err
		}
		var config theme.Config
		if err = json.Unmarshal(raw, &config); err != nil {
			return err
		}
		if err = m.add(ctx, id, definition.Parent, definition.Owner, config, definition.Config, "", false, definition.ExplicitTheme != nil && *definition.ExplicitTheme); err != nil {
			return err
		}
		delete(visiting, id)
		return nil
	}
	for _, definition := range contextData.Scopes {
		if err := visit(definition.Id, 0); err != nil {
			return ctx, err
		}
	}
	if _, ok := m.records[contextData.Origin]; !ok {
		return ctx, fmt.Errorf("config: missing origin theme")
	}
	for _, id := range contextData.Regions {
		if _, ok := m.records[id]; !ok {
			return ctx, fmt.Errorf("config: missing Region theme")
		}
	}
	for _, frame := range contextData.Layouts {
		if frame.TooltipProvider != nil {
			if _, ok := m.records[frame.TooltipProvider.Theme]; !ok {
				return ctx, fmt.Errorf("tooltip: missing Provider theme")
			}
		}
	}
	ctx = render.WithTheme(ctx, contextData.Origin)
	var err error
	if originLayout != nil {
		if provider := originLayout.TooltipProvider; provider != nil {
			if _, ok := m.records[provider.Theme]; !ok {
				return ctx, fmt.Errorf("tooltip: missing origin Provider theme")
			}
		}
		ctx, err = restoreLayoutContext(ctx, *originLayout)
		if err != nil {
			return ctx, err
		}
	}
	return ctx, nil
}

// RootContext removes local layout and identity while retaining the current request.
func RootContext(ctx context.Context) (context.Context, error) {
	m, err := From(ctx)
	if err != nil {
		return ctx, err
	}
	root, ok := m.records[RootScope]
	if !ok {
		return ctx, fmt.Errorf("config: missing root theme")
	}
	ctx = render.WithIdentityFrom(ctx, context.Background())
	ctx, err = restoreLayoutContext(render.WithTheme(ctx, RootScope), protocol.LayoutContext{})
	if err != nil {
		return ctx, err
	}
	return withTooltipGroup(ctx, RootScope, root.wire.Definition.Config)
}

func FragmentContext(ctx context.Context, id string) (context.Context, error) {
	m, err := From(ctx)
	if err != nil {
		return ctx, err
	}
	themeID, ok := m.regions[id]
	if !ok {
		return ctx, fmt.Errorf("config: missing target Region theme %s", id)
	}
	ctx, err = restoreLayoutContext(render.WithTheme(ctx, themeID), m.layouts[id])
	if err != nil {
		return ctx, err
	}
	return render.WithFragment(ctx, id), nil
}

func validateLayoutContext(layout protocol.LayoutContext) (protocol.LayoutContext, error) {
	if _, err := appcontext.FromWire(layout.App); err != nil {
		return protocol.LayoutContext{}, err
	}
	if layout.TooltipProvider != nil {
		if _, err := appcontext.FromWire(layout.TooltipProvider.App); err != nil {
			return protocol.LayoutContext{}, err
		}
	}
	if err := layoutcontext.Validate(layout.Layout, layout.Sider); err != nil {
		return protocol.LayoutContext{}, err
	}
	if err := floatcontext.Validate(layout.FloatGroup); err != nil {
		return protocol.LayoutContext{}, err
	}
	if err := anchorcontext.Validate(layout.Anchor); err != nil {
		return protocol.LayoutContext{}, err
	}
	if err := gridcontext.Validate(layout.Grid); err != nil {
		return protocol.LayoutContext{}, err
	}
	if err := avatarcontext.Validate(layout.Avatar); err != nil {
		return protocol.LayoutContext{}, err
	}
	if err := variantcontext.Validate(layout.FormVariant); err != nil {
		return protocol.LayoutContext{}, err
	}
	if err := radiocontext.Validate(layout.Radio); err != nil {
		return protocol.LayoutContext{}, err
	}
	if layout.Radio != nil {
		if _, err := Prefix("", "", layout.Radio.Prefix); err != nil {
			return protocol.LayoutContext{}, err
		}
	}
	if (layout.TooltipUnique == "") != (layout.TooltipProvider == nil) {
		return protocol.LayoutContext{}, fmt.Errorf("tooltip: missing or unexpected Provider context")
	}
	if provider := layout.TooltipProvider; provider != nil {
		if err := layoutcontext.Validate(provider.Layout, provider.Sider); err != nil {
			return protocol.LayoutContext{}, err
		}
		if err := floatcontext.Validate(provider.FloatGroup); err != nil {
			return protocol.LayoutContext{}, err
		}
		if err := anchorcontext.Validate(provider.Anchor); err != nil {
			return protocol.LayoutContext{}, err
		}
		if err := gridcontext.Validate(provider.Grid); err != nil {
			return protocol.LayoutContext{}, err
		}
		if err := avatarcontext.Validate(provider.Avatar); err != nil {
			return protocol.LayoutContext{}, err
		}
		if err := variantcontext.Validate(provider.FormVariant); err != nil {
			return protocol.LayoutContext{}, err
		}
		if err := radiocontext.Validate(provider.Radio); err != nil {
			return protocol.LayoutContext{}, err
		}
		if provider.Radio != nil {
			if _, err := Prefix("", "", provider.Radio.Prefix); err != nil {
				return protocol.LayoutContext{}, err
			}
		}
	}
	if err := compact.Validate(layout.Compact); err != nil {
		return protocol.LayoutContext{}, err
	}
	layout.Anchor = anchorcontext.Clone(layout.Anchor)
	if layout.TooltipProvider != nil {
		provider := *layout.TooltipProvider
		provider.Anchor = anchorcontext.Clone(provider.Anchor)
		layout.TooltipProvider = &provider
	}
	return layout, nil
}

func restoreLayoutContext(ctx context.Context, frame protocol.LayoutContext) (context.Context, error) {
	ctx, err := appcontext.Restore(ctx, frame.App)
	if err != nil {
		return ctx, err
	}
	ctx = compact.With(ctx, frame.Compact)
	ctx = gridcontext.With(ctx, frame.Grid)
	ctx = floatcontext.With(ctx, frame.FloatGroup)
	ctx = anchorcontext.With(ctx, frame.Anchor)
	ctx = layoutcontext.WithLayout(ctx, frame.Layout)
	ctx = layoutcontext.WithSider(ctx, frame.Sider)
	ctx = radiocontext.With(ctx, frame.Radio)
	ctx = avatarcontext.With(ctx, frame.Avatar)
	ctx = variantcontext.With(ctx, frame.FormVariant)
	ctx = tooltipcontext.With(ctx, "")
	if provider := frame.TooltipProvider; provider != nil {
		origin := render.WithTheme(ctx, provider.Theme)
		origin = gridcontext.With(origin, provider.Grid)
		origin = floatcontext.With(origin, provider.FloatGroup)
		origin = anchorcontext.With(origin, provider.Anchor)
		origin = layoutcontext.WithLayout(origin, provider.Layout)
		origin = layoutcontext.WithSider(origin, provider.Sider)
		origin = radiocontext.With(origin, provider.Radio)
		origin = avatarcontext.With(origin, provider.Avatar)
		origin = variantcontext.With(origin, provider.FormVariant)
		origin, err = appcontext.Restore(origin, provider.App)
		if err != nil {
			return ctx, err
		}
		ctx = tooltipcontext.WithProvider(ctx, frame.TooltipUnique, origin, *provider)
	}
	return ctx, nil
}

func FragmentThemes(ctx context.Context, id string) ([]protocol.ThemeScope, error) {
	m, err := From(ctx)
	if err != nil {
		return nil, err
	}
	result := []protocol.ThemeScope{}
	for _, scopeID := range m.order {
		record := m.records[scopeID]
		if record.created && record.fragment == id {
			result = append(result, record.wire)
		}
	}
	return result, nil
}

func CurrentNamespace(ctx context.Context) (themestyle.Namespace, error) {
	r, err := currentRecord(ctx)
	return r.namespace, err
}
