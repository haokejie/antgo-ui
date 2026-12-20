package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"strconv"
	"strings"
	"unicode"
)

// Input descriptors only, independently captured from the fixed upstream.
// Expected computed values remain exclusively in tests/conformance/tag.json.
//
//go:embed tag-audit.json
var tagAuditJSON string

type tagAuditInput struct {
	ID, Kind                string
	Props                   map[string]json.RawMessage
	Provider, InnerProvider map[string]json.RawMessage
	Icon, CloseIcon         string
	Children                json.RawMessage
}
type tagAuditCase struct {
	Theme string
	Input tagAuditInput
}

var tagAuditCases = func() map[string]tagAuditCase {
	var cases map[string]tagAuditCase
	if err := json.Unmarshal([]byte(tagAuditJSON), &cases); err != nil {
		panic(err)
	}
	return cases
}()

func TagNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		c, ok := tagAuditCases[id]
		if !ok {
			return fmt.Errorf("tag audit: unknown native case %s", id)
		}
		node, err := TagAuditInput(c.Input, c.Theme)
		if err != nil {
			return err
		}
		return tagAuditHost(node).Render(ctx, w)
	})
}
func auditStyle(raw json.RawMessage) semantic.Style {
	var values map[string]any
	_ = json.Unmarshal(raw, &values)
	result := semantic.Style{}
	for name, v := range values {
		var k strings.Builder
		for _, r := range name {
			if unicode.IsUpper(r) {
				k.WriteByte('-')
				k.WriteRune(unicode.ToLower(r))
			} else {
				k.WriteRune(r)
			}
		}
		text, ok := v.(string)
		if !ok {
			if n, ok := v.(float64); ok {
				text = strconv.FormatFloat(n, 'f', -1, 64)
				if name != "fontWeight" && name != "lineHeight" && name != "opacity" && name != "zIndex" && name != "flexGrow" && name != "flexShrink" && name != "order" {
					text += "px"
				}
			}
		}
		result[k.String()] = text
	}
	return result
}
func auditStyles(raw json.RawMessage) semantic.Styles {
	var values map[string]json.RawMessage
	_ = json.Unmarshal(raw, &values)
	result := semantic.Styles{}
	for part, v := range values {
		result[part] = auditStyle(v)
	}
	return result
}
func auditClasses(raw json.RawMessage) semantic.ClassNames {
	var result semantic.ClassNames
	_ = json.Unmarshal(raw, &result)
	return result
}
func auditString(raw json.RawMessage) string {
	var result string
	_ = json.Unmarshal(raw, &result)
	return result
}
func auditBool(props map[string]json.RawMessage, name string) option.Value[bool] {
	v, ok := props[name]
	if !ok {
		return option.Value[bool]{}
	}
	if string(v) == "null" {
		return option.Null[bool]()
	}
	var result bool
	if json.Unmarshal(v, &result) != nil {
		return option.Some(true)
	}
	return option.Some(result)
}
func auditContent(raw json.RawMessage) content.Node {
	if len(raw) == 0 {
		return content.Text("Tag")
	}
	if string(raw) == "null" {
		return content.Null()
	}
	var v any
	_ = json.Unmarshal(raw, &v)
	switch x := v.(type) {
	case string:
		return content.Text(x)
	case float64:
		return content.Number(x)
	case bool:
		return content.Bool(x)
	}
	return content.Null()
}
func auditIcon(name string) content.Node {
	switch name {
	case "true":
		return content.Bool(true)
	case "false":
		return content.Bool(false)
	case "null":
		return content.Null()
	case "empty":
		return content.Text("")
	case "zero":
		return content.Number(0)
	case "text":
		return content.Text("X")
	}
	return content.Node{}
}
func auditConfig(raw map[string]json.RawMessage, id string) config.Props {
	p := config.Props{ID: id}
	p.ComponentDisabled = auditBool(raw, "componentDisabled")
	p.Variant = config.Variant(auditString(raw["variant"]))
	p.Direction = config.Direction(auditString(raw["direction"]))
	if v, ok := raw["tag"]; ok {
		var fields map[string]json.RawMessage
		_ = json.Unmarshal(v, &fields)
		p.Tag = &config.TagConfig{Config: semantic.Config{Class: auditString(fields["className"]), Style: auditStyle(fields["style"]), Styles: auditStyles(fields["styles"]), ClassNames: auditClasses(fields["classNames"])}, Variant: config.TagVariant(auditString(fields["variant"])), Closable: auditBool(fields, "closable")}
	}
	return p
}
func auditScalar(raw json.RawMessage) (value.Value, error) {
	var v any
	if err := json.Unmarshal(raw, &v); err != nil {
		return value.Value{}, err
	}
	wire := map[string]any{}
	switch x := v.(type) {
	case string:
		wire["kind"] = "string"
		wire["scalar"] = x
	case float64:
		wire["kind"] = "number"
		wire["number"] = strconv.FormatFloat(x, 'f', -1, 64)
	default:
		return value.Value{}, fmt.Errorf("tag audit: unsupported scalar")
	}
	encoded, err := json.Marshal(wire)
	if err != nil {
		return value.Value{}, err
	}
	var result value.Value
	err = json.Unmarshal(encoded, &result)
	return result, err
}
func auditSelection(raw json.RawMessage) option.Value[*value.Value] {
	if len(raw) == 0 {
		return option.Value[*value.Value]{}
	}
	if string(raw) == "null" {
		return option.Null[*value.Value]()
	}
	v, err := auditScalar(raw)
	if err != nil {
		panic(err)
	}
	return option.Some(&v)
}
func auditSelections(raw json.RawMessage) option.Value[[]value.Value] {
	if len(raw) == 0 {
		return option.Value[[]value.Value]{}
	}
	if string(raw) == "null" {
		return option.Null[[]value.Value]()
	}
	var values []json.RawMessage
	if err := json.Unmarshal(raw, &values); err != nil {
		panic(err)
	}
	result := []value.Value{}
	for _, raw := range values {
		v, err := auditScalar(raw)
		if err != nil {
			panic(err)
		}
		result = append(result, v)
	}
	return option.Some(result)
}

