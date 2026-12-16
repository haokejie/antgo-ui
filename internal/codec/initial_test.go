package codec

import (
	"bytes"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"os"
	"reflect"
	"testing"
)

func TestInitialValuePresenceAndTypedPaths(t *testing.T) {
	raw, err := os.ReadFile("testdata/initial.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures []struct {
		Name     string
		Codec    protocol.Codec
		Source   json.RawMessage
		Path     []any
		Value    json.RawMessage
		Expected json.RawMessage
		Error    bool
	}
	if err = json.Unmarshal(raw, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, fixture := range fixtures {
		t.Run(fixture.Name, func(t *testing.T) {
			original := bytes.Clone(fixture.Source)
			actual, err := Initialize(fixture.Codec, fixture.Source, fixture.Path, fixture.Value)
			if fixture.Error {
				if err == nil {
					t.Fatal("accepted invalid default")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			got, err := Data(fixture.Codec, actual)
			if err != nil {
				t.Fatal(err)
			}
			want, err := Data(fixture.Codec, fixture.Expected)
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, want) {
				t.Fatalf("got %s want %s", actual, fixture.Expected)
			}
			if !bytes.Equal(original, fixture.Source) {
				t.Fatal("mutated input snapshot")
			}
		})
	}
}
