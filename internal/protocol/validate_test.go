package protocol_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"os"
	"testing"
)

func TestSharedDecoderFixtures(t *testing.T) {
	data, err := os.ReadFile("testdata/validation.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name  string          `json:"name"`
		Type  string          `json:"type"`
		Value json.RawMessage `json:"value"`
		Valid bool            `json:"valid"`
	}
	if err = json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	for _, test := range cases {
		t.Run(test.Name, func(t *testing.T) {
			err := protocol.Validate(test.Type, test.Value)
			if (err == nil) != test.Valid {
				t.Fatalf("valid=%v err=%v", test.Valid, err)
			}
		})
	}
	if err := protocol.Validate("Codec", []byte(`{"kind":"string"} {}`)); err == nil {
		t.Fatal("trailing JSON accepted")
	}
}
