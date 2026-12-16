// Package domevents owns DOM listener names and the pinned React DOM 19.2.5 disabled policy.
package domevents

import (
	_ "embed"
	"encoding/json"
	"regexp"
)

//go:embed events.json
var source []byte
var namePattern = func() *regexp.Regexp {
	var metadata struct {
		NamePattern string `json:"namePattern"`
	}
	if err := json.Unmarshal(source, &metadata); err != nil {
		panic(err)
	}
	return regexp.MustCompile(metadata.NamePattern)
}()

func ValidType(name string) bool { return namePattern.MatchString(name) }
