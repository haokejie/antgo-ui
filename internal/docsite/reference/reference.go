// Package reference describes the documentation shared by the generator and the Go site.
package reference

type Field struct {
	Name, Type, Description string
	Default                 string `json:",omitempty"`
	Target                  string `json:",omitempty"`
}

type Value struct {
	Name, Value string
	Description string `json:",omitempty"`
}
type Enum struct {
	Name   string
	Values []Value
}
type Table struct {
	Name, ID string
	Fields   []Field
}
type Example struct {
	Key, Title, Description string
	Function, Kind          string
	Wide                    bool   `json:",omitempty"`
	Code                    string `json:",omitempty"`
}
type Part struct{ Name, Description string }
type Question struct{ Question, Answer string }

type Page struct {
	Sortable                      bool   `json:",omitempty"`
	PageCSS                       string `json:",omitempty"`
	PageJS                        string `json:",omitempty"`
	Slug, Name, Package, Upstream string
	Group, Subtitle               string
	Order                         int
	Description, When             string
	Columns                       int
	Examples                      []Example
	Parts                         []Part            `json:",omitempty"`
	FAQ                           []Question        `json:",omitempty"`
	Tokens                        map[string]string `json:",omitempty"`
	Tables                        []Table           `json:",omitempty"`
	Enums                         []Enum            `json:",omitempty"`
	CSS                           string            `json:",omitempty"`
	JS                            string            `json:",omitempty"`
}
