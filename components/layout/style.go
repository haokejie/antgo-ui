package layout

import (
	"reflect"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/semantic"
)

func mergeOrdered(first, second semantic.Style, computedOrder []string, computed semantic.Style) protocol.SemanticStyle {
	out := semantic.Style{}
	order := []string{}
	apply := func(values semantic.Style, names []string) {
		for _, name := range names {
			if _, ok := out[name]; !ok {
				order = append(order, name)
			}
			out[name] = values[name]
		}
	}
	keys := func(v semantic.Style) []string {
		out := []string{}
		for k := range v {
			out = append(out, k)
		}
		sort.Strings(out)
		return out
	}
	apply(first, keys(first))
	apply(second, keys(second))
	apply(computed, computedOrder)
	return protocol.SemanticStyle{Part: "root", Properties: out, Order: order}
}

const jsWhitespace = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"

var floating = regexp.MustCompile(`^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?`)

func parseFloatStringZero(value string) bool {
	prefix := floating.FindString(strings.TrimLeft(value, jsWhitespace))
	if prefix == "" {
		return false
	}
	number, err := strconv.ParseFloat(prefix, 64)
	return err == nil && number == 0
}
func parseFloatZero(value any) bool {
	text, _, _ := semanticstyles.Scalar(value, "")
	if text == "" {
		text = "0"
	}
	return parseFloatStringZero(text)
}
func cssWidth(value any) (string, error) {
	text, _, err := semanticstyles.Scalar(value, "")
	if err != nil {
		return "", err
	}
	numeric := reflect.ValueOf(value).Kind() != reflect.String
	if !numeric && floating.FindString(strings.TrimLeft(text, jsWhitespace)) != "" {
		// Number(value) must also be finite. Keep the caller's original numeric text.
		_, err := strconv.ParseFloat(strings.Trim(text, jsWhitespace), 64)
		numeric = err == nil
		if strings.HasPrefix(strings.ToLower(strings.Trim(text, jsWhitespace)), "0x") || strings.HasPrefix(strings.ToLower(strings.Trim(text, jsWhitespace)), "0b") || strings.HasPrefix(strings.ToLower(strings.Trim(text, jsWhitespace)), "0o") {
			_, err := strconv.ParseUint(strings.Trim(text, jsWhitespace)[2:], func() int {
				switch strings.ToLower(strings.Trim(text, jsWhitespace))[1] {
				case 'x':
					return 16
				case 'b':
					return 2
				default:
					return 8
				}
			}(), 64)
			numeric = err == nil
		}
	}
	if numeric {
		text += "px"
	}
	if _, err := themecss.Value(text); err != nil {
		return "", err
	}
	return text, nil
}
func siderClasses(prefix, base string, s protocol.SemanticState, collapsed, below, zero, collapsible bool, mode string, zeroWidth bool) string {
	classes := []string{base, s.ClassNames["root"]}
	for _, v := range []struct {
		yes    bool
		suffix string
	}{{collapsed, "collapsed"}, {below, "below"}, {zeroWidth, "zero-width"}, {collapsible && mode != "hidden" && !zero, "has-trigger"}} {
		if v.yes {
			classes = append(classes, prefix+"-"+v.suffix)
		}
	}
	return strings.TrimSpace(strings.Join(classes, " "))
}
