package codegen

import (
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"path"
	"strings"
)

// The selector slots are filled by the SSR and browser style owners. Normal
// CSS minifiers cannot parse every slot (notably the optional hash prefix).
//
//go:embed styles/*/*.css
var styles embed.FS

func styleRules(emit func(string, []byte) error) error {
	dirs, err := styles.ReadDir("styles")
	if err != nil {
		return err
	}
	for _, dir := range dirs {
		name := dir.Name()
		sources, err := fs.Glob(styles, "styles/"+name+"/*.css")
		if err != nil {
			return err
		}
		rules := map[string]string{}
		for _, f := range sources {
			src, err := styles.ReadFile(f)
			if err != nil {
				return err
			}
			sheet := string(src)
			if strings.HasPrefix(sheet, "/* Reference: ") {
				line, body, ok := strings.Cut(sheet, "\n")
				if !ok || !strings.HasSuffix(line, " */") {
					return fmt.Errorf("%s: invalid reference", f)
				}
				rules["source"] = strings.TrimSuffix(strings.TrimPrefix(line, "/* Reference: "), " */")
				sheet = body
			}
			css, err := structuralCSS(sheet)
			if err != nil {
				return fmt.Errorf("%s: %w", f, err)
			}
			rules[strings.TrimSuffix(path.Base(f), ".css")] = css
		}
		raw, err := json.MarshalIndent(rules, "", "  ")
		if err != nil {
			return err
		}
		if err = emit("internal/schema/"+name+"styles/rules.json", append(raw, '\n')); err != nil {
			return err
		}
	}
	return nil
}

// Every input line holds one selector, declaration or closing brace. Retain
// spaces inside selectors, strings and calc() expressions verbatim.
func structuralCSS(sheet string) (string, error) {
	var css strings.Builder
	depth := 0
	for i, line := range strings.Split(sheet, "\n") {
		line = strings.TrimSpace(line)
		switch {
		case line == "":
			continue
		case line == "}":
			depth--
		case strings.HasSuffix(line, "{"):
			depth++
			line = strings.TrimSpace(strings.TrimSuffix(line, "{")) + "{"
		case depth > 0 && strings.HasSuffix(line, ";"):
			key, value, ok := strings.Cut(line, ":")
			if !ok || key == "" {
				return "", fmt.Errorf("invalid declaration on line %d", i+1)
			}
			line = key + ":" + strings.TrimSpace(value)
		default:
			return "", fmt.Errorf("unexpected CSS on line %d: %s", i+1, line)
		}
		if depth < 0 {
			return "", fmt.Errorf("unmatched brace on line %d", i+1)
		}
		css.WriteString(line)
	}
	if depth != 0 || css.Len() == 0 {
		return "", fmt.Errorf("incomplete stylesheet")
	}
	return css.String(), nil
}
