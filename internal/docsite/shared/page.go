// Package shared renders the sections used by component pages and guides.
package shared

import (
	"fmt"
	"net/url"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/docsite/reference"
)

const OverviewRoute = "/components/overview"
const InstallCommand = "go get -tool github.com/haokejie/antgo-ui/cmd/antgo@latest"

type Page struct {
	reference.Page
	TokenRows []reference.Field
	Gallery   templ.Component
	Full      bool
}

func (p Page) Fields(name string) []reference.Field {
	for _, table := range p.Tables {
		if table.Name == name {
			return table.Fields
		}
	}
	panic(fmt.Sprintf("missing API table %s in %s", name, p.Slug))
}

type Scenario struct {
	ID, Title, Description string
	Content                templ.Component
	Wide                   bool
	Source                 []SourceFile
}

type SourceFile struct {
	Name, Code string
}

type GalleryOptions struct {
	Route, Section string
	Page           *reference.Page
}

func (d GalleryOptions) exampleURL(id string) string {
	q := url.Values{"example": {id}}
	if d.Page == nil || !strings.HasPrefix(id, d.Page.Slug+"-demo-") {
		q.Set("fixtures", "1")
	}
	return d.Route + "?" + q.Encode()
}

func (d GalleryOptions) upstreamURL(id string) string {
	slug := d.Page.Upstream
	if slug == "docs-back-top" {
		return "https://github.com/ant-design/ant-design/tree/6.7.4/components/back-top/demo"
	}
	id = slug + strings.TrimPrefix(id, d.Page.Slug)
	return "https://ant.design/components/" + slug + "-cn#" + id
}
