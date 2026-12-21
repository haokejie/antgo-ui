package webdeps

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func TestRuntimePackages(t *testing.T) {
	data, err := os.ReadFile("../../tools/web/package-lock.json")
	if err != nil {
		t.Fatal(err)
	}
	expected, err := FromNPM(data)
	if err != nil {
		t.Fatal(err)
	}
	if string(expected) != lock {
		t.Fatal("runtime lock differs from QA dependencies, run go run ./tools/generate -sync-web-deps")
	}
}

func TestInvalidLock(t *testing.T) {
	for _, alter := range []func([]pin){
		func(p []pin) { p[0].Version = "latest" },
		func(p []pin) { p[0].Name = p[1].Name },
		func(p []pin) { p[1].Integrity = "sha512-invalid" },
		func(p []pin) { p[0].Name = "../escape" },
	} {
		packages, err := parseLock(lock)
		if err != nil {
			t.Fatal(err)
		}
		alter(packages)
		data, err := json.Marshal(packages)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = parseLock(string(data)); err == nil {
			t.Fatal("invalid lock accepted")
		}
	}
	if _, err := parseLock(lock + "[]"); err == nil {
		t.Fatal("trailing data accepted")
	}
}
func TestVirtualImports(t *testing.T) {
	s := Sources{files: map[string]string{
		"dayjs/esm/index.js": "", "dayjs/esm/locale/zh-cn.js": "", "dayjs/esm/locale/en.js": "",
		"compute-scroll-into-view/dist/index.js": "", "unicode-segmenter/grapheme.js": "",
	}}
	if strings.Join(s.CalendarLocales(), ",") != "en.js,zh-cn.js" {
		t.Fatal("unstable locale list")
	}
	for request, want := range map[string]string{"../index": "dayjs/esm/index.js", "unicode-segmenter/grapheme": "unicode-segmenter/grapheme.js", "compute-scroll-into-view": "compute-scroll-into-view/dist/index.js"} {
		key, err := s.resolve(request, "dayjs/esm/locale/en.js")
		if err != nil || key != want {
			t.Fatalf("%q: %s %v", request, key, err)
		}
	}
	for _, name := range []string{"react", "../../unicode-segmenter/grapheme.js", "dayjs/esm/not-found.js"} {
		if _, err := s.resolve(name, "dayjs/esm/index.js"); err == nil {
			t.Fatalf("resolved %s", name)
		}
	}
}
