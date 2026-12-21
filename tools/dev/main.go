// Command dev rebuilds the library and docs, and refreshes connected browsers via SSE.
package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"flag"
	"fmt"
	"html"
	"io"
	"io/fs"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/haokejie/antgo-ui/internal/codegen"
)

const rebuilding = "Rebuilding; see development terminal."

type dev struct {
	mu          sync.Mutex
	revision    int
	failure     string
	subscribers map[chan int]struct{}
	backend     *exec.Cmd // Owned by the rebuild loop.
	backendExit <-chan error
}

func (d *dev) notify(failure string) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.revision++
	d.failure = failure
	for ch := range d.subscribers {
		// Writers hold mu. Replace a pending revision so a slow client
		// always sees the latest build, even when no more saves follow.
		select {
		case <-ch:
		default:
		}
		ch <- d.revision
	}
}

func newDev() *dev {
	// The first page can arrive while the source tree is still being scanned.
	return &dev{failure: rebuilding, subscribers: make(map[chan int]struct{})}
}

func (d *dev) documentation(proxy http.Handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		d.mu.Lock()
		failure, revision := d.failure, d.revision
		d.mu.Unlock()
		if failure != "" {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			w.WriteHeader(http.StatusServiceUnavailable)
			title := "AntGo build failed"
			if failure == rebuilding {
				title = "AntGo rebuilding"
			}
			fmt.Fprintf(w, `<!doctype html><h1>%s</h1><pre>%s</pre><script type="module" src="/__antgo_dev.js?revision=%d"></script>`, title, html.EscapeString(failure), revision)
			return
		}
		proxy.ServeHTTP(w, r)
	}
}

type buildMode uint8

const (
	fullBuild buildMode = iota
	browserBuild
	docsBuild
)

type sourceDigest struct {
	docs    [sha256.Size]byte
	backend [sha256.Size]byte
	browser [sha256.Size]byte
}

// Invalidate the last successful scan after a read error. An editor can remove
// its temporary file without changing the hash of the original sources.
func (d *dev) sourceWatcher(read func() (sourceDigest, error), rebuild func(inputs sourceDigest, mode buildMode)) func() {
	var last *sourceDigest
	var failure string
	return func() {
		next, err := read()
		if err != nil {
			last = nil
			if failure != err.Error() {
				failure = err.Error()
				d.notify(failure)
			}
			return
		}
		failure = ""
		if last == nil || next != *last {
			d.mu.Lock()
			mode := fullBuild
			if last != nil && last.backend == next.backend && d.failure == "" {
				switch {
				case last.docs == next.docs:
					mode = browserBuild
				case last.browser == next.browser:
					mode = docsBuild
				}
			}
			d.failure = rebuilding
			d.mu.Unlock()
			last = &next
			rebuild(next, mode)
		}
	}
}

// A previous docs process can still own the internal address and answer 200.
// Only this child was given the current refresh URL.
func ownsPage(body io.Reader, script string) (bool, error) {
	data, err := io.ReadAll(body)
	if err != nil {
		return false, err
	}
	return bytes.Contains(data, []byte(`src="`+script+`"`)), nil
}

func (d *dev) startBackend(process *exec.Cmd) error {
	if err := process.Start(); err != nil {
		return err
	}
	done := make(chan error, 1)
	d.backend, d.backendExit = process, done
	go func() { done <- process.Wait() }()
	return nil
}

