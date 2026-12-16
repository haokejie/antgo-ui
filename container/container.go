// Package container describes browser container lookups without client scripts.
package container

import (
	"fmt"
	"strings"
)

// Ref is an immutable container declaration. Its zero value inherits the current
// provider; Window explicitly overrides a parent's element or null container.
type Ref struct{ kind, id string }

func Window() Ref           { return Ref{kind: "window"} }
func Element(id string) Ref { return Ref{kind: "element", id: id} }

// FrameDocument selects the current document of a same-origin iframe for
// BackTop and FloatButton.BackTop. Use the iframe element's ID.
func FrameDocument(id string) Ref { return Ref{kind: "frame-document", id: id} }
func None() Ref                   { return Ref{kind: "null"} }
func (r Ref) IsSet() bool         { return r.kind != "" }
func (r Ref) Kind() string        { return r.kind }
func (r Ref) ID() string          { return r.id }
func (r Ref) Validate() error {
	if (r.kind == "element" || r.kind == "frame-document") && (r.id == "" || strings.ContainsAny(r.id, " \t\n\r\x00")) {
		return fmt.Errorf("container: invalid element ID %q", r.id)
	}
	return nil
}
