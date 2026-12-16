package locale_test

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"github.com/haokejie/antgo-ui/locale"
	"os"
	"sync"
	"testing"
)

func TestAllLocalePackagesMatchFixedUpstreamOracle(t *testing.T) {
	data, err := os.ReadFile("testdata/upstream.json")
	if err != nil {
		t.Fatal(err)
	}
	var hashes map[string]string
	if err = json.Unmarshal(data, &hashes); err != nil {
		t.Fatal(err)
	}
	names := locale.Supported()
	if len(names) != 73 || len(hashes) != len(names) {
		t.Fatalf("incomplete fixed locale set: %d", len(names))
	}
	for _, name := range names {
		t.Run(name, func(t *testing.T) {
			value, err := locale.Load(name)
			if err != nil {
				t.Fatal(err)
			}
			var buffer bytes.Buffer
			encoder := json.NewEncoder(&buffer)
			encoder.SetEscapeHTML(false)
			if err = encoder.Encode(value.Data()); err != nil {
				t.Fatal(err)
			}
			hash := sha256.Sum256(bytes.TrimSuffix(buffer.Bytes(), []byte("\n")))
			if hex.EncodeToString(hash[:]) != hashes[name] {
				t.Fatal("locale differs from full upstream package")
			}
			encoded, err := json.Marshal(value)
			if err != nil {
				t.Fatal(err)
			}
			var restored locale.Locale
			if err = json.Unmarshal(encoded, &restored); err != nil {
				t.Fatal(err)
			}
			if restored.Name() != name {
				t.Fatal("locale identity lost")
			}
		})
	}
}
func TestLocaleOverridesAreImmutableCheckedAndIsolated(t *testing.T) {
	base := locale.ZhCN()
	data := base.Data()
	data["DatePicker"].(map[string]any)["lang"].(map[string]any)["clear"] = "outside"
	if text, err := base.Text("DatePicker", "lang", "clear"); err != nil || text != "清除" {
		t.Fatalf("snapshot aliased: %s %v", text, err)
	}
	override := map[string]any{"DatePicker": map[string]any{"lang": map[string]any{"clear": "清空文本"}}}
	custom, err := base.With(override)
	if err != nil {
		t.Fatal(err)
	}
	override["DatePicker"].(map[string]any)["lang"].(map[string]any)["clear"] = "changed"
	if text, _ := custom.Text("DatePicker", "lang", "clear"); text != "清空文本" {
		t.Fatal("custom snapshot aliased")
	}
	if text, _ := base.Text("DatePicker", "lang", "clear"); text != "清除" {
		t.Fatal("source package changed")
	}
	for _, bad := range []map[string]any{nil, {"unknown": "x"}, {"global.close": "alias"}, {"DatePicker": map[string]any{"lang.clear": "alias"}}, {"": map[string]any{}}, {"DatePicker": map[string]any{"lang": map[string]any{"clear": false}}}, {"global": nil}, {"Pagination": map[string]any{"total": 9_007_199_254_740_992.0}}} {
		if _, err = base.With(bad); err == nil {
			t.Fatalf("invalid override accepted: %v", bad)
		}
	}
	var partial locale.Locale
	if err = json.Unmarshal([]byte(`{"name":"zh_CN","data":{"locale":"zh-cn"}}`), &partial); err != nil {
		t.Fatal(err)
	}
	if text, err := partial.Text("global", "close"); err != nil || text != "Close" {
		t.Fatalf("documented English fallback: %q %v", text, err)
	}
	if _, err = base.Text("DatePicker", "lang"); err == nil {
		t.Fatal("non-string text accepted")
	}
	if _, err = locale.Load("unknown"); err == nil {
		t.Fatal("unknown package accepted")
	}
	before, _ := json.Marshal(custom)
	if err = json.Unmarshal([]byte(`{"name":"zh_CN","data":{"global":{"close":false}}}`), &custom); err == nil {
		t.Fatal("invalid wire accepted")
	}
	after, _ := json.Marshal(custom)
	if !bytes.Equal(before, after) {
		t.Fatal("failed decode replaced snapshot")
	}
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			for range 5 {
				if text, err := custom.Text("DatePicker", "lang", "clear"); err != nil || text != "清空文本" {
					t.Errorf("concurrent read failed %s %v", text, err)
				}
			}
		})
	}
	wg.Wait()
}

func TestCustomLocaleNameAndWireRoundTrip(t *testing.T) {
	custom, err := locale.New("eo-XX", map[string]any{"locale": "eo", "global": map[string]any{"close": "Fermi"}})
	if err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(custom)
	if err != nil {
		t.Fatal(err)
	}
	var restored locale.Locale
	if err = json.Unmarshal(raw, &restored); err != nil {
		t.Fatal(err)
	}
	if text, err := restored.Text("global", "close"); err != nil || text != "Fermi" || restored.Name() != "eo-XX" {
		t.Fatalf("custom locale lost: %s %v", text, err)
	}
	for _, name := range []string{"", "bad name", "x", "zh/<script>"} {
		if _, err = locale.New(name, map[string]any{}); err == nil {
			t.Fatal("invalid custom name accepted")
		}
	}
}