// The docs server has no shutdown hook. Kill also works on Windows, where
// sending SIGTERM to a child is unsupported.
func (d *dev) stopBackend() bool {
	if d.backend == nil {
		return true
	}
	err := d.backend.Process.Kill()
	if err == nil || errors.Is(err, os.ErrProcessDone) {
		err = <-d.backendExit
		d.backend, d.backendExit = nil, nil
		var exit *exec.ExitError
		if err == nil || errors.As(err, &exit) || errors.Is(err, context.Canceled) {
			return true
		}
	}
	message := "failed to stop docs server: " + err.Error()
	log.Print(message)
	d.notify(message)
	return false
}

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "development URL")
	backend := flag.String("backend", "127.0.0.1:8091", "internal docs address")
	flag.Parse()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	d := newDev()
	target, err := url.Parse("http://" + *backend)
	if err != nil {
		log.Fatal(err)
	}
	proxy := httputil.NewSingleHostReverseProxy(target)
	mux := http.NewServeMux()
	mux.HandleFunc("/__antgo_dev.js", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/javascript")
		w.Header().Set("Cache-Control", "no-store")
		fmt.Fprint(w, `let version = new URL(import.meta.url).searchParams.get('revision');
const events = new EventSource('/__antgo_events');
events.onmessage = e => {
  if (version !== null && version !== e.data) location.reload();
  version = e.data;
};`)
	})
	mux.HandleFunc("/__antgo_events", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-store")
		ch := make(chan int, 1)
		d.mu.Lock()
		d.subscribers[ch] = struct{}{}
		ch <- d.revision
		d.mu.Unlock()
		defer func() { d.mu.Lock(); delete(d.subscribers, ch); d.mu.Unlock() }()
		flusher, ok := w.(http.Flusher)
		if !ok {
			http.Error(w, "SSE unsupported", 500)
			return
		}
		for {
			select {
			case version := <-ch:
				fmt.Fprintf(w, "data: %d\n\n", version)
				flusher.Flush()
			case <-r.Context().Done():
				return
			}
		}
	})
	mux.HandleFunc("/", d.documentation(proxy))
	server := &http.Server{Addr: *addr, Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go func() {
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Print(err)
			stop()
		}
	}()
	firstBuild := true
	rebuild := func(inputs sourceDigest, mode buildMode) {
		if !d.stopBackend() {
			return
		}
		reuse := firstBuild && canReuseGeneration(inputs)
		firstBuild = false
		var commands [][]string
		switch {
		case reuse:
			log.Print("Reusing generated development files")
		case mode == docsBuild:
			commands = append(commands, []string{"go", "run", "./tools/generate", "-docs-only"})
		case mode == browserBuild:
			commands = append(commands, []string{"go", "run", "./tools/generate", "-assets-only", "-dev"})
		default:
			commands = append(commands, []string{"go", "run", "./tools/generate", "-dev"})
		}
		// Always let Go check the server binary on startup.
		if mode != browserBuild {
			commands = append(commands, []string{"go", "build", "-tags=antgo_dev", "-o", ".tmp/antgo-docs", "./cmd/docs"})
		}
		for _, args := range commands {
			log.Print(strings.Join(args, " "))
			cmd := buildCommand(ctx, args[0], args[1:]...)
			cmd.Stdout = os.Stdout
			cmd.Stderr = os.Stderr
			if err := cmd.Run(); err != nil {
				if ctx.Err() != nil {
					return
				}
				d.notify(strings.Join(args, " ") + ": " + err.Error() + "; see terminal diagnostics")
				return
			}
		}
		script := "/__antgo_dev.js?run=" + rand.Text()
		process := exec.CommandContext(ctx, ".tmp/antgo-docs", "-addr", *backend, "-dev-script", script)
		process.Stdout = os.Stdout
		process.Stderr = os.Stderr
		if err := d.startBackend(process); err != nil {
			d.notify(err.Error())
			return
		}
		// A busy machine may spend several seconds loading the new binary
		// before it opens the port. Stop immediately if the process exits.
		client := http.Client{Timeout: time.Second}
		ready := false
		deadline := time.Now().Add(30 * time.Second)
		for time.Now().Before(deadline) {
			response, err := client.Get(target.String())
			if err == nil {
				if response.StatusCode == http.StatusOK {
					ready, err = ownsPage(response.Body, script)
				}
				_ = response.Body.Close()
				if ready {
					break
				}
				if response.StatusCode == http.StatusOK && err == nil {
					if d.stopBackend() {
						d.notify("unexpected docs server at " + *backend + ". Check the internal address and save again.")
					}
					return
				}
			}
			select {
			case <-ctx.Done():
				return
			case exit := <-d.backendExit:
				d.backend, d.backendExit = nil, nil
				message := "docs server exited during startup"
				if exit != nil {
					message += ": " + exit.Error()
				}
				log.Print(message)
				d.notify(message)
				return
			case <-time.After(100 * time.Millisecond):
			}
		}
		if !ready {
			if d.stopBackend() {
				log.Print("Docs server did not become ready within 30s")
				d.notify("docs server did not become ready within 30s")
			}
			return
		}
		if !reuse {
			if err := recordGeneration(inputs); err != nil {
				log.Printf("Record development generation: %v", err)
			}
		}
		d.notify("")
		log.Printf("Development ready: http://%s", *addr)
	}
	check := d.sourceWatcher(sourceHash, rebuild)
	check()
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			d.stopBackend()
			shutdown, cancel := context.WithTimeout(context.Background(), time.Second)
			_ = server.Shutdown(shutdown)
			cancel()
			return
		case <-ticker.C:
			check()
		}
	}
}

// Shared TypeScript (including some runtime modules) also feeds Go SSR bundles.
// Only skip generation for dedicated browser entries and styles.
func browserOnlySource(name string) bool {
	switch name {
	case "internal/browser/base.css", "internal/browser/runtime/index.ts", "internal/browser/runtime/csp-diagnostics.ts":
		return true
	}
	return strings.HasPrefix(name, "components/") && (strings.HasSuffix(name, "/client.ts") ||
		strings.HasSuffix(name, "-client.ts") || strings.HasSuffix(name, "/style.css"))
}

func sourceHash() (sourceDigest, error) {
	backend, browser, docs := sha256.New(), sha256.New(), sha256.New()
	err := filepath.WalkDir(".", func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		name := filepath.ToSlash(path)
		if d.IsDir() {
			if d.Name() == "node_modules" || d.Name() == "test-results" || d.Name() == "playwright-report" || strings.HasPrefix(d.Name(), ".") && path != "." || name == "internal/assets/antgo_assets" || name == "internal/browser/generated" {
				return filepath.SkipDir
			}
			return nil
		}
		if codegen.IsGenerated(name) {
			return nil
		}
		switch filepath.Ext(name) {
		case ".go", ".templ", ".ts", ".mts", ".js", ".css", ".json", ".mjs", ".mod", ".sum", ".in", ".svg":
		default:
			if name != "THIRD_PARTY_NOTICES.md" {
				return nil
			}
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		h := backend
		if strings.HasPrefix(name, "internal/docsite/") || name == "tests/conformance/coverage.json" {
			h = docs
		} else if browserOnlySource(name) {
			h = browser
		}
		fmt.Fprintln(h, name)
		_, _ = h.Write(data)
		return nil
	})
	var sum sourceDigest
	copy(sum.docs[:], docs.Sum(nil))
	copy(sum.backend[:], backend.Sum(nil))
	copy(sum.browser[:], browser.Sum(nil))
	return sum, err
}
