// Package screenstyles binds the pinned stylesheet breakpoints to each theme scope.
package screenstyles

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"math"
	"regexp"
	"strings"
)

//go:embed rules.json
var raw []byte

var tokens = func() map[string]map[string]string {
	var result map[string]map[string]string
	if err := json.Unmarshal(raw, &result); err != nil {
		panic(err)
	}
	return result
}()

// Match the flat width queries in the trusted templates before interpolating
// any caller-provided prefix. Hover and contrast queries stay in the base sheet.
var blocks = regexp.MustCompile("@media [^{}]*-width: *([0-9]+)px\\)\\{(?:[^{}]+\\{[^{}]*\\})+\\}")

type RegisterStyle func(id string, build func() string) error

func Register(register RegisterStyle, component, source, prelude, prefix, hash, variables, root, icon, scope string, token map[string]any) error {
	names := tokens[component]
	matches := blocks.FindAllStringSubmatchIndex(source, -1)
	if scope == "" || len(matches) == 0 || len(matches) != len(names) {
		return fmt.Errorf("%s: invalid responsive style template", component)
	}
	var base, media strings.Builder
	last := 0
	for _, m := range matches {
		name := names[source[m[2]:m[3]]]
		width, ok := token[name].(float64)
		if !ok || math.IsInf(width, 0) || math.IsNaN(width) {
			return fmt.Errorf("%s: invalid breakpoint %q", component, name)
		}
		base.WriteString(source[last:m[0]])
		media.WriteString(source[m[0]:m[2]])
		media.WriteString(themeengine.NumberString(width))
		media.WriteString(strings.ReplaceAll(source[m[3]:m[1]], "__HASH__", "__HASH____MEDIA_SCOPE__"))
		last = m[1]
	}
	base.WriteString(source[last:])
	id := structuralstyles.IDWithIcon(component, prefix, hash, variables, root, icon)
	if err := register(id, func() string {
		return prelude + structuralstyles.CSSWithIcon(base.String(), prefix, hash, variables, root, icon)
	}); err != nil {
		return err
	}
	return register(structuralstyles.MediaID(component, prefix, hash, variables, root, icon, scope), func() string {
		return structuralstyles.MediaCSS(media.String(), prefix, hash, variables, root, icon, scope)
	})
}
