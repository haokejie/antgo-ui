package form_test

import (
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/option"
	"testing"
	"time"
)

func TestValidationTriggersRejectConflictsInvalidSubsetsAndTimerRanges(t *testing.T) {
	for name, item := range map[string]form.ItemProps{
		"disabled item with rule trigger": {ValidateTriggers: []string{}, Rules: []form.Rule{{Required: option.Some(true), ValidateTriggers: []string{"change"}}}},
		"invalid trigger":                 {ValidateTriggers: []string{"click"}},
		"duplicate trigger":               {ValidateTriggers: []string{"change", "change"}},
		"rule outside subset":             {ValidateTriggers: []string{"change"}, Rules: []form.Rule{{Required: option.Some(true), ValidateTriggers: []string{"blur"}}}},
		"conflicting order":               {ValidateFirst: true, ValidateParallel: true},
		"negative debounce":               {ValidateDebounce: -time.Millisecond},
		"fractional debounce":             {ValidateDebounce: time.Nanosecond},
		"overflow debounce":               {ValidateDebounce: 2147483648 * time.Millisecond},
	} {
		t.Run(name, func(t *testing.T) {
			item.Name = form.Path("name")
			if _, err := prepare(t, form.New(form.Props[profile]{}, form.Item(item, input.New(input.Props{})))); err == nil {
				t.Fatal("invalid validation options accepted")
			}
		})
	}
	for _, events := range [][]string{{"click"}, {"blur", "blur"}} {
		if _, err := prepare(t, form.New(form.Props[profile]{ValidateTriggers: events})); err == nil {
			t.Fatal("invalid Form triggers accepted")
		}
	}
	if _, err := prepare(t, form.New(form.Props[profile]{ValidateTriggers: []string{}}, form.Item(form.ItemProps{Name: form.Path("name"), Rules: []form.Rule{{Required: option.Some(true), ValidateTriggers: []string{}}}}, input.New(input.Props{})))); err != nil {
		t.Fatal(err)
	}
}
