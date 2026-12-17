package tabledemo

import (
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"net/http"
	"strconv"
)

type editable struct {
	Key     string `json:"key"`
	Name    string `json:"name"`
	Age     string `json:"age"`
	Address string `json:"address"`
	Editing bool   `json:"editing"`
}
type directory struct {
	Rows []editable `json:"rows"`
}

func editTable(mux *http.ServeMux, app *antgo.App, id string, byRow bool) (templ.Component, error) {
	count := 2
	if byRow {
		count = 10
	}
	initial := directory{}
	for _, r := range edwards(count) {
		initial.Rows = append(initial.Rows, editable{Key: r.Key, Name: r.Name, Age: strconv.Itoa(r.Age), Address: r.Address})
	}
	ref := form.NewRef(id, option.Some(initial))
	var editor *form.ListRenderer[directory]
	contentFor := func() templ.Component {
		return form.List(
			form.ListProps{Name: form.Path("rows")},
			func(fields []form.ListField, ops form.ListOperations) templ.Component {
				return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
					data := make([]editable, len(fields))
					for i, f := range fields {
						if err := json.Unmarshal(f.Value, &data[i]); err != nil {
							return err
						}
						data[i].Key = f.Key
					}
					var cols []table.Column[editable]
					for _, name := range []string{"name", "age", "address"} {
						cols = append(
							cols,
							table.Column[editable]{
								Title:     content.Text(name),
								DataIndex: name,
								Render: func(_ context.Context, v value.Value, r editable, i int) (content.Node, error) {
									if byRow && r.Editing || !byRow && name == "name" {
										return content.View(form.Item(
											form.ItemProps{Name: fields[i].Path(name), NoStyle: true, Rules: []form.Rule{form.Required("Please input " + name)}},
											input.New(input.Props{Attrs: templ.Attributes{"aria-label": name}, Variant: config.Borderless}),
										)), nil
									}
									var text string
									if err := v.Decode(&text); err != nil {
										return content.Node{}, err
									}
									return content.Text(text), nil
								},
							},
						)
					}
					cols = append(
						cols,
						table.Column[editable]{
							Key:   "operation",
							Title: content.Text("operation"),
							Render: func(_ context.Context, _ value.Value, r editable, i int) (content.Node, error) {
								if !byRow {
									return content.View(buttonFor("Delete", ops.Remove(i))), nil
								}
								field := fields[i]
								change := func(edit bool) event.Action { return form.SetFieldValue(ref, field.Path("editing"), edit) }
								if !r.Editing {
									return content.View(buttonFor("Edit", change(true), editor.Refresh())), nil
								}
								r.Editing = false
								return content.View(row(
									buttonFor("Save", change(false), editor.Refresh()),
									buttonFor("Cancel", form.SetFieldValue(ref, field.Path(), r), editor.Refresh()),
								)), nil
							},
						},
					)
					body := table.New(table.Props[editable]{DataSource: data, Columns: cols, Pagination: false, Bordered: true})
					if byRow {
						return body.Render(ctx, w)
					}
					n := strconv.Itoa(len(data))
					add := ops.Add(editable{Name: "Edward King " + n, Age: "32", Address: "London, Park Lane no. " + n})
					return stack(
						button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](add)}, antgo.Text("Add a row")),
						body,
					).Render(ctx, w)
				})
			},
		)
	}
	var err error
	editor, err = form.NewListFieldsRenderer("/actions/table/"+id, id+"-fields", form.Props[directory]{Ref: ref}, contentFor)
	if err != nil {
		return nil, err
	}
	mux.Handle(editor.Path(), app.EventHandler(editor))
	return editor.Form(), nil
}

// Demo: edit-cell
func EditCell(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return editTable(mux, app, "table-edit-cell", false)
}

// Demo: edit-row
func EditRow(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return editTable(mux, app, "table-edit-row", true)
}
