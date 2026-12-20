package grid

import (
	"fmt"
	"maps"
	"reflect"
	"regexp"
	"slices"
	"sort"
	"strings"

	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	schema "github.com/haokejie/antgo-ui/internal/schema/grid"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func ordered(computed semantic.Style, initial []string, local semantic.Style, numbers []string) protocol.SemanticStyle {
	properties := semanticstyles.MergeStyle(computed, local)
	names := []string{}
	for _, name := range initial {
		if _, ok := properties[name]; ok {
			names = append(names, name)
		}
	}
	other := []string{}
	for name := range properties {
		if !slices.Contains(names, name) {
			other = append(other, name)
		}
	}
	sort.Strings(other)
	names = append(names, other...)
	result := protocol.SemanticStyle{Part: "root", Properties: properties, Order: names}
	for _, name := range numbers {
		if _, overridden := local[name]; !overridden {
			result.NumberProperties = append(result.NumberProperties, name)
		}
	}
	return result
}
func rowStates(row *protocol.GridRowContext, align, justify map[string]string, style semantic.Style, prefix string) []protocol.SemanticState {
	states := make([]protocol.SemanticState, 0, len(gridcontext.Keys()))
	for _, point := range gridcontext.Keys() {
		computed := semantic.Style{}
		initial := []string{}
		numbers := []string{}
		if value, truthy := gridcontext.Value(gridcontext.Select(row.Horizontal, point), -2); truthy {
			computed["margin-inline"] = value
			initial = append(initial, "margin-inline")
		}
		// Native Row assigns rowGap even when its value is undefined.
		initial = append(initial, "row-gap")
		if gap := gridcontext.Select(row.Vertical, point); gap != nil && gap.Empty == nil {
			value, _ := gridcontext.Value(gap, 1)
			computed["row-gap"] = value
			if gap.Number != nil {
				numbers = append(numbers, "row-gap")
			}
		}
		classes := []string{}
		for _, spec := range []map[string]string{justify, align} {
			if value := responsiveValue(spec, point); value != "" {
				classes = append(classes, prefix+"-"+value)
			}
		}
		states = append(states, protocol.SemanticState{Key: point, ClassNames: map[string]string{"root": strings.Join(classes, " ")}, Styles: []protocol.SemanticStyle{ordered(computed, initial, style, numbers)}})
	}
	return states
}
func colStates(row *protocol.GridRowContext, flex string, hasFlex bool, style semantic.Style) []protocol.SemanticState {
	points := []string{"static"}
	if row != nil {
		points = gridcontext.Keys()
	}
	states := make([]protocol.SemanticState, 0, len(points))
	for _, point := range points {
		computed := semantic.Style{}
		initial := []string{}
		numbers := []string{}
		if row != nil {
			if value, truthy := gridcontext.Value(gridcontext.Select(row.Horizontal, point), 2); truthy {
				computed["padding-inline"] = value
				initial = append(initial, "padding-inline")
			}
		}
		if hasFlex {
			computed["flex"] = flex
			initial = append(initial, "flex")
			if row != nil && row.Wrap != nil && !*row.Wrap {
				computed["min-width"] = "0px"
				numbers = append(numbers, "min-width")
				initial = append(initial, "min-width")
			}
		}
		states = append(states, protocol.SemanticState{Key: point, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{ordered(computed, initial, style, numbers)}})
	}
	return states
}
func responsiveValue(spec map[string]string, point string) string {
	if len(spec) == 0 {
		return ""
	}
	if value, ok := spec["scalar"]; ok {
		return value
	}
	if point == "ssr" || point == "none" {
		return ""
	}
	base := strings.TrimSuffix(point, "-xs")
	limit := slices.Index(gridcontext.Points(), base)
	for i := limit; i >= 0; i-- {
		if i == 0 && point != "xs" && !strings.HasSuffix(point, "-xs") {
			continue
		}
		if value, ok := spec[gridcontext.Points()[i]]; ok {
			return value
		}
	}
	return ""
}

var columnPoints = append([]string{"base"}, gridcontext.Points()...)

func columnRules(prefix, root, classes string) []protocol.GridRule {
	names := strings.Fields(classes)
	rules := []protocol.GridRule{}
	for _, point := range columnPoints {
		suffix := ""
		if point != "base" {
			suffix = "-" + point
		}
		properties := map[string]string{}
		for i := 24; i >= 0; i-- {
			number := fmt.Sprint(i)
			percent, _, _ := semanticstyles.Scalar(float64(i)/24*100, "")
			percent += "%"
			if slices.Contains(names, prefix+suffix+"-"+number) {
				if i == 0 {
					properties["display"] = "none"
				} else {
					variable := gridcontext.Variable(root, "grid", "display")
					properties[variable] = "block"
					properties["display"] = "var(" + variable + ")"
					properties["flex"] = "0 0 " + percent
					properties["max-width"] = percent
				}
			}
			for _, move := range []struct{ name, property string }{{"push", "inset-inline-start"}, {"pull", "inset-inline-end"}, {"offset", "margin-inline-start"}, {"order", "order"}} {
				match := slices.Contains(names, prefix+suffix+"-"+move.name+"-"+number)
				if i == 0 && (move.name == "push" || move.name == "pull") {
					match = match || slices.Contains(names, prefix+"-"+move.name+"-0")
				}
				if match {
					value := percent
					if move.name == "order" {
						value = number
					}
					if i == 0 {
						value = "0px"
						if move.name == "push" || move.name == "pull" {
							value = "auto"
						}
						if move.name == "order" {
							value = "0"
						}
					}
					properties[move.property] = value
				}
			}
		}
		if point != "base" && slices.Contains(names, prefix+suffix+"-flex") {
			properties["flex"] = "var(" + gridcontext.Variable(root, "col", point+"-flex") + ")"
		}
		if len(properties) > 0 {
			rules = append(rules, protocol.GridRule{Point: point, Properties: properties})
		}
	}
	return rules
}

var fixedFlex = regexp.MustCompile(`^\d+(\.\d+)?(px|em|rem|%)$`)

func parseFlex(value any) (string, bool, error) {
	if value == nil {
		return "", false, nil
	}
	s, set, err := semanticstyles.Scalar(value, "")
	if err != nil {
		return "", false, err
	}
	if s == "" {
		return "", false, nil
	}
	if reflect.ValueOf(value).Kind() != reflect.String {
		return s + " " + s + " auto", set, nil
	}
	if s == "auto" {
		s = "1 1 auto"
	} else if fixedFlex.MatchString(s) {
		s = "0 0 " + s
	}
	if _, err = themecss.Value(s); err != nil {
		return "", false, err
	}
	return s, set, nil
}

func mediaProfile(token theme.Token) (map[string]float64, error) {
	result := map[string]float64{}
	for point, name := range schema.Source.MediaTokens {
		gap, err := gridcontext.Gap(token[name])
		if err != nil || gap.Number == nil {
			return nil, fmt.Errorf("grid: invalid media token %s", name)
		}
		result[point] = *gap.Number
	}
	return result, nil
}
func columnCSS(owner, prefix string, c protocol.GridConfig) (string, error) {
	selector := `[data-antgo-grid-column="` + semanticstyles.Quote(owner) + `"]`
	if c.Kind == "row" {
		selector = `[data-antgo-grid-row="` + semanticstyles.Quote(owner) + `"]`
	}
	var css strings.Builder
	selectors := []string{}
	for _, suffix := range schema.Source.ResetSelectors {
		selectors = append(selectors, selector+strings.ReplaceAll(suffix, "__PREFIX__", semanticstyles.Quote(prefix)))
	}
	css.WriteString(strings.Join(selectors, ",") + "{box-sizing:border-box}")
	allowed := schema.Source.ColumnProperties
	if c.Kind == "row" {
		allowed = []string{"flex-wrap", "justify-content", "align-items"}
	}
	for _, rule := range c.Rules {
		if c.Kind == "col" && !slices.Contains(columnPoints, rule.Point) {
			return "", fmt.Errorf("grid: unknown media point")
		}
		names := []string{}
		for name := range rule.Properties {
			if !slices.Contains(allowed, name) && name != gridcontext.Variable(c.RootPrefix, "grid", "display") {
				return "", fmt.Errorf("grid: invalid column property")
			}
			names = append(names, name)
		}
		sort.Strings(names)
		declarations := ""
		for _, name := range names {
			value, err := themecss.Value(rule.Properties[name])
			if err != nil {
				return "", err
			}
			declarations += themestyle.Escape(name) + ":" + value + ";"
		}
		target := selector
		if c.Kind == "row" {
			if !slices.Contains(gridcontext.Keys(), rule.Point) {
				return "", fmt.Errorf("grid: invalid Row point")
			}
			target += `:where([data-antgo-semantic-state="` + semanticstyles.Quote(rule.Point) + `"])`
		}
		ruleCSS := target + "{" + declarations + "}"
		if c.Kind == "col" && rule.Point != "base" && rule.Point != "xs" {
			min, ok := c.Media[rule.Point]
			if !ok {
				return "", fmt.Errorf("grid: missing media threshold")
			}
			value, _, _ := semanticstyles.Scalar(min, "px")
			ruleCSS = "@media (min-width:" + value + "){" + ruleCSS + "}"
		}
		css.WriteString(ruleCSS)
	}
	if len(c.Variables) > 0 {
		// These generated variables follow ordinary Style in native object order.
		css.WriteString(`[data-antgo-semantic-owner="` + semanticstyles.Quote(owner) + `"][data-antgo-semantic-state]` + "{")
		for _, point := range gridcontext.Points() {
			if value, ok := c.Variables[point]; ok {
				safe, err := themecss.Value(value)
				if err != nil {
					return "", err
				}
				css.WriteString(themestyle.Escape(gridcontext.Variable(c.RootPrefix, "col", point+"-flex")) + ":" + safe + ";")
			}
		}
		css.WriteString("}")
	}
	return css.String(), nil
}

func styleCopy(value semantic.Style) semantic.Style { return maps.Clone(value) }

func rowRules(prefix, base string, states []protocol.SemanticState) []protocol.GridRule {
	rules := []protocol.GridRule{}
	for _, state := range states {
		names := strings.Fields(base + " " + state.ClassNames["root"])
		p := map[string]string{}
		for _, item := range []struct{ class, property, value string }{
			{"no-wrap", "flex-wrap", "nowrap"}, {"start", "justify-content", "flex-start"}, {"center", "justify-content", "center"}, {"end", "justify-content", "flex-end"}, {"space-between", "justify-content", "space-between"}, {"space-around", "justify-content", "space-around"}, {"space-evenly", "justify-content", "space-evenly"}, {"top", "align-items", "flex-start"}, {"middle", "align-items", "center"}, {"bottom", "align-items", "flex-end"},
		} {
			if slices.Contains(names, prefix+"-"+item.class) {
				p[item.property] = item.value
			}
		}
		if len(p) > 0 {
			rules = append(rules, protocol.GridRule{Point: state.Key, Properties: p})
		}
	}
	return rules
}
func queries(token theme.Token) map[string]string {
	result := map[string]string{}
	for point, name := range schema.Source.ObserverTokens {
		value, _, _ := semanticstyles.Scalar(token[name], "px")
		kind := "min"
		if point == "xs" {
			kind = "max"
		}
		result[point] = "(" + kind + "-width: " + value + ")"
	}
	return result
}
