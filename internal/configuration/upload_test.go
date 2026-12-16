package configuration

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"testing"
)

func TestUploadAcceptObjectUsesTheSharedEncoderAndPreservesLegacy(t *testing.T) {
	legacy, filter, err := EncodeUploadAccept(option.Some(""))
	if err != nil || legacy == nil || legacy.Kind != "string" || string(legacy.Scalar) != `""` || filter != nil {
		t.Fatalf("legacy empty accept changed: %+v %v", legacy, err)
	}
	empty, filter, err := EncodeUploadAccept(UploadAcceptConfig{})
	if err != nil || empty == nil || empty.Kind != "object" || len(empty.Object.Fields) != 0 || filter != nil {
		t.Fatalf("empty accept object inherited a format: %+v %v", empty, err)
	}
	policy := UploadAcceptConfig{Format: option.Null[string](), Filter: expr.Get(expr.Value(), expr.Literal("uid"))}
	wire, err := EncodeUpload(&UploadConfig{AcceptConfig: &policy})
	if err != nil {
		t.Fatal(err)
	}
	if wire.Accept.Kind != "object" || wire.Accept.Object.Fields["format"].Kind != "null" || wire.AcceptFilter == nil {
		t.Fatal("object format/filter presence changed")
	}
	decoded, err := DecodeUpload(wire)
	if err != nil || decoded.Accept.IsSet() || decoded.AcceptConfig == nil || !decoded.AcceptConfig.Format.IsNull() || !decoded.AcceptConfig.Filter.IsSet() {
		t.Fatalf("object defaults did not round-trip: %+v %v", decoded, err)
	}
	native, filter, err := EncodeUploadAccept(UploadAcceptConfig{Native: true})
	if err != nil || native.Object.Fields["filter"].Kind != "string" || filter != nil {
		t.Fatal("native filter was encoded as an expression")
	}
	if _, err := EncodeUpload(&UploadConfig{Accept: option.Some(".txt"), AcceptConfig: &policy}); err == nil {
		t.Fatal("Provider accepted two Accept declarations")
	}
	if _, _, err := EncodeUploadAccept(UploadAcceptConfig{Native: true, Filter: expr.Literal(true)}); err == nil {
		t.Fatal("native and expression filters were combined")
	}
}

func TestUploadDefaultsPreserveEmptyAcceptProgressAndReplace(t *testing.T) {
	var progress value.Value
	if err := json.Unmarshal([]byte(`{"kind":"object","object":{"fields":{}}}`), &progress); err != nil {
		t.Fatal(err)
	}
	wire, err := EncodeUpload(&UploadConfig{Config: semantic.Config{Class: "u"}, Accept: option.Some(""), Progress: progress})
	if err != nil {
		t.Fatal(err)
	}
	if wire.Accept == nil || wire.Accept.Kind != "string" || string(wire.Accept.Scalar) != `""` || wire.Progress == nil || wire.Progress.Kind != "object" {
		t.Fatalf("presence lost: %+v", wire)
	}
	decoded, err := DecodeUpload(wire)
	if err != nil || !decoded.Accept.IsSet() || decoded.Accept.Or("missing") != "" || decoded.Progress.Kind() != "object" {
		t.Fatalf("decode changed defaults: %+v %v", decoded, err)
	}
	parent := protocol.ConfigResolved{Upload: wire}
	resolved, err := resolveSettings(protocol.ConfigSpec{Upload: &protocol.UploadDefaults{Semantic: protocol.SemanticDefaults{Style: map[string]string{}, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}}}, &parent)
	if err != nil {
		t.Fatal(err)
	}
	if resolved.Upload == nil || resolved.Upload.Accept != nil || resolved.Upload.Progress != nil {
		t.Fatal("empty local defaults inherited replaced fields")
	}
}
