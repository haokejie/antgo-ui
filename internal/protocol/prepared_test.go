package protocol_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/haokejie/antgo-ui/internal/protocol"
)

func TestPreparedFieldChecksBothPartsAndFreezesInput(t *testing.T) {
	rows := []map[string]any{{"key": "a", "record": map[string]string{"text": "</script>"}}}
	col, err := protocol.PrepareField("TableConfig", "rows", rows)
	if err != nil {
		t.Fatal(err)
	}

	if _, err = col.Marshal(map[string]any{}); err == nil {
		t.Fatal("missing required siblings accepted")
	}
	if _, err = protocol.PrepareField("TableConfig", "rows", []any{map[string]any{"key": 1}}); err == nil {
		t.Fatal("accepted incomplete row")
	}
	if _, err = protocol.PrepareField("TableConfig", "unknown", nil); err == nil {
		t.Fatal("accepted unknown field")
	}
	if _, err = protocol.PrepareField("ConfigSpec", "renderMode", "typo"); err == nil {
		t.Fatal("accepted illegal enum")
	}
	values := []byte(`"</script>"`)
	// GridGap permits an empty object and validates all its optional fields.
	text, err := protocol.PrepareField("GridGap", "text", json.RawMessage(values))
	if err != nil {
		t.Fatal(err)
	}
	values[1] = 'X'
	for _, fields := range []map[string]any{{}, {"number": 5}} {
		raw, err := text.Marshal(fields)
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(raw), "<") {
			t.Fatal("lost HTML escaping")
		}
		out, err := protocol.Decode[protocol.GridGap]("GridGap", raw)
		if err != nil || out.Text == nil || *out.Text != "</script>" {
			t.Fatalf("invalid object %s: %v", raw, err)
		}
	}
	for _, fields := range []map[string]any{nil, {"text": "override"}, {"unknown": false}, {"number": "5"}, {"empty": json.RawMessage("not JSON")}} {
		if _, err := text.Marshal(fields); err == nil {
			t.Fatalf("accepted invalid fields: %v", fields)
		}
	}
}
