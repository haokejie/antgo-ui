package codec_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"os"
	"testing"
)

func TestSparseSharedFixtures(t *testing.T) {
	raw, err := os.ReadFile("testdata/sparse.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures []struct {
		Name  string          `json:"name"`
		Codec protocol.Codec  `json:"codec"`
		Value json.RawMessage `json:"value"`
		Valid bool            `json:"valid"`
	}
	if err = json.Unmarshal(raw, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, fixture := range fixtures {
		t.Run(fixture.Name, func(t *testing.T) {
			err := codec.Validate(fixture.Codec, fixture.Value)
			if (err == nil) != fixture.Valid {
				t.Fatalf("valid=%v: %v", fixture.Valid, err)
			}
		})
	}
}
