package webdeps

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"crypto/sha512"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

func fixture(t *testing.T, version, name string, kind byte) (pin, []byte) {
	t.Helper()
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gz)
	file := func(path, data string, flag byte) {
		t.Helper()
		h := &tar.Header{Name: path, Size: int64(len(data)), Typeflag: flag}
		if flag == tar.TypeSymlink {
			h.Linkname = "../../other"
			h.Size = 0
			data = ""
		}
		if err := tw.WriteHeader(h); err != nil {
			t.Fatal(err)
		}
		if _, err := tw.Write([]byte(data)); err != nil {
			t.Fatal(err)
		}
	}
	file("package/package.json", fmt.Sprintf(`{"name":"dayjs","version":%q}`, version), tar.TypeReg)
	file("package/esm/index.js", "export default 1;", tar.TypeReg)
	file(name, "export default 2;", kind)
	if err := tw.Close(); err != nil {
		t.Fatal(err)
	}
	if err := gz.Close(); err != nil {
		t.Fatal(err)
	}
	hash := sha512.Sum512(buf.Bytes())
	return pin{"dayjs", version, "sha512-" + base64.StdEncoding.EncodeToString(hash[:])}, buf.Bytes()
}

func testCache(t *testing.T, h http.HandlerFunc) cache {
	t.Helper()
	srv := httptest.NewTLSServer(h)
	t.Cleanup(srv.Close)
	return cache{dir: t.TempDir(), registry: srv.URL + "/npm", client: srv.Client()}
}

func TestCacheIntegrityAndUpgrade(t *testing.T) {
	old, a := fixture(t, "1.0.0", "package/esm/locale/en.js", tar.TypeReg)
	current, b := fixture(t, "1.0.1", "package/esm/locale/en.js", tar.TypeReg)
	var requests atomic.Int32
	var corrupt atomic.Bool
	c := testCache(t, func(w http.ResponseWriter, r *http.Request) {
		requests.Add(1)
		if corrupt.Load() {
			w.Write([]byte("wrong package"))
			return
		}
		switch r.URL.Path {
		case "/npm/dayjs/-/dayjs-1.0.0.tgz":
			w.Write(a)
		case "/npm/dayjs/-/dayjs-1.0.1.tgz":
			w.Write(b)
		default:
			http.NotFound(w, r)
		}
	})
	read := func(p pin) {
		t.Helper()
		src, err := c.load([]pin{p})
		if err != nil {
			t.Fatal(err)
		}
		if src.files["dayjs/esm/index.js"] != "export default 1;" {
			t.Fatal("missing source")
		}
	}
	c.offline = true
	if _, err := c.read(old); err == nil || !strings.Contains(err.Error(), "ANTGO_OFFLINE") {
		t.Fatalf("cold offline: %v", err)
	}
	c.offline = false
	read(old)
	read(old)
	c.offline = true
	read(old)
	if _, err := c.read(current); err == nil {
		t.Fatal("substituted a cached older version")
	}
	if requests.Load() != 1 {
		t.Fatalf("unexpected requests %d", requests.Load())
	}
	c.offline = false
	read(current)
	c.offline = true
	read(old)
	read(current)
	target := filepath.Join(c.dir, current.filename())
	if err := os.WriteFile(target, []byte("damaged"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := c.read(current); !errors.Is(err, errChecksum) {
		t.Fatalf("corrupt offline entry: %v", err)
	}
	if requests.Load() != 2 {
		t.Fatal("offline verification contacted the registry")
	}
	c.offline = false
	corrupt.Store(true)
	if _, err := c.read(current); !errors.Is(err, errChecksum) {
		t.Fatalf("invalid response: %v", err)
	}
	if raw, err := os.ReadFile(target); err != nil || string(raw) != "damaged" {
		t.Fatal("failed download was published")
	}
	corrupt.Store(false)
	read(current)
	if data, err := os.ReadFile(target); err != nil || !bytes.Equal(data, b) {
		t.Fatal("cache not repaired")
	}
	if requests.Load() != 4 {
		t.Fatalf("unexpected requests: %d", requests.Load())
	}
}

func TestBadArchivesAreNotCached(t *testing.T) {
	good, data := fixture(t, "1.0.0", "package/esm/locale/en.js", tar.TypeReg)
	pathPin, unsafe := fixture(t, "1.0.0", "package/../escape.js", tar.TypeReg)
	linkPin, link := fixture(t, "1.0.0", "package/link", tar.TypeSymlink)
	dupPin, duplicate := fixture(t, "1.0.0", "package/esm/index.js", tar.TypeReg)
	wrongVersion := good
	wrongVersion.Version = "2.0.0"
	for _, tc := range []struct {
		name   string
		pin    pin
		body   []byte
		status int
	}{
		{"path", pathPin, unsafe, 200}, {"link", linkPin, link, 200}, {"duplicate", dupPin, duplicate, 200},
		{"metadata", wrongVersion, data, 200}, {"truncated", good, data[:len(data)/2], 200}, {"not found", good, data, 404},
	} {
		t.Run(tc.name, func(t *testing.T) {
			c := testCache(t, func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(tc.status); w.Write(tc.body) })
			if _, err := c.read(tc.pin); err == nil {
				t.Fatal("invalid archive accepted")
			}
			entries, err := os.ReadDir(c.dir)
			if err != nil || len(entries) != 0 {
				t.Fatalf("cache after failure: %v %v", entries, err)
			}
		})
	}
}

func TestConcurrentCacheWriters(t *testing.T) {
	p, data := fixture(t, "1.0.0", "package/esm/locale/en.js", tar.TypeReg)
	c := testCache(t, func(w http.ResponseWriter, _ *http.Request) { w.Write(data) })
	var group sync.WaitGroup
	for range 6 {
		group.Go(func() {
			if _, err := c.read(p); err != nil {
				t.Error(err)
			}
		})
	}
	group.Wait()
	files, err := os.ReadDir(c.dir)
	if err != nil || len(files) != 1 || files[0].Name() != p.filename() {
		t.Fatalf("incomplete publication: %v %v", files, err)
	}
	c.offline = true
	if _, err := c.read(p); err != nil {
		t.Fatal(err)
	}
}

func TestConfiguration(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("ANTGO_CACHE_DIR", dir)
	t.Setenv("ANTGO_OFFLINE", "1")
	t.Setenv("ANTGO_NPM_REGISTRY", "https://example.com/mirror/")
	c, err := environment()
	if err != nil || !c.offline || c.registry != "https://example.com/mirror" || c.dir != filepath.Join(dir, "web") {
		t.Fatalf("configuration: %+v %v", c, err)
	}
	for _, registry := range []string{"http://example.com", "https://user@example.com", "https://example.com/?query", "relative"} {
		t.Setenv("ANTGO_NPM_REGISTRY", registry)
		if _, err := environment(); err == nil {
			t.Errorf("invalid registry accepted: %s", registry)
		}
	}
	t.Setenv("ANTGO_NPM_REGISTRY", "")
	t.Setenv("ANTGO_OFFLINE", "invalid")
	if _, err := environment(); err == nil {
		t.Fatal("ignored invalid offline flag")
	}
}
