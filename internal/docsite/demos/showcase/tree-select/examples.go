package treeselectdemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/treeselect"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"slices"
	"strconv"
)

func node(value, title string, children ...treeselect.Node) treeselect.Node {
	return treeselect.Node{Value: value, Title: content.Text(title), Children: children}
}
func family() []treeselect.Node {
	var leaves []treeselect.Node
	for i := 1; i <= 6; i++ {
		name := "leaf" + strconv.Itoa(i)
		leaves = append(leaves, node(name, name))
	}
	return []treeselect.Node{node(
		"parent 1",
		"parent 1",
		node("parent 1-0", "parent 1-0", leaves...),
		node("parent 1-1", "parent 1-1", node("leaf11", "leaf11")),
	)}
}
func tree() []treeselect.Node {
	return []treeselect.Node{node("0-0", "Node1", node("0-0-1", "Child Node1"), node("0-0-2", "Child Node2")), node("0-1", "Node2")}
}

// Demo: basic
func Basic() templ.Component {
	return treeselect.New(treeselect.Props[*string]{
		TreeData:             family(),
		ShowSearch:           true,
		AllowClear:           true,
		TreeDefaultExpandAll: true,
		Style:                width("100%"),
		Placeholder:          "Please select",
		PopupStyle:           semantic.Style{"max-height": "400px", "overflow": "auto"},
	})
}

// Demo: multiple
func Multiple() templ.Component {
	return treeselect.New(treeselect.Props[[]string]{
		TreeData:             family(),
		ShowSearch:           true,
		AllowClear:           true,
		TreeDefaultExpandAll: true,
		Style:                width("100%"),
		Placeholder:          "Please select",
		Multiple:             true,
	})
}

// Demo: treeData
func TreeData() templ.Component {
	return treeselect.New(treeselect.Props[*string]{TreeData: tree(), TreeDefaultExpandAll: true, Style: width("100%"), Placeholder: "Please select"})
}

// Demo: checkable
func Checkable() templ.Component {
	nodes := []treeselect.Node{
		node("0-0", "Node1", node("0-0-0", "Child Node1")),
		node("0-1", "Node2", node("0-1-0", "Child Node3"), node("0-1-1", "Child Node4"), node("0-1-2", "Child Node5")),
	}
	return treeselect.New(treeselect.Props[[]string]{
		TreeData:            nodes,
		DefaultValue:        option.Some([]string{"0-0-0"}),
		TreeCheckable:       true,
		ShowCheckedStrategy: treeselect.ShowParent,
		Placeholder:         "Please select",
		Style:               width("100%"),
	})
}

// Demo: async
func Async(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	var load event.Binding[treeselect.Load]
	field := func(loaded bool) templ.Component {
		items := tree()
		if !loaded {
			items[0].Children = nil
			items[0].IsLeaf = option.Some(false)
		}
		return treeselect.New(treeselect.Props[*string]{
			ID:          "tree-select-async-field",
			TreeData:    items,
			LoadData:    load,
			Placeholder: "Please select",
			Style:       width("100%"),
		})
	}
	var err error
	load, err = updateRegion(mux, app, "tree-select-async", func(treeselect.Load) templ.Component { return field(true) })
	if err != nil {
		return nil, err
	}
	return antgo.Region("tree-select-async", field(false)), nil
}

// Demo: treeLine
func TreeLine(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	field := func(e checkbox.GroupChange[string]) templ.Component {
		var lines any = false
		if slices.Contains(e.Values, "treeLine") {
			lines = treeselect.LineConfig{ShowLeafIcon: slices.Contains(e.Values, "showLeafIcon")}
		}
		return treeselect.New(treeselect.Props[*string]{
			ID:       "treeline-field",
			TreeData: family(),
			TreeLine: lines,
			TreeIcon: slices.Contains(e.Values, "showIcon"),
			Style:    width("300px"),
		})
	}
	change, err := updateRegion(mux, app, "treeline-preview", field)
	if err != nil {
		return nil, err
	}
	var options []checkbox.GroupOption[string]
	for _, name := range []string{"showIcon", "treeLine", "showLeafIcon"} {
		options = append(options, checkbox.GroupOption[string]{Value: name, Label: antgo.Text(name)})
	}
	start := []string{"treeLine"}
	return column(
		checkbox.Group(checkbox.GroupProps[string]{Options: options, DefaultValue: option.Some(start), OnChange: change}),
		antgo.Region("treeline-preview", field(checkbox.GroupChange[string]{Values: start})),
	), nil
}

