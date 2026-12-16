package form_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"regexp"
	"strings"
	"testing"
)

func watchJSON(t *testing.T, c templ.Component) map[string]any {
	t.Helper()
	page, err := prepare(t, c)
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err = page.Body().Render(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-form-watch="([^"]+)"`).FindStringSubmatch(b.String())
	if len(match) != 2 {
		t.Fatal(b.String())
	}
	var result map[string]any
	if err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &result); err != nil {
		t.Fatal(err)
	}
	return result
}
func TestQueryNamesPresenceSnapshotAndResultCodecs(t *testing.T) {
	ref := form.NewRef[profile]("query", option.Value[profile]{})
	names := []form.NamePath{form.Path("name")}
	frozen := ref.GetFieldsValue(form.ValuesOptions{Names: names})
	names[0] = form.Path("changed")
	for _, tc := range []struct {
		query form.Query[value.Value]
		want  string
	}{
		{ref.GetFieldsValue(), `"all":false`}, {ref.GetFieldsValue(form.ValuesOptions{Names: []form.NamePath{}}), `"paths":[]`}, {frozen, `"paths":[["name"]]`},
		{ref.GetFieldValue(form.Path("literal.key", 2)), `"name":["literal.key",2]`},
		{form.Select(ref.GetFieldValue(form.Path("name")), expr.Upper(expr.Value())), `"selectors"`},
	} {
		data := watchJSON(t, form.Watch(form.WatchProps[value.Value]{Query: tc.query}))
		raw, _ := json.Marshal(data)
		if !strings.Contains(string(raw), tc.want) {
			t.Fatalf("%s want %s", raw, tc.want)
		}
	}
	boolConfig := watchJSON(t, form.Watch(form.WatchProps[bool]{Query: ref.IsFieldsTouched([]form.NamePath{}, true)}))
	read := boolConfig["read"].(map[string]any)
	if read["result"].(map[string]any)["kind"] != "boolean" {
		t.Fatal(read)
	}
	watchJSON(t, form.Watch(form.WatchProps[[]form.FieldErrors]{Query: ref.GetFieldsError(nil)}))
	watchJSON(t, form.Watch(form.WatchProps[[]string]{Query: ref.GetFieldWarning(form.Path("name"))}))
}
func TestWatchForwardReferenceSingleModelAndCaptureRegistration(t *testing.T) {
	ref := form.NewRef[profile]("watched", option.Value[profile]{})
	captured := state.New("captured", false)
	page, err := prepare(t, antgo.Group(form.Watch(form.WatchProps[value.Value]{ID: "watch-before", Query: ref.GetFieldValue(form.Path("name")), Placeholder: "initial <value>"}),
		form.New(form.Props[profile]{Ref: ref}), button.New(button.Props{OnClick: event.Do[button.Click](form.Capture(ref.IsFieldTouched(form.Path("name")), captured))})))
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	if err = page.Body().Render(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(b.String(), `initial &lt;value&gt;`) || !strings.Contains(b.String(), `form.read`) || strings.Contains(b.String(), `<output`) {
		t.Fatal(b.String())
	}
	var config bytes.Buffer
	if err = page.Scripts().Render(context.Background(), &config); err != nil {
		t.Fatal(err)
	}
	if strings.Count(config.String(), `"form-watched"`) != 1 || !strings.Contains(config.String(), `"captured"`) {
		t.Fatal(config.String())
	}
}
func TestQueryAndWatchRejectInvalidContracts(t *testing.T) {
	ref := form.NewRef[profile]("query", option.Value[profile]{})
	for _, q := range []form.Query[value.Value]{
		{}, ref.GetFieldValue(form.NamePath{}), ref.GetFieldValue(form.Path(true)), ref.GetFieldsValue(form.ValuesOptions{All: true, Names: []form.NamePath{}}), ref.GetFieldsValue(form.ValuesOptions{}, form.ValuesOptions{}), ref.GetFieldsValue(form.ValuesOptions{Names: []form.NamePath{{}}}),
		form.Select(ref.GetFieldsValue(), expr.Previous()), form.Select(ref.GetFieldsValue(), expr.Expression{}),
	} {
		if _, err := prepare(t, form.Watch(form.WatchProps[value.Value]{Query: q})); err == nil {
			t.Fatal("accepted invalid query")
		}
	}
	for _, format := range []string{"html", "JSON"} {
		if _, err := prepare(t, form.Watch(form.WatchProps[value.Value]{Query: ref.GetFieldsValue(), Format: format})); err == nil {
			t.Fatal("accepted invalid format")
		}
	}
	if _, err := prepare(t, button.New(button.Props{OnClick: event.Do[button.Click](form.Capture(form.Query[bool]{}, state.New("out", false)))})); err == nil {
		t.Fatal("accepted zero capture")
	}
	endpoint, err := event.NewEndpoint[value.Value]("/validation", func(context.Context, value.Value) (event.Result, error) { return event.Result{}, nil }, event.WithKind(event.Validation))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = prepare(t, form.Watch(form.WatchProps[value.Value]{Query: ref.GetFieldsValue(), OnChange: endpoint.Binding()})); err == nil {
		t.Fatal("accepted validation endpoint")
	}
}
