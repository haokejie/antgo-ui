package formdemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/autocomplete"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/cascader"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/mentions"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/rate"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/components/timepicker"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/components/transfer"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/components/treeselect"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
)

type person struct {
	First string
	Last  string
}

func listDemo[A any](mux *http.ServeMux, app *antgo.App, name string, initial A, items func() templ.Component) (templ.Component, error) {
	id := "form-list-" + name
	p := form.Props[A]{
		Ref:      form.NewRef(id, option.Some(initial)),
		Layout:   "vertical",
		Preserve: option.Some(false),
		OnFinish: success[A](),
	}
	renderer, err := form.NewListRenderer("/actions/"+id, id+"-editor", p, func() templ.Component { return column(items(), submit("Submit")) })
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return antgo.Region(id+"-editor", renderer.Form()), nil
}
func add(label string, command event.Command) templ.Component {
	return button.New(
		button.Props{Type: button.Dashed, Block: true, OnClick: event.Do[button.Click](command)},
		antgo.Text("＋ "+label),
	)
}
func memberList(mux *http.ServeMux, app *antgo.App, id string, people []person, sortable bool) (templ.Component, error) {
	type model struct{ Users []person }
	return listDemo(mux, app, id, model{Users: people}, func() templ.Component {
		return form.List(form.ListProps{Name: form.Path("Users")}, func(fields []form.ListField, ops form.ListOperations) templ.Component {
			var rows []templ.Component
			for _, f := range fields {
				var handles []templ.Component
				if sortable {
					handles = append(
						handles,
						element.New(
							"span",
							element.Props{Class: "showcase-member-handle", Attrs: templ.Attributes{"draggable": "true", "title": "Drag to reorder"}},
							gripIcon(),
						),
					)
					for i := range fields {
						if i == f.Index {
							continue
						}
						handles = append(
							handles,
							button.New(
								button.Props{
									Class:   "showcase-member-move",
									Attrs:   templ.Attributes{"data-move-to": strconv.Itoa(i)},
									OnClick: event.Do[button.Click](ops.Move(f.Index, i)),
								},
								antgo.Text(fmt.Sprintf("Move to %d", i+1)),
							),
						)
					}
				}
				cell := func(name string) templ.Component {
					return form.Item(
						form.ItemProps{Name: f.Path(name), Rules: []form.Rule{required(name + " name")}},
						input.New(input.Props{Placeholder: name + " Name", Style: width("135px")}),
					)
				}
				rows = append(rows, element.New("div", element.Props{Class: "showcase-member", Attrs: templ.Attributes{"data-member-index": strconv.Itoa(f.Index)}},
					flex.New(
						flex.Props{Gap: "small", Align: "baseline", Wrap: true},
						antgo.Group(handles...),
						cell("First"),
						cell("Last"),
						action("−", ops.Remove(f.Index)),
					)))
			}
			return column(append(rows, add("Add field", ops.Add(person{})))...)
		})
	})
}
func field(name, label string, control templ.Component, rules ...form.Rule) templ.Component {
	return form.Item(form.ItemProps{Name: form.Path(name), Label: label, Rules: rules}, control)
}
func textField(name, label, placeholder string, rules ...form.Rule) templ.Component {
	return field(name, label, input.New(input.Props{Placeholder: placeholder}), rules...)
}
func required(label string) form.Rule { return form.Required("Please input " + label + "!") }
func submit(label string) templ.Component {
	return button.New(button.Props{HTMLType: button.Submit, Type: button.Primary}, antgo.Text(label))
}
func reset() templ.Component {
	return button.New(button.Props{HTMLType: button.Reset}, antgo.Text("Reset"))
}
func action(label string, actions ...event.Action) templ.Component {
	return button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
}
func success[A any]() event.Binding[form.Submit[A]] {
	return event.Do[form.Submit[A]](message.Success("Success"))
}
func selectField(placeholder string, values ...string) templ.Component {
	var items []selectbox.Option
	for _, value := range values {
		items = append(items, selectbox.Option{Value: value, Label: content.Text(value)})
	}
	return selectbox.New(selectbox.Props[*string]{Placeholder: placeholder, Options: items, Style: width("100%")})
}
func formColumns() (*grid.ColProps, *grid.ColProps) {
	return &grid.ColProps{XS: 24, SM: 8}, &grid.ColProps{XS: 24, SM: 16}
}

type account struct {
	Username string
	Password string
	Remember bool
}

func signIn(id, layout string, showLabels bool) templ.Component {
	p := form.Props[account]{
		ID:            "form-" + id,
		Layout:        layout,
		InitialValues: option.Some(account{Remember: true}),
		OnFinish:      success[account](),
	}
	name, password := "", ""
	var prefix, lock content.Node
	if showLabels {
		name, password = "Username", "Password"
		p.LabelCol, p.WrapperCol = formColumns()
	} else {
		prefix, lock = content.View(userIcon()), content.View(lockIcon())
	}
	username := field(
		"Username",
		name,
		input.New(input.Props{Prefix: prefix, Placeholder: nameOrHint(showLabels, "Username")}),
		required("your username"),
	)
	secret := field(
		"Password",
		password,
		input.Password(input.PasswordProps{Props: input.Props{Prefix: lock, Placeholder: nameOrHint(showLabels, "Password")}}),
		required("your password"),
	)
	if layout == "inline" {
		return form.New(p, username, secret, submit("Log in"))
	}
	remember := form.Item(
		form.ItemProps{Name: form.Path("Remember"), NoStyle: true},
		checkbox.New(checkbox.Props{}, antgo.Text("Remember me")),
	)
	if showLabels {
		return form.New(
			p,
			username,
			secret,
			form.Item(form.ItemProps{WrapperCol: &grid.ColProps{SM: grid.ColSize{Offset: 8, Span: 16}}}, remember),
			form.Item(form.ItemProps{WrapperCol: &grid.ColProps{SM: grid.ColSize{Offset: 8, Span: 16}}}, submit("Submit")),
		)
	}
	p.Style = width("360px")
	return form.New(p, username, secret, flex.New(
		flex.Props{Justify: "space-between", Wrap: true},
		remember,
		button.New(button.Props{Type: button.Link}, antgo.Text("Forgot password")),
	),
		button.New(button.Props{Type: button.Primary, Block: true, HTMLType: button.Submit}, antgo.Text("Log in")), row(antgo.Text("or"), button.New(button.Props{Type: button.Link}, antgo.Text("Register now!"))))
}
func nameOrHint(labels bool, hint string) string {
	if labels {
		return ""
	}
	return hint
}

type formFields struct {
	First  string
	Second string
}

