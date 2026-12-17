package selectbox

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/selecteval"
	"github.com/haokejie/antgo-ui/option"
	"html"
	"maps"
	"strings"
)

type resolvedSearch struct {
	enabled, filter      bool
	filterExpr, sortExpr *protocol.Expression
	onSearch             *protocol.Binding
}

func resolveSearch[T any](ctx context.Context, p *Props[T], defaults *config.SelectConfig, rawShowSearch any) (resolvedSearch, error) {
	spec, err := configuration.EncodeSelectSearch(p.ShowSearch)
	if err != nil {
		return resolvedSearch{}, err
	}
	out := resolvedSearch{enabled: p.combobox || p.Mode != Single || p.OptionsSource != nil || p.OptionsExpr.IsSet(), filter: !p.combobox && p.OptionsSource == nil && !p.OptionsExpr.IsSet()}
	if spec != nil {
		out.enabled = spec.Enabled
	}
	// Icons have their own local→Provider fallback, independent of object choice.
	local, _ := configuration.SelectSearchObject(p.ShowSearch)
	localIcons, _ := configuration.SelectSearchObject(rawShowSearch)
	var provider config.SelectSearchConfig
	if defaults != nil {
		provider, _ = configuration.SelectSearchObject(defaults.ShowSearch)
	}
	providerLegacy := content.Node{}
	if defaults != nil {
		providerLegacy = defaults.SearchIcon
	}
	for _, icon := range []content.Node{localIcons.SearchIcon, p.SearchIcon, provider.SearchIcon, providerLegacy} {
		if icon.IsSet() {
			p.SearchIcon = icon
			break
		}
	}
	if spec != nil && spec.Object {
		if spec.SearchValue != nil {
			p.SearchValue = option.Some(*spec.SearchValue)
		}
		if spec.AutoClearSearchValue != nil {
			p.AutoClearSearchValue = option.Some(*spec.AutoClearSearchValue)
		}
		if spec.OptionFilterProp != nil {
			p.OptionFilterProp = append([]string{}, spec.OptionFilterProp.Names...)
		}
		if spec.FilterOption != nil {
			p.FilterOption = *spec.FilterOption
		}
		if spec.FilterExpr != nil {
			p.FilterOption = local.FilterOption
		}
		if spec.FilterSort != nil {
			p.FilterSort = local.FilterSort
		}
		out.onSearch, err = configuration.SelectSearchEvent(ctx, p.ShowSearch)
		if err != nil {
			return out, err
		}
	}
	if p.SearchValue.IsNull() || p.AutoClearSearchValue.IsNull() {
		return out, fmt.Errorf("selectbox: invalid null search option")
	}
	filter, tree, err := configuration.SelectFilter(p.FilterOption)
	if err != nil {
		return out, err
	}
	if filter != nil {
		out.filter = *filter
	}
	out.filterExpr = tree
	out.sortExpr, err = configuration.SelectExpression(p.FilterSort)
	return out, err
}
func prepareSelection(ctx context.Context, options json.RawMessage, metadata []protocol.SelectOptionMetadata, fields protocol.SelectFieldNames, value json.RawMessage, labelInValue bool, labelProp string, multiple bool, search string, resolved resolvedSearch, props []string, rootTitle *string, tags bool, valueCodec protocol.Codec, combo ...bool) ([]selectedLabel, error) {
	if props == nil {
		props = []string{}
	}
	input, err := json.Marshal(struct {
		Options      json.RawMessage                 `json:"options"`
		Metadata     []protocol.SelectOptionMetadata `json:"optionMetadata"`
		Fields       protocol.SelectFieldNames       `json:"fieldNames"`
		ValueCodec   protocol.Codec                  `json:"valueCodec"`
		Value        json.RawMessage                 `json:"value,omitempty"`
		Multiple     bool                            `json:"multiple"`
		LabelInValue bool                            `json:"labelInValue"`
		LabelProp    string                          `json:"optionLabelProp"`
		Search       string                          `json:"search"`
		Filter       bool                            `json:"filter"`
		Props        []string                        `json:"props"`
		FilterExpr   *protocol.Expression            `json:"filterExpr,omitempty"`
		SortExpr     *protocol.Expression            `json:"sortExpr,omitempty"`
		Tags         bool                            `json:"tags"`
		RootTitle    *string                         `json:"rootTitle,omitempty"`
		Combobox     bool                            `json:"combobox,omitempty"`
	}{options, metadata, fields, valueCodec, value, multiple, labelInValue, labelProp, search, resolved.filter, props, resolved.filterExpr, resolved.sortExpr, tags, rootTitle, len(combo) > 0 && combo[0]})
	if err != nil {
		return nil, err
	}
	raw, err := selecteval.Prepare(ctx, input)
	if err != nil {
		return nil, err
	}
	var result []selectedLabel
	if err = json.Unmarshal(raw, &result); err != nil {
		return nil, err
	}
	return result, nil
}

// Resolve the actual HTML title once using templ's attribute contract, then
// freeze it for the template and the SSR value presentation. In particular a
// boolean attribute is present with an empty value, and false/nil is absent.
func prepareRootTitle(ctx context.Context, attrs templ.Attributes) (templ.Attributes, *string, error) {
	out := maps.Clone(attrs)
	var title *string
	for _, item := range attrs.Items() {
		if !strings.EqualFold(item.Key, "title") {
			continue
		}
		delete(out, item.Key)
		if title != nil {
			continue
		}
		var buffer bytes.Buffer
		if err := templ.RenderAttributes(ctx, &buffer, templ.Attributes{item.Key: item.Value}); err != nil {
			return nil, nil, err
		}
		rendered := buffer.String()
		if rendered == "" {
			continue
		}
		text := ""
		if at := strings.Index(rendered, `="`); at >= 0 {
			text = html.UnescapeString(strings.TrimSuffix(rendered[at+2:], `"`))
		}
		title = &text
	}
	if title != nil {
		out["title"] = *title
	}
	return out, title, nil
}
