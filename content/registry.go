package content

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"github.com/haokejie/antgo-ui/element"
	"io"
	"regexp"
	"sort"
	"strings"

	"github.com/a-h/templ"
)

type Ref struct {
	Name     string `json:"name"`
	Registry string `json:"registry"`
}
type Definition struct {
	Name    string
	Content templ.Component
	Root    element.Renderer
}
type Registry struct {
	stamp       string
	definitions map[string]Definition
	names       []string
}

var refName = regexp.MustCompile(`^go:[a-z][a-z0-9-]{0,63}@[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`)
var stampPattern = regexp.MustCompile(`^[a-f0-9]{64}$`)

func (r Ref) Validate() error {
	if !refName.MatchString(r.Name) || !stampPattern.MatchString(r.Registry) {
		return fmt.Errorf("content: invalid reference %q", r.Name)
	}
	return nil
}
func NewRegistry(definitions ...Definition) (*Registry, error) {
	r := &Registry{definitions: map[string]Definition{}}
	for _, d := range definitions {
		if !refName.MatchString(d.Name) || (d.Content == nil) == (d.Root == nil) {
			return nil, fmt.Errorf("content: invalid definition %q", d.Name)
		}
		if _, exists := r.definitions[d.Name]; exists {
			return nil, fmt.Errorf("content: duplicate name %q", d.Name)
		}
		r.definitions[d.Name] = d
		r.names = append(r.names, d.Name)
	}
	sort.Strings(r.names)
	identities := append([]string{}, r.names...)
	for i, name := range r.names {
		if r.definitions[name].Root != nil {
			identities[i] += "\x00root"
		}
	}
	sum := sha256.Sum256([]byte(strings.Join(identities, "\n")))
	r.stamp = hex.EncodeToString(sum[:])
	return r, nil
}
func (r *Registry) Stamp() string {
	if r == nil {
		return ""
	}
	return r.stamp
}
func (r *Registry) Names() []string {
	if r == nil {
		return nil
	}
	return append([]string{}, r.names...)
}
func (r *Registry) Ref(name string) (Ref, error) {
	if r == nil {
		return Ref{}, fmt.Errorf("content: missing registry")
	}
	if _, ok := r.definitions[name]; !ok {
		return Ref{}, fmt.Errorf("content: unregistered name %q", name)
	}
	return Ref{Name: name, Registry: r.stamp}, nil
}
func (r *Registry) Validate(ref Ref) error {
	if err := ref.Validate(); err != nil {
		return err
	}
	if r == nil || ref.Registry != r.stamp {
		return fmt.Errorf("content: registry mismatch")
	}
	if _, ok := r.definitions[ref.Name]; !ok {
		return fmt.Errorf("content: unknown reference")
	}
	return nil
}
func (r *Registry) Resolve(ref Ref) (templ.Component, error) {
	if err := r.Validate(ref); err != nil {
		return nil, err
	}
	d := r.definitions[ref.Name]
	if d.Root != nil {
		return r.RenderRoot(ref, templ.Attributes{})
	}
	return d.Content, nil
}

// Roots reports immutable managed-element capabilities; ordinary content stays unchanged.
func (r *Registry) Roots() []string {
	if r == nil {
		return nil
	}
	var roots []string
	for _, name := range r.names {
		if r.definitions[name].Root != nil {
			roots = append(roots, name)
		}
	}
	return roots
}
func (r *Registry) ValidateRoot(ref Ref) error {
	if err := r.Validate(ref); err != nil {
		return err
	}
	if r.definitions[ref.Name].Root == nil {
		return fmt.Errorf("content: reference has no native root capability")
	}
	return nil
}
func (r *Registry) RenderRoot(ref Ref, attrs templ.Attributes) (templ.Component, error) {
	if err := r.ValidateRoot(ref); err != nil {
		return nil, err
	}
	copied := templ.Attributes{}
	for key, value := range attrs {
		copied[key] = value
	}
	result := r.definitions[ref.Name].Root(copied, nil)
	if result == nil {
		return nil, fmt.Errorf("content: root renderer returned nil")
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { return result.Render(templ.ClearChildren(ctx), w) }), nil
}