func layoutFields(p form.Props[formFields]) templ.Component {
	if p.Layout == "horizontal" {
		p.LabelCol, p.WrapperCol = formColumns()
	}
	p.OnFinish = success[formFields]()
	return form.New(
		p,
		textField("First", "Field A", "input placeholder", required("Field A")),
		textField("Second", "Field B", "input placeholder"),
		submit("Submit"),
	)
}
func controls(p form.Props[struct{}], extra bool) templ.Component {
	p.LabelCol, p.WrapperCol = formColumns()
	var items []templ.Component
	add := func(name string, control templ.Component) {
		items = append(items, form.Item(form.ItemProps{Label: name}, control))
	}
	if extra {
		add("Checkbox", checkbox.New(checkbox.Props{}, antgo.Text("Checkbox")))
		add(
			"Radio",
			radio.Group(radio.GroupProps[string]{Options: []radio.GroupOption[string]{{Value: "apple", Label: antgo.Text("Apple")}, {Value: "pear", Label: antgo.Text("Pear")}}}),
		)
	}
	add("Input", input.New(input.Props{}))
	add("Select", selectField("", "Demo"))
	add(
		"TreeSelect",
		treeselect.New(treeselect.Props[*string]{TreeData: []treeselect.Node{{
			Value:    "light",
			Title:    content.Text("Light"),
			Children: []treeselect.Node{{Value: "bamboo", Title: content.Text("Bamboo")}},
		}}}),
	)
	add(
		"Cascader",
		cascader.New[string](cascader.Props[string]{Options: []cascader.Option{{
			Value:    "zhejiang",
			Label:    content.Text("Zhejiang"),
			Children: []cascader.Option{{Value: "hangzhou", Label: content.Text("Hangzhou")}},
		}}}),
	)
	add("DatePicker", datepicker.New(datepicker.Props{}))
	if extra {
		add("RangePicker", datepicker.Range(datepicker.RangeProps{}))
	}
	add("InputNumber", inputnumber.New(inputnumber.Props[*float64]{}))
	if extra {
		add("TextArea", input.TextArea(input.TextAreaProps{Rows: option.Some(4)}))
	}
	add("Switch", switcher.New(switcher.Props{}))
	if extra {
		add(
			"Upload",
			upload.New(
				upload.Props{ListType: upload.PictureCard, BeforeUpload: upload.BeforeRule{Decision: upload.Keep}},
				antgo.Text("＋ Upload"),
			),
		)
	}
	add("Button", button.New(button.Props{}, antgo.Text("Button")))
	if extra {
		add("Slider", slider.New(slider.Props[float64]{}))
		add("ColorPicker", colorpicker.New(colorpicker.Props{}))
		add("Rate", rate.New(rate.Props{}))
		add("Mentions", mentions.New(mentions.Props{}))
		add(
			"Transfer",
			element.New("div", element.Props{Style: semantic.Style{"overflow-x": "auto"}}, transfer.New(transfer.Props[string]{})),
		)
		add(
			"Tree",
			tree.New(tree.Props[string]{TreeData: []tree.Node{{Key: "1", Title: content.Text("parent"), Children: []tree.Node{{Key: "2", Title: content.Text("leaf")}}}}}),
		)
	}
	return form.New(p, items...)
}

// Demo: basic
func Basic() templ.Component {
	return signIn("basic", "horizontal", true)
}

// Demo: control-hooks
func ControlHooks(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type model struct {
		Note            string
		Gender          *string
		CustomizeGender string
	}
	ref := form.NewRef("form-hooks", option.Some(model{}))
	p := form.Props[model]{Ref: ref, OnFinish: success[model]()}
	p.LabelCol, p.WrapperCol = formColumns()
	selected := expr.Get(expr.Values(), expr.Literal("value"))
	greetings := expr.Literal(map[string]string{"male": "Hi, man!", "female": "Hi, lady!", "other": "Hi there!"})
	values := expr.Object(map[string]expr.Expression{
		"Note":            expr.Get(greetings, selected),
		"Gender":          selected,
		"CustomizeGender": expr.Call("coalesce", expr.Get(expr.Value(), expr.Literal("CustomizeGender")), expr.Literal("")),
	})
	gender := state.Update(ref.Values(), expr.If(expr.Boolean(selected), values, expr.Value()))
	custom, err := form.NewUpdateRenderer("/queries/form-custom-gender", "form-custom-gender", p, form.UpdateProps[model]{
		ItemProps: form.ItemProps{NoStyle: true, Dependencies: []form.NamePath{form.Path("Gender")}},
		Render: func(info form.UpdateInfo[model]) templ.Component {
			if info.Current.Gender != nil && *info.Current.Gender == "other" {
				return textField("CustomizeGender", "Customize Gender", "", required("your gender"))
			}
			return antgo.Text("")
		}})
	if err != nil {
		return nil, err
	}
	mux.Handle(custom.Path(), app.EventHandler(custom))
	options := []selectbox.Option{
		{Value: "male", Label: content.Text("male")},
		{Value: "female", Label: content.Text("female")},
		{Value: "other", Label: content.Text("other")},
	}
	return form.New(p, textField("Note", "Note", "", required("a note")),
		field(
			"Gender",
			"Gender",
			selectbox.New(selectbox.Props[*string]{
				Options:     options,
				AllowClear:  true,
				Placeholder: "Select a option and change input text above",
				OnChange:    event.Do[selectbox.Change[*string]](gender),
			}),
			required("gender"),
		),
		custom.Item(), row(
			submit("Submit"),
			reset(),
			action("Fill form", ref.SetFieldsValue(model{Note: "Hello world!", Gender: ptr("male")})),
		)), nil
}

// Demo: layout
func Layout(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(mux, app, "layout", "Horizontal", []string{"Horizontal", "Vertical", "Inline"}, func(label string) templ.Component {
		return layoutFields(form.Props[formFields]{ID: "form-layout", Layout: strings.ToLower(label)})
	})
}

// Demo: layout-multiple
func LayoutMultiple() templ.Component {
	mixed := func(layout, other string) templ.Component {
		return form.New(
			form.Props[formFields]{ID: "form-mixed-" + layout, Layout: layout},
			textField("First", layout, ""),
			form.Item(form.ItemProps{Name: form.Path("Second"), Layout: other, Label: other}, input.New(input.Props{})),
		)
	}
	return column(mixed("horizontal", "vertical"), mixed("vertical", "horizontal"))
}

