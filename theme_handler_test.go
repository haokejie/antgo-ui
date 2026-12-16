package antgo_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/theme"
)

func TestExplicitGoThemeEndpointAndSSRShareRegistry(t *testing.T) {
	calls := 0
	registry, err := theme.NewRegistry(theme.Definition{Name: "go:brand@1", Derive: func(seed, previous theme.Token) (theme.Token, error) {
		calls++
		seed["controlHeight"] = float64(43)
		return theme.Builtin(theme.DefaultAlgorithm, seed, previous)
	}})
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Algorithms: registry, ThemeEndpoint: "/theme"})
	if err != nil {
		t.Fatal(err)
	}
	configTheme := theme.Config{Algorithm: []theme.Algorithm{"go:brand@1"}}
	output := html(t, app.Document(antgo.PageProps{Config: config.Props{Theme: &configTheme}}, button.New(button.Props{ID: "custom-button"}, antgo.Text("custom"))))
	if !strings.Contains(output, "--ant-control-height:43px") || !strings.Contains(output, `"endpoint":"/theme"`) || !strings.Contains(output, registry.Stamp()) {
		t.Fatal("SSR custom capability or tokens missing")
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	specData, _ := configTheme.MarshalJSON()
	spec, err := protocol.Decode[protocol.ThemeSpec]("ThemeSpec", specData)
	if err != nil {
		t.Fatal(err)
	}
	request := protocol.ThemeRequest{Protocol: protocol.Version, Build: bundle.Build(), Registry: registry.Stamp(), Effective: spec}
	send := func(method, contentType string, payload any) *httptest.ResponseRecorder {
		data, err := json.Marshal(payload)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(method, app.ThemeEndpoint(), bytes.NewReader(data))
		req.Header.Set("Content-Type", contentType)
		rr := httptest.NewRecorder()
		app.ThemeHandler().ServeHTTP(rr, req)
		return rr
	}
	rr := send(http.MethodPost, "application/json", request)
	if rr.Code != http.StatusOK || rr.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("%d %s", rr.Code, rr.Body.String())
	}
	response, err := protocol.Decode[protocol.ThemeResponse]("ThemeResponse", rr.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if string(response.Result.Token["controlHeight"]) != "43" || response.Registry != registry.Stamp() || response.Build != bundle.Build() {
		t.Fatal("different endpoint result")
	}
	if calls != 2 {
		t.Fatalf("unexpected custom calls: %d", calls)
	}
	for _, status := range []struct {
		method, contentType string
		want                int
	}{{"GET", "application/json", 405}, {"POST", "text/plain", 415}} {
		rr = send(status.method, status.contentType, request)
		if rr.Code != status.want {
			t.Fatalf("status %d", rr.Code)
		}
	}
	for _, field := range []string{"build", "registry", "protocol"} {
		bad := request
		switch field {
		case "build":
			bad.Build = "old"
		case "registry":
			bad.Registry = "old"
		case "protocol":
			bad.Protocol--
		}
		rr = send("POST", "application/json", bad)
		if rr.Code != 409 {
			t.Fatalf("%s identity accepted: %d", field, rr.Code)
		}
	}
	invalid := request
	invalid.Effective.Algorithm = []string{"go:missing@1"}
	rr = send("POST", "application/json", invalid)
	if rr.Code != 422 || strings.Contains(rr.Body.String(), `"result"`) {
		t.Fatalf("unregistered result: %d %s", rr.Code, rr.Body.String())
	}
	unknown := map[string]any{"protocol": protocol.Version, "build": bundle.Build(), "registry": registry.Stamp(), "effective": spec, "code": "arbitrary"}
	rr = send("POST", "application/json", unknown)
	if rr.Code != 400 {
		t.Fatal("unknown field accepted")
	}
	if calls != 2 {
		t.Fatal("invalid request reached derivative")
	}
}
func TestThemeEndpointRequiresExplicitConfigurationAndCleanPath(t *testing.T) {
	for _, endpoint := range []string{"https://example.test/theme", "//other/theme", "theme", "/a/../theme", "/theme?q=1", "/theme#x", "/theme%2fmore"} {
		if _, err := antgo.New(antgo.Options{ThemeEndpoint: endpoint}); err == nil {
			t.Fatalf("endpoint accepted %s", endpoint)
		}
	}
	app := newApp(t)
	rr := httptest.NewRecorder()
	app.ThemeHandler().ServeHTTP(rr, httptest.NewRequest("POST", "/theme", strings.NewReader(`{}`)))
	if app.ThemeEndpoint() != "" || rr.Code != 503 {
		t.Fatal("implicit endpoint enabled")
	}
	var output bytes.Buffer
	err := app.Document(antgo.PageProps{Config: config.Props{Theme: &theme.Config{Algorithm: []theme.Algorithm{"go:missing@1"}}}}, antgo.Text("body")).Render(context.Background(), &output)
	if err == nil || output.Len() != 0 {
		t.Fatal("unknown Go algorithm SSR produced partial output")
	}
}
func TestPrecomputedThemeActionSnapshotsData(t *testing.T) {
	registry, _ := theme.NewRegistry(theme.Definition{Name: "go:brand@1", Derive: func(seed, previous theme.Token) (theme.Token, error) {
		return theme.Builtin(theme.DefaultAlgorithm, seed, previous)
	}})
	result, err := registry.Resolve(theme.Config{Algorithm: []theme.Algorithm{"go:brand@1"}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	action := config.SetResolved("local", result)
	result.Token["controlHeight"] = float64(999)
	raw, err := event.Do[button.Click](action).JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", raw)
	if err != nil {
		t.Fatal(err)
	}
	change, err := protocol.Decode[protocol.ThemeChange]("ThemeChange", binding.Commands[0].Data)
	if err != nil {
		t.Fatal(err)
	}
	if binding.Commands[0].Type != "theme.apply" || change.Spec.Inherit == nil || *change.Spec.Inherit || string(change.Result.Token["controlHeight"]) != "32" {
		t.Fatal("precomputed snapshot lost")
	}
	delete(result.Token, "colorPrimary")
	if _, err = config.SetResolved("local", result).JSON(context.Background()); err == nil {
		t.Fatal("incomplete snapshot accepted")
	}
}
