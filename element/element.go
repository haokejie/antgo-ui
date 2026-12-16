// Package element describes a component's native root renderer.
package element

import (
	"maps"
	"regexp"

	"github.com/a-h/templ"
)

// Renderer forwards the complete attributes to one native Element root.
// The consumer determines whether an HTML or SVG root is appropriate; Flex requires HTML.
// Content remains lazy: the renderer decides whether to render it.
type Renderer func(templ.Attributes, templ.Component) templ.Component

var tagName = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

// An explicit list avoids HTML raw-text, document, foreign-content and void
// parsing modes (including obsolete aliases such as image). Custom elements
// contain a hyphen and use the ordinary HTML children parsing mode.
const containers = " a abbr address article aside b bdi bdo blockquote button cite code data dd del details dfn dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup i ins kbd label legend li main mark menu nav ol output p pre q rp rt ruby s samp search section small span strong sub summary sup table tbody td tfoot th thead time tr u ul var "

// HTML returns a renderer for supported flow/phrasing containers, a custom
// element, or an input without children.
func HTML(name string) Renderer {
	return func(attrs templ.Attributes, child templ.Component) templ.Component {
		return &nativeElement{name: name, props: Props{Attrs: maps.Clone(attrs)}, children: []templ.Component{child}, legacy: true}
	}
}
