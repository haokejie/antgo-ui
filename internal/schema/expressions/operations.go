// Package expressions owns the synchronous expression operator contract.
package expressions

import (
	"embed"
	"encoding/json"
)

//go:embed operations.json
var source embed.FS

type Operation struct {
	Min, Max          int
	Variable, Payload string
	Capability        string
	Scopes            map[string][]string
}

var operations = func() map[string]Operation {
	raw, err := source.ReadFile("operations.json")
	if err != nil {
		panic(err)
	}
	var result map[string]Operation
	if err = json.Unmarshal(raw, &result); err != nil {
		panic(err)
	}
	return result
}()

func Lookup(name string) (Operation, bool) { op, ok := operations[name]; return op, ok }
