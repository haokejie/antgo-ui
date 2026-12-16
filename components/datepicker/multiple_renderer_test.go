package datepicker

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"net/http/httptest"
	"testing"
)

func TestMultipleRendererRetainsAdoptedOffsetAfterClear(t *testing.T) {
	value, err := date.Offset(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 14, Minute: 30}, 19800)
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name, kind string
		offset     int
		explicit   bool
		success    bool
	}{
		{"adopted empty", string(date.KindOffsetDateTime), 19800, false, true},
		{"wrong kind", string(date.KindLocalDateTime), 0, false, false},
		{"invalid offset", string(date.KindOffsetDateTime), 1, false, false},
		{"explicit conflict", string(date.KindOffsetDateTime), 0, true, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := MultipleProps{ID: "offset-renderer", ValueKind: date.KindOffsetDateTime, Value: option.Some([]date.Value{value}), Now: value}
			if tc.explicit {
				p.ValueOffsetSeconds = option.Some(19800)
			}
			renderer, e := NewMultipleRenderer("/offset-renderer", p, MultipleRendererConfig{Version: "v1"})
			if e != nil {
				t.Fatal(e)
			}
			if _, _, e = directComponent(t, renderer.Multiple()); e != nil {
				t.Fatal(e)
			}
			bindingRaw, e := renderer.inner.source.binding.JSON(context.Background())
			if e != nil {
				t.Fatal(e)
			}
			binding, e := protocol.Decode[protocol.Binding]("Binding", bindingRaw)
			if e != nil {
				t.Fatal(e)
			}
			data := map[string]any{"version": "v1", "values": []date.Value{}, "valueKind": tc.kind, "pickerValue": value, "mode": "date", "now": value}
			if tc.kind == string(date.KindOffsetDateTime) {
				data["valueOffsetSeconds"] = tc.offset
			}
			raw, _ := json.Marshal(data)
			bank := renderer.inner.source.bank
			envelope := protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page-test", Request: "request-1", Instance: "offset-renderer-root", Event: "datepicker.render", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{bank: 1}, Data: raw}
			envelope.Context = &protocol.ThemeContext{Layouts: map[string]protocol.LayoutContext{bank: {}}, Registry: (*theme.Registry)(nil).Stamp(), Origin: "antgo-theme-root", Regions: map[string]string{bank: "antgo-theme-root"}, Revisions: map[string]int{"antgo-theme-root": 1}, Scopes: []protocol.ThemeDefinition{{Id: "antgo-theme-root", Spec: protocol.ThemeSpec{}}}}
			body, _ := json.Marshal(envelope)
			response := httptest.NewRecorder()
			request := httptest.NewRequest("POST", renderer.Path(), bytes.NewReader(body))
			request.Header.Set("Content-Type", "application/json")
			app.EventHandler(renderer).ServeHTTP(response, request)
			if tc.success {
				if response.Code != 200 {
					t.Fatalf("%d: %s", response.Code, response.Body.String())
				}
				result, e := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
				if e != nil {
					t.Fatal(e)
				}
				if len(result.Fragments) != 1 || !bytes.Contains([]byte(result.Fragments[0].Html), []byte("offset-datetime")) {
					t.Fatal("missing adopted empty frame")
				}
			} else if response.Code == 200 {
				t.Fatal("invalid representation accepted")
			}
		})
	}
}
