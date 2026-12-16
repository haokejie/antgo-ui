package antgo_test

import (
	"bytes"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestThemeHandlerProductionOmitsDiagnosticFactsWithoutChangingTokens(t *testing.T) {
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	cfg := theme.Config{Components: map[string]theme.Component{"Skeleton": {Token: theme.Token{"color": "#112233"}}}}
	encoded, err := cfg.MarshalJSON()
	if err != nil {
		t.Fatal(err)
	}
	spec, err := protocol.Decode[protocol.ThemeSpec]("ThemeSpec", encoded)
	if err != nil {
		t.Fatal(err)
	}
	for _, development := range []bool{false, true} {
		app, err := antgo.New(antgo.Options{Development: development, ThemeEndpoint: "/theme", WarningHandler: func(antgo.Warning) { t.Fatal("pure HTTP calculation consumed component tokens") }})
		if err != nil {
			t.Fatal(err)
		}
		request := protocol.ThemeRequest{Protocol: protocol.Version, Build: bundle.Build(), Registry: (*theme.Registry)(nil).Stamp(), Effective: spec}
		data, err := protocol.Marshal("ThemeRequest", request)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, "/theme", bytes.NewReader(data))
		req.Header.Set("Content-Type", "application/json")
		out := httptest.NewRecorder()
		app.ThemeHandler().ServeHTTP(out, req)
		if out.Code != http.StatusOK {
			t.Fatal(out.Code, out.Body.String())
		}
		var response struct {
			Result theme.Resolved `json:"result"`
		}
		if err = json.Unmarshal(out.Body.Bytes(), &response); err != nil {
			t.Fatal(err)
		}
		if response.Result.Components["Skeleton"]["gradientFromColor"] != "#112233" {
			t.Fatal(response.Result)
		}
		if strings.Contains(out.Body.String(), "tokenWarnings") != development {
			t.Fatal("HTTP diagnostic fact policy mismatch", development, out.Body.String())
		}
	}
}