// Demo: disabled
func Disabled(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	field := func(e checkbox.Change) templ.Component {
		return controls(form.Props[struct{}]{ID: "form-disabled-fields", Disabled: option.Some(e.Checked)}, true)
	}
	change, err := updateRegion(mux, app, "form-disabled-preview", field)
	if err != nil {
		return nil, err
	}
	return column(
		checkbox.New(checkbox.Props{OnChange: change, DefaultChecked: option.Some(true)}, antgo.Text("Form disabled")),
		antgo.Region("form-disabled-preview", field(checkbox.Change{Checked: true})),
	), nil
}

// Demo: variant
func Variant() templ.Component {
	ref := form.NewRef("form-variant-fields", option.Some(struct{}{}))
	var options []radio.GroupOption[string]
	for _, name := range []string{"Outlined", "Filled", "Borderless", "Underlined"} {
		set := ref.SetVariant(config.Variant(strings.ToLower(name)))
		options = append(options, radio.GroupOption[string]{Value: name, Label: antgo.Text(name), OnChange: event.Do[radio.ChoiceChange[string]](set)})
	}
	return column(
		radio.Group(radio.GroupProps[string]{OptionType: radio.ButtonOption, Options: options, DefaultValue: option.Some(ptr("Outlined"))}),
		controls(form.Props[struct{}]{Ref: ref, Variant: config.Outlined}, true),
	)
}

// Demo: required-mark
func RequiredMark() templ.Component {
	mode := state.New("form-required-mark", ptr("Default"))
	var options []radio.GroupOption[string]
	for _, name := range []string{"Default", "Optional", "Hidden", "Customize"} {
		options = append(options, radio.GroupOption[string]{Value: name, Label: antgo.Text(name)})
	}
	mark := form.RequiredMarkRender(func(label templ.Component, required bool) templ.Component {
		text, color := "Optional", "orange"
		if required {
			text, color = "Required", "red"
		}
		custom := antgo.ShowWhen(state.Is(mode, ptr("Customize")), tag.New(tag.Props{Color: option.Some(color)}, antgo.Text(text)))
		if required {
			star := element.New("span", element.Props{Style: semantic.Style{"color": "var(--ant-color-error)", "margin-inline-end": "4px"}}, antgo.Text("*"))
			return antgo.Group(antgo.ShowWhen(state.Is(mode, ptr("Default")), star), custom, label)
		}
		hint := element.New("span", element.Props{Style: semantic.Style{"color": "var(--ant-color-text-tertiary)"}}, antgo.Text("（可选）"))
		return antgo.Group(custom, label, antgo.ShowWhen(state.Is(mode, ptr("Optional")), hint))
	})
	return column(
		radio.Group(radio.GroupProps[string]{OptionType: radio.ButtonOption, Options: options, Bind: state.Bind(mode)}),
		layoutFields(form.Props[formFields]{ID: "form-mark", Layout: "vertical", RequiredMark: mark}),
	)
}

// Demo: size
func Size(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(mux, app, "size", "Medium", []string{"Small", "Medium", "Large"}, func(name string) templ.Component {
		return controls(form.Props[struct{}]{ID: "form-size-fields", Size: config.Size(strings.ToLower(name))}, false)
	})
}

// Demo: layout-can-wrap
func LayoutCanWrap() templ.Component {
	type values struct{ User, Password, Confirm string }
	return form.New(form.Props[values]{
		ID:         "form-label-wrap",
		LabelCol:   &grid.ColProps{Flex: "110px"},
		WrapperCol: &grid.ColProps{Flex: 1},
		LabelWrap:  option.Some(true),
		LabelAlign: "left",
		Colon:      option.Some(false),
		OnFinish:   success[values](),
	},
		textField("User", "Normal label", "", required("username")), textField("Password", "A super long label text", "", required("a value")), textField("Confirm", "A super long label text", ""), submit("Submit"))
}

// Demo: warning-only
func WarningOnly() templ.Component {
	type values struct{ URL string }
	ref := form.NewRef("form-warning", option.Some(values{}))
	return form.New(form.Props[values]{Ref: ref, Layout: "vertical", OnFinish: success[values]()},
		textField(
			"URL",
			"URL",
			"input placeholder",
			required("URL"),
			form.Rule{Type: "url", WarningOnly: option.Some(true)},
			form.Rule{Type: "string", Min: option.Some(6.0)},
		),
		row(submit("Submit"), action("Fill", ref.SetFieldsValue(values{URL: "https://ant.design/"}))))
}

// Demo: useWatch
func UseWatch(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type values struct {
		Name string
		Age  *float64
	}
	ref := form.NewRef("form-watch", option.Some(values{}))
	watch := form.Watch(form.WatchProps[value.Value]{Query: ref.GetFieldValue(form.Path("Name"))})
	return form.New(
		form.Props[values]{Ref: ref, Layout: "vertical"},
		textField("Name", "Name (Watch to trigger rerender)", ""),
		field("Age", "Age (Not Watch)", inputnumber.New(inputnumber.Props[*float64]{})),
		element.New("pre", element.Props{}, antgo.Text("Name Value: "), watch),
	), nil
}

// Demo: validate-trigger
func ValidateTrigger() templ.Component {
	type values struct{ A, B, C string }
	max := form.Rule{Max: option.Some(3.0)}
	return form.New(form.Props[values]{ID: "form-trigger", Layout: "vertical"},
		form.Item(
			form.ItemProps{Name: form.Path("A"), Label: "Field A", ValidateTrigger: "blur", Rules: []form.Rule{max}},
			input.New(input.Props{Placeholder: "Validate required onBlur"}),
		),
		form.Item(
			form.ItemProps{Name: form.Path("B"), Label: "Field B", ValidateDebounce: time.Second, Rules: []form.Rule{max}},
			input.New(input.Props{Placeholder: "Validate required debounce after 1s"}),
		),
		form.Item(
			form.ItemProps{
				Name:          form.Path("C"),
				Label:         "Field C",
				ValidateFirst: true,
				Rules:         []form.Rule{{Max: option.Some(6.0)}, {Max: option.Some(3.0), Message: "Continue input to exceed 6 chars"}},
			},
			input.New(input.Props{Placeholder: "Validate one by one"}),
		))
}

// Demo: validate-only
func ValidateOnly() templ.Component {
	type values struct{ Name, Age string }
	ref := form.NewRef("form-validate-only", option.Some(values{}))
	disabled := state.New("validate-only-disabled", true)
	check := ref.ValidateFields(form.ValidateOptions{
		ValidateOnly: true,
		OnSuccess:    event.Do[value.Value](state.Set(disabled, false)),
		OnFailure:    event.Do[form.ValidateFailed](state.Set(disabled, true)),
	})
	return form.New(form.Props[values]{Ref: ref, Layout: "vertical", OnValuesChange: event.Do[form.ValuesChange](check), OnFinish: success[values]()},
		textField("Name", "Name", "", required("name")), textField("Age", "Age", "", required("age")),
		row(
			button.New(
				button.Props{Type: button.Primary, HTMLType: button.Submit, DisabledWhen: state.Truth(disabled)},
				antgo.Text("Submit"),
			),
			action("Reset", ref.Reset(), state.Set(disabled, true)),
		))
}

