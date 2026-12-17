package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"testing/iotest"
	"time"
)

func TestDevelopmentPageDoesNotProxyBeforeReadyOrAfterFailure(t *testing.T) {
	d := newDev()
	request := httptest.NewRequest(http.MethodGet, "/", nil)
	handler := d.documentation(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("current site"))
	}))
	check := func(code int, want string) {
		t.Helper()
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, request)
		body := w.Body.String()
		if w.Code != code || !strings.Contains(body, want) {
			t.Fatalf("GET / returned %d %q, want %d containing %q", w.Code, body, code, want)
		}
		script := fmt.Sprintf(`src="/__antgo_dev.js?revision=%d"`, d.revision)
		if code == http.StatusServiceUnavailable && (!strings.Contains(body, script) || strings.Contains(body, "current site") || w.Header().Get("Cache-Control") != "no-store") {
			t.Fatalf("build page lost its refresh script or exposed the previous site: %q", body)
		}
	}
	check(http.StatusServiceUnavailable, "AntGo rebuilding")
	d.notify("")
	check(http.StatusOK, "current site")
	d.notify("<compile failed>")
	check(http.StatusServiceUnavailable, "&lt;compile failed&gt;")
	d.notify("")
	check(http.StatusOK, "current site")
}

func TestSourceWatcherRecoversWhenFailedScanLeavesOriginalFiles(t *testing.T) {
	d := newDev()
	var hash sourceDigest
	var failure error
	builds := 0
	check := d.sourceWatcher(func() (sourceDigest, error) { return hash, failure }, func(browserOnly bool) {
		if browserOnly {
			t.Fatal("initial, recovery and backend builds must compile the server")
		}
		builds++
		d.notify("")
	})
	check()
	check()
	if builds != 1 {
		t.Fatalf("initial builds: %d", builds)
	}
	failure = errors.New("save in progress")
	check()
	check()
	if d.revision != 2 || d.failure != failure.Error() {
		t.Fatalf("repeated error: revision=%d failure=%q", d.revision, d.failure)
	}
	failure = nil
	check()
	check()
	if builds != 2 || d.failure != "" {
		t.Fatalf("recovery: builds=%d failure=%q", builds, d.failure)
	}
	hash.backend[0]++
	check()
	if builds != 3 {
		t.Fatalf("changed source builds: %d", builds)
	}
}

func TestBrowserEditsReuseOnlyACurrentDocsBinary(t *testing.T) {
	t.Chdir(t.TempDir())
	d := newDev()
	var builds []bool
	check := d.sourceWatcher(sourceHash, func(browserOnly bool) {
		builds = append(builds, browserOnly)
		d.notify("")
	})
	edit := func(name string, browserOnly bool) {
		t.Helper()
		if err := os.MkdirAll(filepath.Dir(name), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(name, []byte(fmt.Sprint(len(builds))), 0644); err != nil {
			t.Fatal(err)
		}
		before := len(builds)
		check()
		if len(builds) != before+1 || builds[before] != browserOnly {
			t.Fatalf("edit %s: builds %v, want browserOnly=%t", name, builds, browserOnly)
		}
	}
	edit("components/button/client.ts", false)
	edit("components/button/client.ts", true)
	edit("components/button/style.css", true)
	edit("internal/browser/base.css", true)
	edit("internal/browser/runtime/csp-diagnostics.ts", true)
	edit("internal/browser/runtime/models.ts", false)
	edit("components/table/logic.ts", false)
	edit("components/pagination/logic.js", false)
	edit("components/button/button.templ", false)
	d.notify("compile failed")
	edit("components/button/style.css", false)
}

func TestOnlyCurrentDocsProcessCanBecomeReady(t *testing.T) {
	const script = "/__antgo_dev.js?run=current"
	for url, want := range map[string]bool{script: true, script + "-old": false, "/__antgo_dev.js?run=old": false, "/__antgo_dev.js": false} {
		got, err := ownsPage(strings.NewReader(`<script type="module" src="`+url+`"></script>`), script)
		if err != nil || got != want {
			t.Errorf("wrong backend identity for %q: got %t, %v", url, got, err)
		}
	}
}

func TestIncompletePageCannotIdentifyTheBackend(t *testing.T) {
	const script = "/__antgo_dev.js?run=current"
	for _, partial := range []string{"<head>", `<script src="` + script + `"></script>`} {
		body := io.MultiReader(strings.NewReader(partial), iotest.ErrReader(context.DeadlineExceeded))
		if ready, err := ownsPage(body, script); ready || !errors.Is(err, context.DeadlineExceeded) {
			t.Errorf("incomplete response %q: got ready=%t, %v", partial, ready, err)
		}
	}
}

func TestSlowSubscriberReceivesTheLatestBuild(t *testing.T) {
	d := newDev()
	ch := make(chan int, 1)
	d.subscribers[ch] = struct{}{}
	ch <- d.revision
	d.notify("compile failed")
	d.notify("")
	if got := <-ch; got != 2 {
		t.Fatalf("pending event still advertised revision %d after the fix", got)
	}
}

func TestStopBackendReapsRunningAndCanceledChildren(t *testing.T) {
	if os.Getenv("ANTGO_TEST_DOCS_SERVER") == "1" {
		_, _ = io.Copy(io.Discard, os.Stdin)
		return
	}
	for _, name := range []string{"running", "canceled"} {
		t.Run(name, func(t *testing.T) {
			input, hold, err := os.Pipe()
			if err != nil {
				t.Fatal(err)
			}
			defer input.Close()
			defer hold.Close()
			ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
			defer cancel()
			child := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestStopBackendReapsRunningAndCanceledChildren$")
			child.Env = append(os.Environ(), "ANTGO_TEST_DOCS_SERVER=1")
			child.Stdin = input
			if err := child.Start(); err != nil {
				t.Fatal(err)
			}
			d := newDev()
			d.backend = child
			if name == "canceled" {
				cancel()
			}
			if !d.stopBackend() || child.ProcessState == nil || d.backend != nil || !d.stopBackend() {
				t.Fatalf("child was not reaped cleanly: %s", d.failure)
			}
			if errors.Is(ctx.Err(), context.DeadlineExceeded) || d.revision != 0 {
				t.Fatalf("shutdown timed out or reported a build failure: %s", d.failure)
			}
		})
	}
}