// Demo: placement
func Placement(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(mux, app, "placement", "topLeft", []string{"topLeft", "topRight", "bottomLeft", "bottomRight"}, func(place string) templ.Component {
		return treeselect.New(treeselect.Props[*string]{
			Placement:             place,
			Placeholder:           "Please select",
			TreeData:              tree(),
			PopupMatchSelectWidth: false,
			PopupStyle:            semantic.Style{"min-width": "300px"},
		})
	})
}

// Demo: variant
func Variant() templ.Component {
	field := func(v config.Variant) templ.Component {
		return treeselect.New(treeselect.Props[*string]{Variant: v, Placeholder: "Please select", TreeData: tree(), Style: width("100%")})
	}
	return column(field(config.Outlined), field(config.Filled), field(config.Borderless), field(config.Underlined))
}

// Demo: status
func Status() templ.Component {
	return column(
		treeselect.New(treeselect.Props[*string]{Status: "error", Placeholder: "Error"}),
		treeselect.New(treeselect.Props[*string]{Status: "warning", Placeholder: "Warning"}),
		treeselect.New(treeselect.Props[[]string]{Multiple: true, Status: "error", Placeholder: "Error multiple"}),
		treeselect.New(treeselect.Props[[]string]{Multiple: true, Status: "warning", Placeholder: "Warning multiple"}),
	)
}

// Demo: maxCount
func MaxCount(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	items := []treeselect.Node{
		node("parent1", "Parent 1", node("child1-1", "Child 1-1"), node("child1-2", "Child 1-2")),
		node("parent2", "Parent 2", node("child2-1", "Child 2-1"), node("child2-2", "Child 2-2")),
	}
	change, err := updateRegion(mux, app, "tree-count", func(e treeselect.Change[[]string]) templ.Component {
		var selected []string
		if err := e.Value.Decode(&selected); err != nil {
			return antgo.Text(err.Error())
		}
		return antgo.Text(fmt.Sprintf("%d / 3", len(selected)))
	})
	if err != nil {
		return nil, err
	}
	return treeselect.New(treeselect.Props[[]string]{
		TreeData:      items,
		TreeCheckable: true,
		Multiple:      true,
		MaxCount:      option.Some(3),
		DefaultValue:  option.Some([]string{"child1-1"}),
		Placeholder:   "Please select",
		Style:         width("100%"),
		Suffix:        content.View(antgo.Region("tree-count", antgo.Text("1 / 3"))),
		OnChange:      change,
	}), nil
}

// Demo: suffix
func Suffix() templ.Component {
	return treeselect.New(treeselect.Props[*string]{
		TreeData:             family(),
		ShowSearch:           true,
		AllowClear:           true,
		Prefix:               content.Text("Prefix"),
		Style:                width("100%"),
		TreeDefaultExpandAll: true,
		Placeholder:          "Please select",
	})
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(treeselect.Props[*string]).Variant == config.Filled {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border": "1px solid #722ed1", "background-color": "#f9f0ff"}}}
		}
		return semantic.Slots{}
	}
	return column(
		treeselect.New(treeselect.Props[*string]{
			TreeData:    tree(),
			Placeholder: "Object styles",
			Prefix:      content.Text("✅"),
			Styles:      semantic.Styles{"root": {"border-radius": "8px", "border-color": "#1677ff"}},
		}),
		treeselect.New(treeselect.Props[*string]{
			TreeData:        tree(),
			Placeholder:     "Function styles",
			Prefix:          content.Text("✅"),
			Variant:         config.Filled,
			ResolveSemantic: resolve,
		}),
	)
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
}

func choose(mux *http.ServeMux, app *antgo.App, name, current string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	id := "showcase-tree-select-" + name
	var options []radio.GroupOption[string]
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]]("/actions/"+id, func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
		if e.Value == nil || !slices.Contains(labels, *e.Value) {
			return event.Result{}, errors.New("invalid option")
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return column(
		radio.Group(radio.GroupProps[string]{
			OptionType:   radio.ButtonOption,
			Options:      options,
			DefaultValue: option.Some(&current),
			OnChange:     change.Binding(),
		}),
		antgo.Region(id, render(current)),
	), nil
}

func updateRegion[E any](mux *http.ServeMux, app *antgo.App, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E]("/actions/"+id, func(_ context.Context, e E) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func width(size string) semantic.Style { return semantic.Style{"width": size, "max-width": "100%"} }