// Demo: form-item-path
func FormItemPath() templ.Component {
	type profile struct {
		FirstName, LastName string
		Age                 *float64
	}
	type values struct{ User profile }
	item := func(key, label string, control templ.Component) templ.Component {
		return form.Item(form.ItemProps{Name: form.Path("User", key), Label: label}, control)
	}
	return form.New(
		form.Props[values]{ID: "form-path", Layout: "vertical", OnFinish: success[values]()},
		item("FirstName", "First Name", input.New(input.Props{})),
		item("LastName", "Last Name", input.New(input.Props{})),
		item("Age", "Age", inputnumber.New(inputnumber.Props[*float64]{})),
		submit("Submit"),
	)
}

// Demo: dynamic-form-item
func DynamicFormItem(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type values struct{ Names []string }
	check, err := form.NewValidator("/validators/passenger-count", func(_ context.Context, v form.Validation[values]) ([]string, error) {
		if len(v.Values.Names) < 2 {
			return []string{"At least 2 passengers"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(check.Path(), app.EventHandler(check))
	return listDemo(mux, app, "passengers", values{Names: []string{}}, func() templ.Component {
		return form.List(form.ListProps{Name: form.Path("Names"), Rules: []form.Rule{{Validator: check.Binding()}}}, func(fields []form.ListField, ops form.ListOperations) templ.Component {
			var items []templ.Component
			for _, f := range fields {
				label := ""
				if f.Index == 0 {
					label = "Passengers"
				}
				items = append(
					items,
					row(
						form.Item(
							form.ItemProps{Name: f.Path(), Label: label, Rules: []form.Rule{required("passenger's name")}},
							input.New(input.Props{Placeholder: "passenger name"}),
						),
						action("−", ops.Remove(f.Index)),
					),
				)
			}
			items = append(
				items,
				add("Add field", ops.Add("")),
				add("Add field at head", ops.Add("The head item", 0)),
				form.ErrorList(form.ErrorListProps{Name: form.Path("Names")}),
			)
			return column(items...)
		})
	})
}

// Demo: dynamic-form-items
func DynamicFormItems(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return memberList(mux, app, "members", []person{}, false)
}

// Demo: dynamic-form-items-drag-sorting
func DynamicFormItemsDragSorting(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return memberList(mux, app, "sortable", []person{{First: "John", Last: "Doe"}, {First: "Jane", Last: "Smith"}}, true)
}

// Demo: dynamic-form-items-complex
func DynamicFormItemsComplex(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type entry struct {
		Name string
		List []person
	}
	type values struct{ Items []entry }
	empty := entry{List: []person{}}
	return listDemo(mux, app, "nested", values{Items: []entry{empty}}, func() templ.Component {
		return form.List(form.ListProps{Name: form.Path("Items")}, func(fields []form.ListField, ops form.ListOperations) templ.Component {
			var cards []templ.Component
			for _, f := range fields {
				members := form.List(form.ListProps{Name: f.Path("List")}, func(children []form.ListField, nested form.ListOperations) templ.Component {
					var rows []templ.Component
					for _, child := range children {
						rows = append(
							rows,
							row(
								form.Item(form.ItemProps{Name: child.Path("First")}, input.New(input.Props{Placeholder: "first", Style: width("120px")})),
								form.Item(form.ItemProps{Name: child.Path("Last")}, input.New(input.Props{Placeholder: "second", Style: width("120px")})),
								action("−", nested.Remove(child.Index)),
							),
						)
					}
					return column(append(rows, add("Add Sub Item", nested.Add(person{})))...)
				})
				cards = append(cards, element.New("section", element.Props{Style: semantic.Style{"border": "1px solid var(--ant-color-border)", "border-radius": "8px", "padding": "16px"}},
					row(antgo.Text(fmt.Sprintf("Item %d", f.Index+1)), action("×", ops.Remove(f.Index))), form.Item(form.ItemProps{Name: f.Path("Name"), Label: "Name"}, input.New(input.Props{})), antgo.Text("List"), members))
			}
			return column(append(cards, add("Add Item", ops.Add(empty)))...)
		})
	})
}

// Demo: nest-messages
func NestMessages() templ.Component {
	type user struct {
		Name, Email, Website, Introduction string
		Age                                *float64
	}
	type values struct{ User user }
	messages := config.ValidateMessages{
		"required": "${label} is required!",
		"types":    map[string]any{"email": "${label} is not a valid email!", "number": "${label} is not a valid number!"},
	}
	item := func(name string, control templ.Component, rules ...form.Rule) templ.Component {
		return form.Item(form.ItemProps{Name: form.Path("User", name), Label: name, Rules: rules}, control)
	}
	return form.New(form.Props[values]{ID: "form-nest-messages", ValidateMessages: messages, OnFinish: success[values]()},
		item("Name", input.New(input.Props{}), form.Rule{Required: option.Some(true)}), item("Email", input.New(input.Props{}), form.Rule{Type: "email"}), item(
			"Age",
			inputnumber.New(inputnumber.Props[*float64]{}),
			form.Rule{Type: "number", Min: option.Some(0.0), Max: option.Some(99.0)},
		), item("Website", input.New(input.Props{})), item("Introduction", input.TextArea(input.TextAreaProps{})), submit("Submit"))
}

// Demo: complex-form-control
func ComplexFormControl() templ.Component {
	type address struct {
		Province *string
		Street   string
	}
	type values struct {
		Username    string
		Address     address
		Year, Month string
	}
	part := func(path form.NamePath, label string, control templ.Component) templ.Component {
		return form.Item(form.ItemProps{Name: path, NoStyle: true, Rules: []form.Rule{required(label)}}, control)
	}
	return form.New(form.Props[values]{ID: "form-complex-controls", OnFinish: success[values]()},
		form.Item(
			form.ItemProps{Label: "Username"},
			row(
				part(form.Path("Username"), "username", input.New(input.Props{Placeholder: "Please input", Style: width("160px")})),
				tooltip.New(
					tooltip.Props{Title: content.Text("Useful information")},
					element.New("span", element.Props{}, antgo.Text("Need Help?")),
				),
			),
		),
		form.Item(
			form.ItemProps{Label: "Address"},
			space.Compact(
				space.CompactProps{Block: true},
				part(form.Path("Address", "Province"), "province", selectField("Select province", "Zhejiang", "Jiangsu")),
				part(form.Path("Address", "Street"), "street", input.New(input.Props{Placeholder: "Input street"})),
			),
		),
		form.Item(
			form.ItemProps{Label: "BirthDate"},
			row(
				part(form.Path("Year"), "year", input.New(input.Props{Placeholder: "Input birth year", Style: width("140px")})),
				part(form.Path("Month"), "month", input.New(input.Props{Placeholder: "Input birth month", Style: width("140px")})),
			),
		), submit("Submit"))
}

// Demo: customized-form-controls
func CustomizedFormControls() templ.Component {
	type price struct {
		Amount   *float64
		Currency *string
	}
	type values struct{ Price price }
	return form.New(form.Props[values]{
		ID:            "form-price",
		Layout:        "inline",
		InitialValues: option.Some(values{Price: price{Amount: ptr(0.0), Currency: ptr("RMB")}}),
		OnFinish:      success[values](),
	},
		form.Item(form.ItemProps{Label: "Price"}, space.Compact(space.CompactProps{},
			form.Item(
				form.ItemProps{
					Name:    form.Path("Price", "Amount"),
					NoStyle: true,
					Rules:   []form.Rule{required("price"), {Type: "number", Min: option.Some(.01), Message: "Price must be greater than zero!"}},
				},
				inputnumber.New(inputnumber.Props[*float64]{}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("Price", "Currency"), NoStyle: true},
				selectbox.New(selectbox.Props[*string]{Options: []selectbox.Option{{Value: "RMB"}, {Value: "USD"}}, Style: width("90px")}),
			))), submit("Submit"))
}

// Demo: global-state
func GlobalState() templ.Component {
	type profile struct{ Email string }
	type values struct {
		Username string
		Profile  profile
	}
	initial := values{Username: "Ant Design", Profile: profile{Email: "antd@example.com"}}
	ref := form.NewRef("form-global-state", option.Some(initial))
	field := func(name ...any) templ.Component {
		return antgo.TextBind(state.Field[string](ref.Values(), form.Path(name...)))
	}
	return column(form.New(form.Props[values]{Ref: ref, Layout: "inline"},
		textField("Username", "Username", "", required("username")), form.Item(form.ItemProps{Name: form.Path("Profile", "Email"), Label: "Email"}, input.New(input.Props{}))),
		element.New("pre", element.Props{ID: "form-global-data"}, antgo.Text("Username: "), field("Username"), antgo.Text("\nEmail: "), field("Profile", "Email")))
}

// Demo: form-context
func FormContext(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type group struct {
		Group string
		Users []string
	}
	type user struct {
		Name     string
		Age      *float64
		Previous []string
	}
	open := state.New("form-user-drawer", false)
	ref := form.NewRef("form-add-user", option.Some(user{}))
	finish, err := event.NewEndpoint[form.ProviderFinish]("/actions/form-add-user", func(_ context.Context, e form.ProviderFinish) (event.Result, error) {
		var name string
		if err := e.Name.Decode(&name); err != nil {
			return event.Result{}, err
		}
		if name != "userForm" {
			return event.Result{}, nil
		}
		var current user
		if err := e.Values.Decode(&current); err != nil {
			return event.Result{}, err
		}
		if current.Age == nil {
			return event.Result{}, errors.New("missing age")
		}
		target, ok := e.Forms["basicForm"]
		if !ok {
			return event.Result{}, errors.New("missing group form")
		}
		label := fmt.Sprintf("%s (%g)", current.Name, *current.Age)
		return event.Result{Commands: []event.Command{
			target.SetFieldValue(form.Path("Users"), append(current.Previous, label)),
			event.Send(state.Set(open, false)),
			event.Send(ref.SetFieldsValue(user{Previous: append(current.Previous, label)})),
		}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	return form.Provider(form.ProviderProps{ID: "form-context", OnFormFinish: finish.Binding()},
		form.New(form.Props[group]{ID: "form-group", Name: option.Some("basicForm"), OnFinish: success[group]()},
			textField("Group", "Group Name", "", required("group name")), field(
				"Users",
				"User List",
				selectbox.New(selectbox.Props[[]string]{Mode: selectbox.Tags, Disabled: option.Some(true), Placeholder: "No user yet"}),
			), row(submit("Submit"), action("Add User", state.Set(open, true)))),
		drawer.New(
			drawer.Props{Title: content.Text("Basic Drawer"), Bind: state.Bind(open)},
			form.New(
				form.Props[user]{Ref: ref, Name: option.Some("userForm"), Layout: "vertical"},
				form.Item(
					form.ItemProps{Name: form.Path("Previous"), Hidden: true},
					selectbox.New(selectbox.Props[[]string]{Mode: selectbox.Tags}),
				),
				textField("Name", "User Name", "", required("name")),
				field("Age", "User Age", inputnumber.New(inputnumber.Props[*float64]{}), required("age")),
				submit("Create"),
			),
		)), nil
}

// Demo: inline-login
func InlineLogin() templ.Component {
	return signIn("inline-login", "inline", false)
}

// Demo: login
func Login() templ.Component {
	return signIn("login", "vertical", false)
}

// Demo: register
func Register() templ.Component {
	type registration struct {
		Email, Password, Confirm, Nickname, Phone, Website, Intro, Captcha string
		Gender                                                             *string
		Residence                                                          []string
		Donation                                                           *float64
		Agree                                                              bool
	}
	p := form.Props[registration]{
		ID:                 "form-register",
		InitialValues:      option.Some(registration{Residence: []string{"zhejiang", "hangzhou", "xihu"}}),
		ScrollToFirstError: option.Some(true),
		OnFinish:           success[registration](),
	}
	p.LabelCol, p.WrapperCol = formColumns()
	places := []cascader.Option{
		{
			Value: "zhejiang",
			Label: content.Text("Zhejiang"),
			Children: []cascader.Option{{
				Value:    "hangzhou",
				Label:    content.Text("Hangzhou"),
				Children: []cascader.Option{{Value: "xihu", Label: content.Text("West Lake")}},
			}},
		},
		{
			Value:    "jiangsu",
			Label:    content.Text("Jiangsu"),
			Children: []cascader.Option{{Value: "nanjing", Label: content.Text("Nanjing")}},
		},
	}
	return form.New(p,
		textField(
			"Email",
			"E-mail",
			"",
			required("your E-mail"),
			form.Rule{Type: "email", Message: "The input is not valid E-mail!"},
		),
		field("Password", "Password", input.Password(input.PasswordProps{}), required("your password")),
		form.Item(
			form.ItemProps{
				Name:         form.Path("Confirm"),
				Label:        "Confirm Password",
				Dependencies: []form.NamePath{form.Path("Password")},
				Rules:        []form.Rule{required("the password again"), {EqualTo: form.Path("Password"), Message: "The passwords do not match!"}},
			},
			input.Password(input.PasswordProps{}),
		),
		form.Item(
			form.ItemProps{
				Name:    form.Path("Nickname"),
				Label:   "Nickname",
				Tooltip: "What do you want others to call you?",
				Rules:   []form.Rule{required("your nickname")},
			},
			input.New(input.Props{}),
		),
		field(
			"Residence",
			"Habitual Residence",
			cascader.New[string](cascader.Props[string]{Options: places}),
			required("your habitual residence"),
		),
		field("Phone", "Phone Number", input.New(input.Props{Prefix: content.Text("+86")}), required("your phone number")),
		field(
			"Donation",
			"Donation",
			inputnumber.New(inputnumber.Props[*float64]{Suffix: content.Text("RMB"), Style: width("100%")}),
			required("donation amount"),
		),
		field(
			"Website",
			"Website",
			autocomplete.New(autocomplete.Props[string]{Placeholder: "website", Options: []autocomplete.Option{{Value: "ant.design"}, {Value: "antgroup.com"}}}),
			required("website"),
		),
		field(
			"Intro",
			"Intro",
			input.TextArea(input.TextAreaProps{ShowCount: true, MaxLength: option.Some(100)}),
			required("Intro"),
		),
		field("Gender", "Gender", selectField("select your gender", "male", "female", "other"), required("gender")),
		form.Item(
			form.ItemProps{Label: "Captcha", Extra: "We must make sure that you are a human."},
			row(
				form.Item(
					form.ItemProps{Name: form.Path("Captcha"), NoStyle: true, Rules: []form.Rule{required("the captcha")}},
					input.New(input.Props{Style: width("120px")}),
				),
				action("Get captcha", message.Info("Demo captcha: 1234")),
			),
		),
		field(
			"Agree",
			"",
			checkbox.New(checkbox.Props{}, antgo.Text("I have read the agreement")),
			form.Rule{Type: "enum", Required: option.Some(true), Enum: []any{true}, Message: "Should accept agreement"},
		), submit("Register"))
}

// Demo: advanced-search
func AdvancedSearch(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type values struct {
		Fields []string
		Expand bool
	}
	p := form.Props[values]{
		Ref:      form.NewRef("form-search", option.Some(values{Fields: make([]string, 10)})),
		OnFinish: success[values](),
		Style:    semantic.Style{"padding": "20px", "border-radius": "8px", "border": "1px solid var(--ant-color-border)"},
	}
	fields := func(start, end int) templ.Component {
		var items []templ.Component
		for i := start; i < end; i++ {
			var control templ.Component = input.New(input.Props{Placeholder: "placeholder"})
			if i%3 == 1 {
				control = selectbox.New(selectbox.Props[string]{
					Options:     []selectbox.Option{{Value: "1", Label: content.Text("111")}, {Value: "2", Label: content.Text("222")}},
					Placeholder: "Select something!",
				})
			}
			item := form.Item(
				form.ItemProps{Name: form.Path("Fields", i), Label: fmt.Sprintf("Field %d", i+1), Rules: []form.Rule{required("a value")}},
				control,
			)
			items = append(items, grid.Col(grid.ColProps{XS: 24, SM: 12, LG: 8}, item))
		}
		return grid.Row(grid.RowProps{Gutter: 16}, items...)
	}
	extra, err := form.NewUpdateRenderer("/queries/search-fields", "form-search-extra", p, form.UpdateProps[values]{ItemProps: form.ItemProps{NoStyle: true, Dependencies: []form.NamePath{form.Path("Expand")}}, Render: func(info form.UpdateInfo[values]) templ.Component {
		if info.Current.Expand {
			return fields(6, 10)
		}
		return antgo.Text("")
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(extra.Path(), app.EventHandler(extra))
	return column(form.New(
		p,
		fields(0, 6),
		extra.Item(),
		row(
			submit("Search"),
			reset(),
			form.Item(form.ItemProps{Name: form.Path("Expand"), NoStyle: true}, checkbox.New(checkbox.Props{}, antgo.Text("Expand"))),
		),
	),
		element.New(
			"div",
			element.Props{Style: semantic.Style{"text-align": "center", "padding": "36px 0", "background": "var(--ant-color-fill-quaternary)"}},
			antgo.Text("Search Result List"),
		)), nil
}

// Demo: form-in-modal
func FormInModal() templ.Component {
	type collection struct {
		Title, Description string
		Modifier           *string
	}
	visible := state.New("collection-visible", false)
	ref := form.NewRef("form-new-collection", option.Some(collection{Modifier: ptr("public")}))
	create := event.Do[form.Submit[collection]](state.Set(visible, false), message.Success("Collection created"), ref.Reset())
	editor := form.New(form.Props[collection]{Ref: ref, Layout: "vertical", OnFinish: create}, textField("Title", "Title", "", form.Required("Please input the title of collection!")),
		field("Description", "Description", input.TextArea(input.TextAreaProps{})), field(
			"Modifier",
			"",
			radio.Group(radio.GroupProps[string]{Options: []radio.GroupOption[string]{{Value: "public", Label: antgo.Text("Public")}, {Value: "private", Label: antgo.Text("Private")}}}),
		))
	return antgo.Group(button.New(
		button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Set(visible, true))},
		antgo.Text("New Collection"),
	),
		modal.New(
			modal.Props{
				Title:    content.Text("Create a new collection"),
				Bind:     state.Bind(visible),
				OkText:   content.Text("Create"),
				OnOk:     event.Do[event.DOMEvent](ref.Submit()),
				OnCancel: event.Do[event.DOMEvent](state.Set(visible, false)),
			},
			editor,
		))
}

// Demo: time-related-controls
func TimeRelatedControls() templ.Component {
	type values struct {
		Date, DateTime, Month, Time date.Value
		Range, Period               *datepicker.RangeValue
	}
	return form.New(form.Props[values]{
		ID:            "form-time-controls",
		InitialValues: option.Some(values{Date: date.Null(), DateTime: date.Null(), Month: date.Null(), Time: date.Null()}),
		OnFinish:      success[values](),
	},
		field("Date", "DatePicker", datepicker.New(datepicker.Props{}), required("a date")),
		field(
			"DateTime",
			"DatePicker[showTime]",
			datepicker.New(datepicker.Props{ShowTime: true}),
			required("date and time"),
		),
		field("Month", "MonthPicker", datepicker.New(datepicker.Props{Picker: datepicker.Month}), required("a month")),
		field("Range", "RangePicker", datepicker.Range(datepicker.RangeProps{}), required("a range")),
		field(
			"Period",
			"RangePicker[showTime]",
			datepicker.Range(datepicker.RangeProps{ShowTime: true}),
			required("a period"),
		),
		field("Time", "TimePicker", timepicker.New(timepicker.Props{}), required("a time")), submit("Submit"))
}

// Demo: without-form-create
func WithoutFormCreate() templ.Component {
	type numbers struct{ Prime *float64 }
	return form.New(form.Props[numbers]{ID: "form-prime", InitialValues: option.Some(numbers{Prime: ptr(11.0)})},
		form.Item(form.ItemProps{Name: form.Path("Prime"), Label: "Prime between 8 & 12", HasFeedback: option.Some(true), Extra: "A prime is a natural number greater than 1 that has no positive divisors other than 1 and itself.",
			Rules: []form.Rule{{Required: option.Some(true), Message: "The prime between 8 and 12 is 11!"}, {Type: "number", Min: option.Some(11.0), Max: option.Some(11.0), Message: "The prime between 8 and 12 is 11!"}}},
			inputnumber.New(inputnumber.Props[*float64]{Min: 8, Max: 12})))
}

// Demo: validate-static
func ValidateStatic() templ.Component {
	item := func(label string, status form.ValidateStatus, help string, control templ.Component) templ.Component {
		p := form.ItemProps{Label: label, ValidateStatus: option.Some(status), HasFeedback: option.Some(true)}
		if help != "" {
			p.Help = option.Some(help)
		}
		return form.Item(p, control)
	}
	return form.New(form.Props[struct{}]{ID: "form-static", LabelCol: &grid.ColProps{XS: 24, SM: 6}, WrapperCol: &grid.ColProps{XS: 24, SM: 16}},
		item(
			"Fail",
			form.StatusError,
			"Should be combination of numbers & alphabets",
			input.New(input.Props{Placeholder: "unavailable choice"}),
		),
		item(
			"Warning",
			form.StatusWarning,
			"",
			input.New(input.Props{Placeholder: "Warning", Prefix: content.View(smileIcon())}),
		),
		item(
			"Validating",
			form.StatusValidating,
			"The information is being validated...",
			input.New(input.Props{Placeholder: "I'm the content is being validated"}),
		),
		item("Success", form.StatusSuccess, "", input.New(input.Props{Placeholder: "I'm the content"})),
		item("Warning", form.StatusWarning, "", input.New(input.Props{Placeholder: "Warning"})),
		item(
			"Fail",
			form.StatusError,
			"Should be combination of numbers & alphabets",
			input.Password(input.PasswordProps{Props: input.Props{Placeholder: "with input password"}}),
		),
		item("Success", form.StatusSuccess, "", datepicker.New(datepicker.Props{Style: width("100%")})),
		item("Warning", form.StatusWarning, "", timepicker.New(timepicker.Props{Style: width("100%")})),
		item("Error", form.StatusError, "", selectField("I'm Select", "Option 1", "Option 2")),
		item(
			"Validating",
			form.StatusValidating,
			"",
			cascader.New[string](cascader.Props[string]{Placeholder: "I'm Cascader"}),
		),
		item("Error", form.StatusError, "", treeselect.New(treeselect.Props[*string]{Placeholder: "I'm TreeSelect"})),
		form.Item(
			form.ItemProps{Label: "Success", ValidateStatus: option.Some(form.StatusSuccess)},
			inputnumber.New(inputnumber.Props[*float64]{
				Style:  width("100%"),
				Suffix: content.View(element.New("span", element.Props{Style: semantic.Style{"color": "var(--ant-color-success)"}}, checkIcon())),
			}),
		),
		item("Warning", form.StatusWarning, "", mentions.New(mentions.Props{})),
		item("Fail", form.StatusError, "Should have something", input.TextArea(input.TextAreaProps{})))
}

// Demo: dynamic-rule
func DynamicRule(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type values struct {
		Name, Nickname string
		Check          bool
	}
	p := form.Props[values]{Ref: form.NewRef("form-dynamic-rule", option.Some(values{})), OnFinish: success[values]()}
	nick, err := form.NewUpdateRenderer("/queries/nickname", "form-nickname", p, form.UpdateProps[values]{ItemProps: form.ItemProps{NoStyle: true, Dependencies: []form.NamePath{form.Path("Check")}}, Render: func(info form.UpdateInfo[values]) templ.Component {
		return textField(
			"Nickname",
			"Nickname",
			"Please input your nickname",
			form.Rule{Required: option.Some(info.Current.Check), Message: "Please input your nickname"},
		)
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(nick.Path(), app.EventHandler(nick))
	return form.New(
		p,
		textField("Name", "Name", "Please input your name", required("your name")),
		nick.Item(),
		field("Check", "", checkbox.New(checkbox.Props{}, antgo.Text("Nickname is required"))),
		submit("Check"),
	), nil
}

// Demo: form-dependencies
func FormDependencies() templ.Component {
	type values struct{ Password, Confirm string }
	return form.New(form.Props[values]{ID: "form-dependencies", Layout: "vertical"},
		alert.New(alert.Props{
			Type:     alert.Info,
			ShowIcon: option.Some(true),
			Title:    content.Text("Try modifying Confirm Password, then Password"),
		}),
		textField("Password", "Password", "", required("password")),
		form.Item(
			form.ItemProps{
				Name:         form.Path("Confirm"),
				Label:        "Confirm Password",
				Dependencies: []form.NamePath{form.Path("Password")},
				Rules: []form.Rule{
					required("the password again"),
					{EqualTo: form.Path("Password"), Message: "The new password that you entered does not match!"},
				},
			},
			input.New(input.Props{}),
		))
}

// Demo: validate-scroll-to-field
func ValidateScrollToField() templ.Component {
	type values struct {
		Username, Motto, Bio string
		Occupation           *string
	}
	ref := form.NewRef("form-scroll", option.Some(values{}))
	options := form.ScrollOptions{Behavior: "smooth", Block: "center", Focus: true}
	return form.New(form.Props[values]{
		Ref:                ref,
		ScrollToFirstError: option.Some(true),
		ScrollOptions:      options,
		OnFinish:           success[values](),
		Style:              semantic.Style{"max-height": "360px", "overflow-y": "auto", "padding": "8px"},
	},
		action("Scroll to Bio", ref.ScrollToField(form.Path("Bio"), options)), textField("Username", "UserName", "", required("username")),
		field("Occupation", "Occupation", selectField("", "Engineer", "Designer", "Teacher")),
		field("Motto", "Motto", input.TextArea(input.TextAreaProps{Rows: option.Some(4)})), field("Bio", "Bio", input.TextArea(input.TextAreaProps{Rows: option.Some(6)}), required("Bio")), row(submit("Submit"), reset()))
}

// Demo: validate-other
func ValidateOther() templ.Component {
	type values struct {
		Country, Radio, Button *string
		Colors, Checks         []string
		Amount                 *float64
		Enabled                bool
		Level, Rating          float64
		Files, Dropped         []upload.File
		Color                  colorpicker.Color
	}
	initial := values{Amount: ptr(3.0), Checks: []string{"A", "B"}, Rating: 3.5, Color: colorpicker.Null()}
	var checks []checkbox.GroupOption[string]
	for _, name := range []string{"A", "B", "C", "D", "E", "F"} {
		checks = append(checks, checkbox.GroupOption[string]{Value: name, Label: antgo.Text(name), Disabled: option.Some(name == "B")})
	}
	radioOptions := []radio.GroupOption[string]{
		{Value: "a", Label: antgo.Text("item 1")},
		{Value: "b", Label: antgo.Text("item 2")},
		{Value: "c", Label: antgo.Text("item 3")},
	}
	keep := upload.BeforeRule{Decision: upload.Keep}
	return form.New(form.Props[values]{ID: "form-other", InitialValues: option.Some(initial), OnFinish: success[values]()},
		form.Item(form.ItemProps{Label: "Plain Text"}, antgo.Text("China")),
		field("Country", "Select", selectField("Please select a country", "China", "U.S.A"), required("a country")),
		field(
			"Colors",
			"Select[multiple]",
			selectbox.New(selectbox.Props[[]string]{
				Mode:        selectbox.Multiple,
				Placeholder: "Please select favourite colors",
				Options:     []selectbox.Option{{Value: "Red"}, {Value: "Green"}, {Value: "Blue"}},
			}),
			required("a color"),
		),
		field("Amount", "InputNumber", inputnumber.New(inputnumber.Props[*float64]{Min: 1, Max: 10})),
		field("Enabled", "Switch", switcher.New(switcher.Props{})), field(
			"Level",
			"Slider",
			slider.New(slider.Props[float64]{Marks: []slider.Mark{
				{Value: 0, Label: content.Text("A")},
				{Value: 20, Label: content.Text("B")},
				{Value: 40, Label: content.Text("C")},
				{Value: 60, Label: content.Text("D")},
				{Value: 80, Label: content.Text("E")},
				{Value: 100, Label: content.Text("F")},
			}}),
		),
		field("Radio", "Radio.Group", radio.Group(radio.GroupProps[string]{Options: radioOptions})), field(
			"Button",
			"Radio.Button",
			radio.Group(radio.GroupProps[string]{Options: radioOptions, OptionType: radio.ButtonOption}),
		),
		field("Checks", "Checkbox.Group", checkbox.Group(checkbox.GroupProps[string]{Options: checks})), field("Rating", "Rate", rate.New(rate.Props{})),
		field(
			"Files",
			"Upload",
			upload.New(
				upload.Props{ListType: upload.Picture, BeforeUpload: keep},
				button.New(button.Props{}, antgo.Text("Click to upload")),
			),
		),
		field(
			"Dropped",
			"Dragger",
			upload.NewDragger(
				upload.DraggerProps{Props: upload.Props{BeforeUpload: keep}},
				column(
					inboxIcon(),
					antgo.Text("Click or drag file to this area to upload"),
					antgo.Text("Support for a single or bulk upload."),
				),
			),
		),
		field("Color", "ColorPicker", colorpicker.New(colorpicker.Props{})), row(submit("Submit"), reset()))
}

// Demo: style-class
func StyleClass() templ.Component {
	type values struct{ Username, Email string }
	example := func(p form.Props[values]) templ.Component {
		p.OnFinish = success[values]()
		p.Style = semantic.Style{"padding": "16px", "border-radius": "6px", "box-shadow": "0 2px 8px rgba(0,0,0,.1)"}
		return form.New(
			p,
			textField("Username", "Username", "Please enter username", required("username")),
			textField("Email", "Email", "Please enter email", form.Rule{Type: "email"}),
			row(submit("Submit"), reset()),
		)
	}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(form.Props[values]).Variant == config.Filled {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border": "1px solid #1677ff"}, "label": {"color": "#1677ff"}}}
		}
		return semantic.Slots{}
	}
	return column(
		example(form.Props[values]{
			ID:     "form-style-object",
			Styles: semantic.Styles{"label": {"text-align": "end", "font-weight": "500"}, "content": {"padding-inline-start": "12px"}},
		}),
		example(form.Props[values]{ID: "form-style-fn", Variant: config.Filled, ResolveSemantic: resolve}),
	)
}

// Demo: getValueProps-normalize
func GetValuePropsNormalize(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type values struct{ Date date.Value }
	initial, err := date.Date(2024, 1, 1)
	if err != nil {
		return nil, err
	}
	timestamp := func(e form.Submit[values]) templ.Component {
		v, ok := e.Values.Date.Civil()
		if !ok {
			return antgo.Text("")
		}
		instant := time.Date(v.Year, time.Month(v.Month), v.Day, 0, 0, 0, 0, time.UTC)
		return antgo.Text(fmt.Sprintf("%d ms (UTC)", instant.UnixMilli()))
	}
	finish, err := updateRegion(mux, app, "date-milliseconds", timestamp)
	if err != nil {
		return nil, err
	}
	return column(form.New(form.Props[values]{ID: "form-normalize-date", InitialValues: option.Some(values{Date: initial}), OnFinish: finish},
		field("Date", "Date", datepicker.New(datepicker.Props{ValueKind: date.KindDateOnly}), required("date")), submit("Submit")), antgo.Region("date-milliseconds")), nil
}

func userIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 21a8.5 8.5 0 0 0-17 0M12 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9"/></svg></span>`)
}

func lockIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3M12 14v3"/></svg></span>`)
}

func smileIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 14q4 5 8 0"/></svg></span>`)
}

func checkIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12l6 6L21 5"/></svg></span>`)
}

func inboxIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l3-6h12l3 6v10H3zM3 10h5a4 4 0 0 0 8 0h5"/></svg></span>`)
}

func gripIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5v.5m6-.5v.5M9 12v.5m6-.5v.5M9 19v.5m6-.5v.5"/></svg></span>`)
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}

func choose(mux *http.ServeMux, app *antgo.App, name, current string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	id := "showcase-form-" + name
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

func ptr[A any](v A) *A { return &v }
