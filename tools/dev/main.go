// Command dev rebuilds the library and docs, and refreshes connected browsers via SSE.
package main

import (
	"context"
	"crypto/sha256"
	"flag"
	"fmt"
	"html"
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
)

type dev struct {
	mu          sync.Mutex
	revision    int
	failure     string
	subscribers map[chan int]struct{}
}

func (d *dev) notify(failure string) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.revision++
	d.failure = failure
	for ch := range d.subscribers {
		select {
		case ch <- d.revision:
		default:
		}
	}
}

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "development URL")
	backend := flag.String("backend", "127.0.0.1:8091", "internal docs address")
	flag.Parse()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	d := &dev{subscribers: make(map[chan int]struct{})}
	target, err := url.Parse("http://" + *backend)
	if err != nil {
		log.Fatal(err)
	}
	proxy := httputil.NewSingleHostReverseProxy(target)
	mux := http.NewServeMux()
	mux.HandleFunc("/__antgo_dev.js", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/javascript")
		w.Header().Set("Cache-Control", "no-store")
		fmt.Fprint(w, `let version; const events = new EventSource('/__antgo_events'); events.onmessage = e => { if (version !== undefined && version !== e.data) location.reload(); version = e.data; };`)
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
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		d.mu.Lock()
		failure := d.failure
		d.mu.Unlock()
		if failure != "" {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(503)
			fmt.Fprintf(w, `<!doctype html><h1>AntGo build failed</h1><pre>%s</pre><script type="module" src="/__antgo_dev.js"></script>`, html.EscapeString(failure))
			return
		}
		proxy.ServeHTTP(w, r)
	})
	server := &http.Server{Addr: *addr, Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go func() {
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Print(err)
			stop()
		}
	}()
	var process *exec.Cmd
	rebuild := func() {
		d.mu.Lock()
		d.failure = "Rebuilding; see development terminal."
		d.mu.Unlock()
		if process != nil {
			_ = process.Process.Signal(syscall.SIGTERM)
			_ = process.Wait()
			process = nil
		}
		for _, args := range [][]string{{"go", "run", "./tools/generate"}, {"go", "build", "-o", ".tmp/antgo-docs", "./cmd/docs"}} {
			cmd := exec.CommandContext(ctx, args[0], args[1:]...)
			cmd.Stdout = os.Stdout
			cmd.Stderr = os.Stderr
			if err := cmd.Run(); err != nil {
				d.notify(strings.Join(args, " ") + ": " + err.Error() + "; see terminal diagnostics")
				return
			}
		}
		process = exec.CommandContext(ctx, ".tmp/antgo-docs", "-addr", *backend, "-dev-script", "/__antgo_dev.js")
		process.Stdout = os.Stdout
		process.Stderr = os.Stderr
		if err := process.Start(); err != nil {
			d.notify(err.Error())
			process = nil
			return
		}
		client := http.Client{Timeout: time.Second}
		ready := false
		for range 50 {
			response, err := client.Get(target.String())
			if err == nil {
				_ = response.Body.Close()
				if response.StatusCode == 200 {
					ready = true
					break
				}
			}
			select {
			case <-ctx.Done():
				return
			case <-time.After(100 * time.Millisecond):
			}
		}
		if !ready {
			d.notify("docs server did not become ready; see terminal diagnostics")
			return
		}
		d.notify("")
		log.Printf("Development ready: http://%s", *addr)
	}
	last, err := sourceHash()
	if err != nil {
		log.Fatal(err)
	}
	rebuild()
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			if process != nil {
				_ = process.Process.Kill()
				_ = process.Wait()
			}
			shutdown, cancel := context.WithTimeout(context.Background(), time.Second)
			_ = server.Shutdown(shutdown)
			cancel()
			return
		case <-ticker.C:
			next, err := sourceHash()
			if err != nil {
				d.notify(err.Error())
				continue
			}
			if next != last {
				last = next
				rebuild()
			}
		}
	}
}

func sourceHash() ([32]byte, error) {
	h := sha256.New()
	err := filepath.WalkDir(".", func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if d.Name() == "node_modules" || d.Name() == "test-results" || d.Name() == "playwright-report" || strings.HasPrefix(d.Name(), ".") && path != "." || path == "internal/assets/dist" || path == "internal/browser/generated" {
				return filepath.SkipDir
			}
			return nil
		}
		name := filepath.ToSlash(path)
		if strings.HasSuffix(name, "_templ.go") || strings.HasSuffix(name, "_gen.go") || name == "internal/docsite/content/catalog.json" {
			return nil
		}
		switch filepath.Ext(name) {
		case ".go", ".templ", ".ts", ".mts", ".js", ".css", ".json", ".mjs", ".mod":
			data, err := os.ReadFile(name)
			if err != nil {
				return err
			}
			fmt.Fprintln(h, name)
			_, _ = h.Write(data)
		}
		return nil
	})
	var sum [32]byte
	copy(sum[:], h.Sum(nil))
	return sum, err
}
