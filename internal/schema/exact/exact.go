// Package exact validates the base-ten text shared by Go and browser models.
package exact

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"regexp"

	"github.com/haokejie/antgo-ui/internal/protocol"
)

//go:embed patterns.json
var source []byte

var patterns = func() map[string]*regexp.Regexp {
	var entries map[string]string
	if err := json.Unmarshal(source, &entries); err != nil {
		panic(err)
	}
	result := make(map[string]*regexp.Regexp, len(entries))
	for kind, pattern := range entries {
		result[kind] = regexp.MustCompile(pattern)
	}
	return result
}()

func IsKind(kind string) bool { return patterns[kind] != nil }

func Valid(kind, text string) bool {
	pattern := patterns[kind]
	return pattern != nil && pattern.MatchString(text)
}

func Decode(kind string, raw []byte) (string, error) {
	if err := protocol.CheckUniqueJSON(raw, 1); err != nil {
		return "", err
	}
	v, err := protocol.Decode[protocol.ExactNumber]("ExactNumber", raw)
	if err != nil {
		return "", err
	}
	if v.Kind != kind || !Valid(kind, v.Text) {
		return "", fmt.Errorf("value: invalid %s", kind)
	}
	return v.Text, nil
}
