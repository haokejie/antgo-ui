package badge

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"math/big"
	"regexp"
	"strconv"
	"strings"

	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/state"
)

// Binding preserves nullable and absent scalar model values. Construct it with Bind.
type Binding struct {
	source func(context.Context) (*protocol.ValueBinding, protocol.BadgeValue, error)
}

func Bind[T any](binding state.Binding[T]) Binding {
	if !binding.IsSet() {
		return Binding{}
	}
	return Binding{source: func(ctx context.Context) (*protocol.ValueBinding, protocol.BadgeValue, error) {
		raw, _, err := binding.Source(ctx)
		if err != nil {
			return nil, protocol.BadgeValue{}, err
		}
		var b protocol.ValueBinding
		if err = json.Unmarshal(raw, &b); err != nil {
			return nil, protocol.BadgeValue{}, err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return nil, protocol.BadgeValue{}, err
		}
		m, err := scope.Model(b.Model)
		if err != nil {
			return nil, protocol.BadgeValue{}, err
		}
		data, err := codec.Data(m.Codec, m.Initial)
		if err != nil {
			return nil, protocol.BadgeValue{}, err
		}
		path := make([]any, len(b.Path))
		for i, p := range b.Path {
			if err = json.Unmarshal(p, &path[i]); err != nil {
				return nil, protocol.BadgeValue{}, err
			}
		}
		c, v, present, err := codec.At(m.Codec, data, path)
		if err != nil {
			return nil, protocol.BadgeValue{}, err
		}
		if c.Kind != "number" && c.Kind != "string" && c.Kind != "boolean" && c.Kind != "value" {
			return nil, protocol.BadgeValue{}, fmt.Errorf("badge: binding needs a scalar codec")
		}
		if !present {
			return &b, protocol.BadgeValue{Kind: "undefined"}, nil
		}
		if v == nil {
			return &b, protocol.BadgeValue{Kind: "null"}, nil
		}
		if c.Kind == "value" {
			wire, ok := v.(map[string]any)
			if !ok {
				return nil, protocol.BadgeValue{}, fmt.Errorf("badge: invalid value binding")
			}
			kind, _ := wire["kind"].(string)
			switch kind {
			case "undefined", "null":
				return &b, protocol.BadgeValue{Kind: kind}, nil
			case "string":
				v = wire["scalar"]
			case "number":
				n, ok := wire["number"].(string)
				if !ok {
					return nil, protocol.BadgeValue{}, fmt.Errorf("badge: invalid number wire")
				}
				v, err = strconv.ParseFloat(n, 64)
				if err != nil {
					return nil, protocol.BadgeValue{}, err
				}
			case "boolean":
				v = wire["scalar"]
			default:
				return nil, protocol.BadgeValue{}, fmt.Errorf("badge: binding value must be scalar")
			}
		}
		val, err := scalar(v)
		return &b, val, err
	}}
}
func scalar(v any) (protocol.BadgeValue, error) {
	switch x := v.(type) {
	case string:
		return protocol.BadgeValue{Kind: "text", Text: &x}, nil
	case bool:
		return protocol.BadgeValue{Kind: "bool", Boolean: &x}, nil
	case float64:
		if math.IsNaN(x) || math.IsInf(x, 0) || math.Abs(x) > 9007199254740991 {
			return protocol.BadgeValue{}, fmt.Errorf("badge: unsafe number")
		}
		return protocol.BadgeValue{Kind: "number", Number: &x}, nil
	}
	return protocol.BadgeValue{}, fmt.Errorf("badge: unsupported scalar")
}
func nodeValue(n content.Node) protocol.BadgeValue {
	switch n.Kind() {
	case "":
		return protocol.BadgeValue{Kind: "undefined"}
	case "null":
		return protocol.BadgeValue{Kind: "null"}
	case "text":
		v := n.TextValue()
		return protocol.BadgeValue{Kind: "text", Text: &v}
	case "number":
		v := n.NumberValue()
		return protocol.BadgeValue{Kind: "number", Number: &v}
	case "bool":
		v := n.BoolValue()
		return protocol.BadgeValue{Kind: "bool", Boolean: &v}
	default:
		return protocol.BadgeValue{Kind: "content"}
	}
}
func valueNode(v protocol.BadgeValue) content.Node {
	switch v.Kind {
	case "text":
		return content.Text(*v.Text)
	case "number":
		return content.Number(*v.Number)
	case "bool":
		return content.Bool(*v.Boolean)
	case "null":
		return content.Null()
	}
	return content.Node{}
}
func valueText(v protocol.BadgeValue) string {
	switch v.Kind {
	case "text":
		return *v.Text
	case "number":
		return themeengine.NumberString(*v.Number)
	case "bool":
		return strconv.FormatBool(*v.Boolean)
	case "null":
		return "null"
	case "undefined":
		return "undefined"
	}
	return ""
}
func truthy(v protocol.BadgeValue) bool {
	switch v.Kind {
	case "undefined", "null":
		return false
	case "bool":
		return *v.Boolean
	case "number":
		return *v.Number != 0
	case "text":
		return *v.Text != ""
	}
	return true
}
func renderable(v protocol.BadgeValue) bool {
	return v.Kind != "undefined" && v.Kind != "null" && !(v.Kind == "bool" && !*v.Boolean) && !(v.Kind == "text" && *v.Text == "")
}
func isZero(v protocol.BadgeValue) bool {
	return v.Kind == "number" && *v.Number == 0 || v.Kind == "text" && *v.Text == "0"
}
func jsNumber(v protocol.BadgeValue) float64 {
	switch v.Kind {
	case "null":
		return 0
	case "bool":
		if *v.Boolean {
			return 1
		}
		return 0
	case "number":
		return *v.Number
	case "text":
		s := trimJS(*v.Text)
		if s == "" {
			return 0
		}
		if len(s) > 2 && s[0] == '0' {
			base := 0
			switch s[1] {
			case 'x', 'X':
				base = 16
			case 'b', 'B':
				base = 2
			case 'o', 'O':
				base = 8
			}
			if base != 0 {
				for _, char := range s[2:] {
					digit := -1
					switch {
					case char >= '0' && char <= '9':
						digit = int(char - '0')
					case char >= 'a' && char <= 'f':
						digit = int(char-'a') + 10
					case char >= 'A' && char <= 'F':
						digit = int(char-'A') + 10
					}
					if digit < 0 || digit >= base {
						return math.NaN()
					}
				}
				n, ok := new(big.Int).SetString(s[2:], base)
				if ok {
					f, _ := new(big.Float).SetInt(n).Float64()
					return f
				}
				return math.NaN()
			}
		}
		if s == "Infinity" || s == "+Infinity" {
			return math.Inf(1)
		}
		if s == "-Infinity" {
			return math.Inf(-1)
		}
		if decimalNumber.MatchString(s) {
			n, _ := strconv.ParseFloat(s, 64)
			return n
		}
	}
	return math.NaN()
}

