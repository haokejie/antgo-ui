package contents

import (
	"encoding/json"
	"os"
	"testing"
)

func TestImageURLContextPolicy(t *testing.T) {
	data, err := os.ReadFile("testdata/image-urls.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Value string
		Valid bool
	}
	if err = json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	for _, item := range cases {
		value, err := ImageURL(item.Value)
		if (err == nil) != item.Valid || item.Valid && string(value) != item.Value {
			t.Fatalf("%q: %s %v; valid=%v", item.Value, value, err, item.Valid)
		}
	}
}
