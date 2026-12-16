package theme_test

import (
	"github.com/haokejie/antgo-ui/theme"
	"reflect"
	"strings"
	"testing"
)

const layoutWarning = "Component Token `colorBgBody` of Layout is deprecated. Please use `bodyBg` instead."

func TestTokenDiagnosticFactsFollowCustomNotComponentDefaults(t *testing.T) {
	for _, row := range []struct {
		old, next             any
		oldSet, nextSet, warn bool
		expected              any
	}{
		{nil, nil, false, false, false, "#f5f5f5"}, {"#123456", nil, true, false, true, "#123456"}, {"#123456", "#654321", true, true, true, "#654321"}, {"", nil, true, false, false, "#f5f5f5"}, {"", "#654321", true, true, false, "#654321"},
	} {
		token := theme.Token{}
		if row.oldSet {
			token["colorBgBody"] = row.old
		}
		if row.nextSet {
			token["bodyBg"] = row.next
		}
		result, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{"Layout": {Token: token}}}, nil)
		if err != nil {
			t.Fatal(err)
		}
		if result.Components["Layout"]["bodyBg"] != row.expected {
			t.Fatal(result.Components["Layout"])
		}
		messages := result.TokenWarnings["Layout"]
		if (len(messages) > 0) != row.warn {
			t.Fatal(result.TokenWarnings)
		}
		if row.warn && !reflect.DeepEqual(messages, []string{layoutWarning}) {
			t.Fatal(messages)
		}
	}
}
func TestRegisteredComponentAlgorithmProducesDiagnosticFactsOnce(t *testing.T) {
	calls := 0
	name := theme.Algorithm("go:token-warning@1")
	registry, err := theme.NewRegistry(theme.Definition{Name: name, Derive: func(seed, previous theme.Token) (theme.Token, error) {
		calls++
		result, err := theme.Builtin(theme.DefaultAlgorithm, seed, previous)
		if err != nil {
			return nil, err
		}
		result["color"] = "#112233"
		return result, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	result, err := registry.Resolve(theme.Config{Components: map[string]theme.Component{"Skeleton": {Algorithms: []theme.Algorithm{name}}}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || result.Components["Skeleton"]["gradientFromColor"] != "#112233" || len(result.TokenWarnings["Skeleton"]) != 1 {
		t.Fatal(calls, result.TokenWarnings)
	}
	if len(result.Effective.Components["Skeleton"].Token) != 0 {
		t.Fatal("facts falsely written into caller configuration")
	}
	if err = result.Validate(); err != nil {
		t.Fatal(err)
	}
	if calls != 1 {
		t.Fatal("validation reran algorithm")
	}
}
func TestTokenDiagnosticMetadataRejectsUnknownOrUnorderedMessages(t *testing.T) {
	base, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, facts := range []map[string][]string{{"Button": {"unknown"}}, {"Layout": {}}, {"Layout": {layoutWarning, layoutWarning}}, {"Layout": {strings.ReplaceAll(layoutWarning, "colorBgBody", "bodyBg")}}} {
		base.TokenWarnings = facts
		if err = base.Validate(); err == nil {
			t.Fatal("invalid facts accepted", facts)
		}
	}
}
