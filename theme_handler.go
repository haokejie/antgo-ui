package antgo

import (
	"encoding/json"
	"io"
	"mime"
	"net/http"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/theme"
)

// ThemeEndpoint is empty unless configured explicitly. Register ThemeHandler
// with the host router and apply the same authentication/CSRF policy as events.
func (a *App) ThemeEndpoint() string { return a.themeEndpoint }

// ThemeHandler computes data with this App's registry. It never accepts code or
// algorithm definitions and never registers a route implicitly.
func (a *App) ThemeHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if a.themeEndpoint == "" {
			http.Error(w, "antgo: theme endpoint is not configured", http.StatusServiceUnavailable)
			return
		}
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || media != "application/json" {
			http.Error(w, "theme: expected application/json", http.StatusUnsupportedMediaType)
			return
		}
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 256<<10))
		if err != nil {
			http.Error(w, "theme: invalid or oversized request", http.StatusBadRequest)
			return
		}
		request, err := protocol.Decode[protocol.ThemeRequest]("ThemeRequest", data)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if request.Protocol != protocol.Version || request.Build != a.bundle.Build() || request.Registry != a.algorithms.Stamp() {
			http.Error(w, "theme: build, protocol or registry mismatch", http.StatusConflict)
			return
		}
		encoded, err := protocol.Marshal("ThemeSpec", request.Effective)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		var config theme.Config
		if err = json.Unmarshal(encoded, &config); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		result, err := a.algorithms.Resolve(config, nil)
		if err != nil {
			http.Error(w, err.Error(), http.StatusUnprocessableEntity)
			return
		}
		if err = themecss.Validate("antgo-theme-result", false, result.Token, func(name string) map[string]any { return result.Components[name] }); err != nil {
			http.Error(w, err.Error(), http.StatusUnprocessableEntity)
			return
		}
		if !a.development {
			result.TokenWarnings = nil
		}
		encoded, err = json.Marshal(result)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		resolved, err := protocol.Decode[protocol.ThemeResolved]("ThemeResolved", encoded)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		response, err := protocol.Marshal("ThemeResponse", protocol.ThemeResponse{Protocol: protocol.Version, Build: a.bundle.Build(), Registry: a.algorithms.Stamp(), Result: resolved})
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_, _ = w.Write(response)
	})
}