// TagAuditInput maps known immutable native inputs to public Go APIs, never expected output.
func TagAuditInput(c tagAuditInput, algorithm string) (templ.Component, error) {
	id := "tag-audit-root"
	p := c.Props
	var node templ.Component
	switch c.Kind {
	case "tag":
		props := tag.Props{ID: id, Variant: tag.Variant(auditString(p["variant"])), Bordered: auditBool(p, "bordered"), Disabled: auditBool(p, "disabled"), Closable: auditBool(p, "closable"), Href: auditString(p["href"]), Target: auditString(p["target"]), Style: auditStyle(p["style"]), Styles: auditStyles(p["styles"]), ClassNames: auditClasses(p["classNames"]), Content: auditContent(c.Children), CloseIcon: auditIcon(c.CloseIcon)}
		if raw, ok := p["color"]; ok {
			if string(raw) == "null" {
				props.Color = option.Null[string]()
			} else {
				props.Color = option.Some(auditString(raw))
			}
		}
		if c.Icon != "" {
			props.Icon = tagAuditSVG
		}
		if c.CloseIcon == "element" {
			props.CloseRenderer = tagAuditClose
		}
		var closeAttrs map[string]json.RawMessage
		if json.Unmarshal(p["closable"], &closeAttrs) == nil {
			props.CloseAttrs = templ.Attributes{}
			for name, raw := range closeAttrs {
				if strings.HasPrefix(name, "aria-") {
					var value any
					if err := json.Unmarshal(raw, &value); err != nil {
						return nil, err
					}
					props.CloseAttrs[name] = value
				}
			}
		}
		node = tag.New(props)
	case "checkable":
		props := tag.CheckableProps{ID: id, Checked: auditBool(p, "checked"), Disabled: auditBool(p, "disabled"), Style: auditStyle(p["style"])}
		if c.Icon != "" {
			props.Icon = tagAuditSVG
		}
		node = tag.Checkable(props, antgo.Text("Tag"))
	case "group":
		var options []json.RawMessage
		if err := json.Unmarshal(p["options"], &options); err != nil {
			return nil, err
		}
		choices := []tag.GroupOption[value.Value]{}
		for _, raw := range options {
			var fields map[string]json.RawMessage
			if json.Unmarshal(raw, &fields) == nil {
				v, err := auditScalar(fields["value"])
				if err != nil {
					return nil, err
				}
				label := auditString(fields["label"])
				choices = append(choices, tag.GroupOption[value.Value]{Value: v, Label: antgo.Text(label), Class: auditString(fields["className"]), Style: auditStyle(fields["style"])})
			} else {
				v, err := auditScalar(raw)
				if err != nil {
					return nil, err
				}
				choices = append(choices, tag.GroupOption[value.Value]{Value: v})
			}
		}
		attrs := templ.Attributes{}
		if role := auditString(p["role"]); role != "" {
			attrs["role"] = role
		}
		if auditBool(p, "multiple").Or(false) {
			node = tag.MultipleGroup(tag.MultipleGroupProps[value.Value]{ID: id, Attrs: attrs, Options: choices, Value: auditSelections(p["value"]), DefaultValue: auditSelections(p["defaultValue"]), Disabled: auditBool(p, "disabled"), ClassNames: auditClasses(p["classNames"]), Styles: auditStyles(p["styles"]), Style: auditStyle(p["style"])})
		} else {
			node = tag.Group(tag.GroupProps[value.Value]{ID: id, Attrs: attrs, Options: choices, Value: auditSelection(p["value"]), DefaultValue: auditSelection(p["defaultValue"]), Disabled: auditBool(p, "disabled"), ClassNames: auditClasses(p["classNames"]), Styles: auditStyles(p["styles"]), Style: auditStyle(p["style"])})
		}
	default:
		return nil, fmt.Errorf("tag audit: unsupported kind")
	}
	if len(c.InnerProvider) > 0 {
		node = config.Provider(auditConfig(c.InnerProvider, "tag-audit-inner"), node)
	}
	if len(c.Provider) > 0 {
		node = config.Provider(auditConfig(c.Provider, "tag-audit-local"), node)
	}
	algo := theme.DefaultAlgorithm
	if algorithm == "dark" {
		algo = theme.DarkAlgorithm
	} else if algorithm == "compact" {
		algo = theme.CompactAlgorithm
	}
	english, err := locale.Load("en_US")
	if err != nil {
		return nil, err
	}
	return config.Provider(config.Props{Locale: english, ID: "tag-audit-provider", Theme: &theme.Config{Algorithm: []theme.Algorithm{algo}, CSSVar: &theme.CSSVar{Key: "native-tag"}}}, node), nil
}
