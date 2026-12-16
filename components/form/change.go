package form

import "github.com/haokejie/antgo-ui/value"

// ValuesChange carries the normalized changed projection and registered values.
// Dynamic values preserve undefined, null and sparse array slots.
type ValuesChange struct {
	ChangedValues value.Value `json:"changedValues"`
	AllValues     value.Value `json:"allValues"`
}

// FieldState is the metadata and current value of one registered field.
type FieldState struct {
	Name       NamePath    `json:"name"`
	Value      value.Value `json:"value"`
	Touched    bool        `json:"touched"`
	Validating bool        `json:"validating"`
	Validated  bool        `json:"validated"`
	Errors     []string    `json:"errors"`
	Warnings   []string    `json:"warnings"`
}

type FieldsChange struct {
	ChangedFields []FieldState `json:"changedFields"`
	AllFields     []FieldState `json:"allFields"`
}
