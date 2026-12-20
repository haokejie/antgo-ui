package protocol

import (
	"encoding/json"
	"fmt"
)

// PreparedField holds one immutable field from a component declaration. Only
// the matching schema can reuse it. Model values and event bindings remain
// request-local and go through the normal object checks on every render.
type PreparedField struct {
	owner, name string
	member      []byte
}

func PrepareField(owner, name string, value any) (*PreparedField, error) {
	definition, ok := definitions[owner][name]
	if !ok {
		return nil, fmt.Errorf("antgo: unexpected field %s.%s", owner, name)
	}
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	decoded, err := decodeJSON(raw)
	if err != nil {
		return nil, err
	}
	if err := definition.check(decoded, owner+"."+name, 1); err != nil {
		return nil, err
	}
	key, err := json.Marshal(name)
	if err != nil {
		return nil, err
	}
	member := make([]byte, 0, len(key)+1+len(raw))
	member = append(member, key...)
	member = append(member, ':')
	member = append(member, raw...)
	return &PreparedField{owner: owner, name: name, member: member}, nil
}

func (f *PreparedField) Marshal(fields map[string]any) ([]byte, error) {
	raw, err := json.Marshal(fields)
	if err != nil {
		return nil, err
	}
	decoded, err := decodeJSON(raw)
	if err != nil {
		return nil, err
	}
	if err := validateObject(f.owner, decoded, f.owner, 0, f); err != nil {
		return nil, err
	}
	// Both parts were encoded by encoding/json. Append at the object boundary
	// so large fields are never parsed, escaped or allocated a second time.
	out := make([]byte, 0, len(raw)+1+len(f.member))
	out = append(out, raw[:len(raw)-1]...)
	if len(fields) > 0 {
		out = append(out, ',')
	}
	out = append(out, f.member...)
	return append(out, '}'), nil
}
