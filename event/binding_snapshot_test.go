package event_test

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/event"
	"testing"
)

func TestLocalBindingSnapshotsCallerActionList(t *testing.T) {
	actions := []event.Action{event.NewCommand("input.control", "query", map[string]string{"action": "blur"})}
	binding := event.Do[event.DOMEvent](actions...)
	actions[0] = event.NewCommand("input.control", "query", map[string]string{"action": "focus"})
	data, err := binding.JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	var result struct {
		Commands []struct{ Data struct{ Action string } }
	}
	if err := json.Unmarshal(data, &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Commands) != 1 || result.Commands[0].Data.Action != "blur" {
		t.Fatalf("original handler changed through caller action slice: %s", data)
	}
}
