package appcontext

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"html"
	"io"
	"reflect"
	"regexp"
	"testing"

	xhtml "golang.org/x/net/html"
)

func testFrame(id string) Frame {
	return Frame{
		ID: id, Message: id + "-message", Notification: id + "-notification", Modal: id + "-modal",
		MessageConfig:      json.RawMessage(`{"kind":"object","object":{"fields":{"duration":{"kind":"undefined"},"maxCount":{"kind":"number","number":"-0"}}}}`),
		NotificationConfig: json.RawMessage(`{"kind":"object","object":{"fields":{"placement":{"kind":"string","scalar":"topRight"}}}}`),
	}
}

func TestContextRoundTripPreservesUndefinedAndClones(t *testing.T) {
	frame := testFrame("outer")
	want := Clone(&frame)
	ctx, err := With(context.Background(), frame)
	if err != nil {
		t.Fatal(err)
	}
	frame.ID = "changed"
	frame.MessageConfig[0] = '!'
	current, ok := Current(ctx)
	if !ok || !reflect.DeepEqual(current, want) {
		t.Fatalf("With retained caller storage: got %#v", current)
	}
	current.NotificationConfig[0] = '!'
	current, _ = Current(ctx)
	if !reflect.DeepEqual(current, want) {
		t.Fatal("Current returned the stored byte slice")
	}
	wire, err := Wire(current)
	if err != nil {
		t.Fatal(err)
	}
	if wire.MessageConfig.Object.Fields["duration"].Kind != "undefined" || *wire.MessageConfig.Object.Fields["maxCount"].Number != "-0" {
		t.Fatal("inherited options lost undefined or signed zero")
	}
	decoded, err := FromWire(wire)
	if err != nil {
		t.Fatal(err)
	}
	wire.MessageConfig.Object.Fields["duration"] = protocol.ComputedValue{Kind: "null"}
	stable, err := Wire(decoded)
	if err != nil || stable.MessageConfig.Object.Fields["duration"].Kind != "undefined" {
		t.Fatal("FromWire retained the source wire map")
	}
	marker, err := Marker(*decoded)
	if err != nil {
		t.Fatal(err)
	}
	parsed, err := protocol.Decode[protocol.AppContext]("AppContext", []byte(marker))
	if err != nil || parsed.Id != "outer" || parsed.Modal != "outer-modal" {
		t.Fatalf("marker did not carry the instance: %s, %v", marker, err)
	}
	restored, err := Restore(context.Background(), &parsed)
	if err != nil {
		t.Fatal(err)
	}
	restoredFrame, _ := Current(restored)
	restoredWire, err := Wire(restoredFrame)
	if err != nil || !reflect.DeepEqual(restoredWire, stable) {
		t.Fatal("Restore changed the inherited computed options")
	}
	cleared, err := Restore(restored, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := Current(cleared); ok {
		t.Fatal("restoring no App kept the old App context")
	}
}

func TestAnnotatePreservesBytesAndOnlyMarksTopLevelElements(t *testing.T) {
	outer, inner := testFrame("outer"), testFrame("inner")
	innerMarker, err := Marker(inner)
	if err != nil {
		t.Fatal(err)
	}
	innerAttribute := ` data-antgo-app-context="` + html.EscapeString(innerMarker) + `"`
	source := []byte(`text&nbsp;<!--keep--><section data-url='https://example.test/a?x=1&amp;y=%2F' data-case="A&#x2f;B">child<br><span` + innerAttribute + `>nested</span></section>` +
		`<aside>other &copy;</aside><input value='x&amp;y' /><img src="a&#47;b"><svg viewBox='0 0 1 1'><g><path d="M0 0"/></g></svg><svg/>` +
		`<template><div>inert</div></template><strong` + innerAttribute + `>transparent nested App</strong>`)
	output, err := Annotate(source, outer)
	if err != nil {
		t.Fatal(err)
	}
	outerMarker, err := Marker(outer)
	if err != nil {
		t.Fatal(err)
	}
	attribute := regexp.MustCompile(` data-antgo-app-context="([^"]*)"`)
	stripped := attribute.ReplaceAllFunc(output, func(raw []byte) []byte {
		match := attribute.FindSubmatch(raw)
		if html.UnescapeString(string(match[1])) == outerMarker {
			return nil
		}
		return raw
	})
	if !bytes.Equal(stripped, source) {
		t.Fatalf("Annotate rewrote source bytes:\n%s\n%s", source, stripped)
	}
	var got []string
	z := xhtml.NewTokenizer(bytes.NewReader(output))
	for {
		kind := z.Next()
		if kind == xhtml.ErrorToken {
			if z.Err() != io.EOF {
				t.Fatal(z.Err())
			}
			break
		}
		if kind != xhtml.StartTagToken && kind != xhtml.SelfClosingTagToken {
			continue
		}
		token := z.Token()
		for _, attr := range token.Attr {
			if attr.Key != "data-antgo-app-context" {
				continue
			}
			wire, err := protocol.Decode[protocol.AppContext]("AppContext", []byte(attr.Val))
			if err != nil {
				t.Fatal(err)
			}
			got = append(got, token.Data+":"+wire.Id)
		}
	}
	want := []string{"section:outer", "span:inner", "aside:outer", "input:outer", "img:outer", "svg:outer", "svg:outer", "template:outer", "strong:inner"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("wrong App boundaries: got %v, want %v", got, want)
	}
	for _, invalid := range []string{"<div>", "<section><b>open</section>"} {
		if _, err := Annotate([]byte(invalid), outer); err == nil {
			t.Fatalf("unterminated element accepted: %q", invalid)
		}
	}
}

func TestContextRejectsInvalidReferencesAndComputedConfigs(t *testing.T) {
	for _, mutate := range []func(*Frame){
		func(f *Frame) { f.ID = "" },
		func(f *Frame) { f.ID = "bad id" },
		func(f *Frame) { f.Message = "other-message" },
		func(f *Frame) { f.Notification = "other-notification" },
		func(f *Frame) { f.Modal = "other-modal" },
	} {
		frame := testFrame("owner")
		mutate(&frame)
		if _, err := Wire(&frame); err == nil {
			t.Fatalf("invalid identities accepted: %#v", frame)
		}
	}
	for _, invalid := range []string{
		`null`,
		`{"kind":"null"}`,
		`{"kind":"array","array":{"length":0,"items":{}}}`,
		`{"kind":"object","object":{"fields":{"unsupported":{"kind":"null"}}}}`,
		`{"kind":"object","object":{"fields":{}},"number":"1"}`,
		`{"kind":"object","object":{"fields":{"duration":{"kind":"number","number":"not-a-number"}}}}`,
	} {
		frame := testFrame("owner")
		frame.MessageConfig = json.RawMessage(invalid)
		if _, err := Wire(&frame); err == nil {
			t.Errorf("invalid config accepted: %s", invalid)
		}
	}
}
