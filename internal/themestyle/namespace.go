// Package themestyle resolves CSS variable names and stable scope identity, independently of token algorithms.
package themestyle

import (
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"golang.org/x/text/cases"
	"golang.org/x/text/language"
)

func validPrefix(value string) bool {
	if !utf8.ValidString(value) {
		return false
	}
	for _, c := range value {
		if c >= 0xa0 || c == '_' || c == '-' || c >= '0' && c <= '9' || c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' {
			continue
		}
		return false
	}
	return true
}

var classPattern = regexp.MustCompile(`^[^\x00-\x20\x7f-\x9f]+$`)

func Validate(prefix option.Value[string], key string) error {
	if prefix.IsNull() {
		return fmt.Errorf("theme: cssVar.prefix cannot be null")
	}
	if v, ok := prefix.Get(); ok && !validPrefix(v) {
		return fmt.Errorf("theme: invalid cssVar.prefix %q", v)
	}
	if key != "" && (!utf8.ValidString(key) || !classPattern.MatchString(key)) {
		return fmt.Errorf("theme: cssVar.key must be one valid class name")
	}
	return nil
}

type Namespace struct {
	Prefix, Key   string
	ContextPrefix *string
}

func Resolve(id, prefix string, explicit bool, spec *protocol.CSSVarConfig, parent *Namespace) (Namespace, error) {
	localPrefix := option.Value[string]{}
	key := ""
	if spec != nil {
		if spec.Prefix != nil {
			localPrefix = option.Some(*spec.Prefix)
		}
		if spec.Key != nil {
			key = *spec.Key
		}
	}
	if err := Validate(localPrefix, key); err != nil {
		return Namespace{}, err
	}
	result := Namespace{Prefix: prefix, Key: "css-var-root"}
	if parent != nil {
		result.Key = parent.Key
		result.ContextPrefix = parent.ContextPrefix
	}
	if explicit {
		contextual := prefix
		if result.ContextPrefix != nil {
			contextual = *result.ContextPrefix
		}
		if v, ok := localPrefix.Get(); ok {
			contextual = v
		}
		result.ContextPrefix = &contextual
		result.Key = key
		if result.Key == "" {
			result.Key = "css-var-" + id
		}
	}
	if result.ContextPrefix != nil {
		result.Prefix = *result.ContextPrefix
	}
	if err := Validate(option.Value[string]{}, result.Key); err != nil {
		return Namespace{}, err
	}
	return result, nil
}

var lowerUpper = regexp.MustCompile(`([a-z0-9])([A-Z])`)
var acronym = regexp.MustCompile(`([A-Z]+)([A-Z][a-z0-9]+)`)
var letterNumber = regexp.MustCompile(`([a-z])([A-Z0-9])`)

func Variable(prefix, component, suffix string) string {
	name := "--"
	if prefix != "" {
		name += prefix + "-"
	}
	if component != "" {
		name += component + "-"
	}
	name += suffix
	name = lowerUpper.ReplaceAllString(name, "${1}-${2}")
	name = acronym.ReplaceAllString(name, "${1}-${2}")
	name = letterNumber.ReplaceAllString(name, "${1}-${2}")
	return cases.Lower(language.Und).String(name)
}

// Escape implements CSS.escape for a single class identifier, including leading digits and punctuation.
func Escape(value string) string {
	chars := []rune(value)
	var out strings.Builder
	for i, c := range chars {
		if c == 0 {
			out.WriteRune('\uFFFD')
			continue
		}
		if c < 32 || c == 127 || (i == 0 && c >= '0' && c <= '9') || (i == 1 && c >= '0' && c <= '9' && chars[0] == '-') {
			fmt.Fprintf(&out, "\\%x ", c)
			continue
		}
		if i == 0 && c == '-' && len(chars) == 1 {
			out.WriteString(`\-`)
			continue
		}
		if c == '<' {
			out.WriteString(`\3c `)
			continue
		}
		if c >= 128 || c == '-' || c == '_' || c >= '0' && c <= '9' || c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' {
			out.WriteRune(c)
		} else {
			out.WriteByte('\\')
			out.WriteRune(c)
		}
	}
	return out.String()
}
