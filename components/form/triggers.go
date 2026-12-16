package form

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"slices"
)

func ruleTriggers(rule protocol.FormRule, allowed []string) error {
	if rule.Triggers != nil {
		for _, trigger := range rule.Triggers.Events {
			if !slices.Contains(allowed, trigger) {
				return fmt.Errorf("form: rule triggers must be a subset of Item triggers")
			}
		}
	}
	for _, field := range rule.Fields {
		if err := ruleTriggers(field, allowed); err != nil {
			return err
		}
	}
	if rule.DefaultField != nil {
		return ruleTriggers(*rule.DefaultField, allowed)
	}
	return nil
}

func cloneTriggers(events []string) []string {
	if events == nil {
		return nil
	}
	return append([]string{}, events...)
}
func validationTriggers(single string, events, inherited []string) ([]string, error) {
	if single != "" && events != nil {
		return nil, fmt.Errorf("form: ValidateTrigger and ValidateTriggers are mutually exclusive")
	}
	if single != "" {
		events = []string{single}
	}
	if events == nil {
		events = inherited
	}
	result := []string{}
	for _, event := range events {
		if event != "change" && event != "blur" {
			return nil, fmt.Errorf("form: invalid validate trigger %q", event)
		}
		if slices.Contains(result, event) {
			return nil, fmt.Errorf("form: duplicate validate trigger")
		}
		result = append(result, event)
	}
	return result, nil
}