type display struct {
	count, original                 protocol.BadgeValue
	zero, dot, hidden, status, text bool
}

func resolve(c protocol.BadgeConfig) display {
	count := c.Count
	if count.Kind == "undefined" {
		count = protocol.BadgeValue{Kind: "null"}
	}
	numbered := count
	if jsNumber(count) > c.OverflowCount {
		t := themeengine.NumberString(c.OverflowCount) + "+"
		numbered = protocol.BadgeValue{Kind: "text", Text: &t}
	}
	zero := isZero(numbered) || isZero(c.Text)
	ignore := count.Kind == "null" || zero && !c.ShowZero
	hasStatus := (c.Status != nil || c.Color != nil) && ignore
	mode := !c.HasChildren && hasStatus && (truthy(c.Text) || c.Status != nil || !zero)
	dot := c.Dot && !zero
	merged := numbered
	if dot {
		t := ""
		merged = protocol.BadgeValue{Kind: "text", Text: &t}
	}
	hidden := (!renderable(merged) && !renderable(c.Text) || zero && !c.ShowZero) && !dot
	text := !hidden && (c.Text.Kind == "number" && *c.Text.Number == 0 && c.ShowZero || truthy(c.Text) && !(c.Text.Kind == "bool" && *c.Text.Boolean))
	return display{merged, count, zero, dot, hidden, mode, text}
}

var decimalNumber = regexp.MustCompile(`^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$`)

func trimJS(s string) string {
	return strings.TrimFunc(s, func(r rune) bool {
		return strings.ContainsRune(" \t\n\r\v\f\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff", r)
	})
}
