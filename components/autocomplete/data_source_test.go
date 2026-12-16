package autocomplete_test

import (
	"github.com/haokejie/antgo-ui/components/autocomplete"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"reflect"
	"strings"
	"testing"
)

func TestAutoCompleteLegacyDataSourceKeepsOptionValuesAndChildren(t *testing.T) {
	entries := []any{"plain", autocomplete.DataSourceItem{Value: "alpha", Text: "Alpha label"}, autocomplete.Option{Value: "beta", Label: content.Text("Beta label"), Disabled: true}}
	control := autocomplete.New(autocomplete.Props[string]{ID: "mixed-source", DataSource: entries})
	entries[1] = false
	wire, _, err := renderAutoComplete(t, control, config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	want := []any{
		map[string]any{"key": "plain", "value": "plain", "children": "plain"},
		map[string]any{"key": "alpha", "value": "alpha", "children": "Alpha label"},
		map[string]any{"value": "beta", "children": "Beta label", "disabled": true},
	}
	if !reflect.DeepEqual(wire["options"], want) || wire["fieldNames"].(map[string]any)["label"] != "children" {
		t.Fatalf("legacy options: %#v, fields: %#v", wire["options"], wire["fieldNames"])
	}
}

func TestAutoCompleteLegacyDataSourceDefersToExplicitOptions(t *testing.T) {
	w, _, err := renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{ID: "modern", Options: []autocomplete.Option{}, DataSource: []string{"ignored"}}), config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if len(w["options"].([]any)) != 0 || w["fieldNames"].(map[string]any)["label"] != "label" {
		t.Fatalf("explicit empty options were overridden: %#v", w["options"])
	}
	if _, _, err = renderAutoComplete(t, autocomplete.New(autocomplete.Props[string]{ID: "bad-source", DataSource: []any{123}}), config.Props{}); err == nil || !strings.Contains(err.Error(), "DataSource[0]") {
		t.Fatalf("malformed source: %v", err)
	}
}
