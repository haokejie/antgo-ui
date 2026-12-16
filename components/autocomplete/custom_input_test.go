package autocomplete_test

import (
	"strings"
	"testing"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/autocomplete"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
)

func TestWrappedControlKeepsOneAutoCompleteOwner(t *testing.T) {
	for _, control := range []templ.Component{input.New(input.Props{ID: "native-field"}), input.TextArea(input.TextAreaProps{ID: "native-field"})} {
		count := 0
		wrapped := autocomplete.WrapInput(control, func(actual templ.Component) templ.Component {
			count++
			return element.New("div", element.Props{ID: "application-holder"}, actual)
		})
		wire, body, err := renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{ID: "combo"}, wrapped), config.Props{})
		if err != nil {
			t.Fatal(err)
		}
		if count != 1 || strings.Count(body, `id="native-field"`) != 1 || !strings.Contains(body, `id="application-holder"`) || wire["customInput"].(map[string]any)["id"] != "native-field" {
			t.Fatalf("invalid wrapper count=%d, input=%#v", count, wire["customInput"])
		}
	}
}

func TestWrappedControlRejectsMissingOrDuplicateNativeFields(t *testing.T) {
	for _, wrap := range []func(templ.Component) templ.Component{
		nil,
		func(templ.Component) templ.Component { return nil },
		func(templ.Component) templ.Component { return templ.NopComponent },
		func(actual templ.Component) templ.Component { return templ.Join(actual, actual) },
	} {
		child := autocomplete.WrapInput(input.New(input.Props{ID: "actual"}), wrap)
		if _, _, err := renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{ID: "wrapper"}, child), config.Props{}); err == nil {
			t.Fatal("missing or repeated native control accepted")
		}
	}
}
