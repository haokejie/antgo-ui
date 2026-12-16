package render_test

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"testing"
)

func TestContentIdentityNamespaceKeepsRealRegionOwnership(t *testing.T) {
	scope := render.NewScope()
	outer := render.WithRegion(render.WithFragment(t.Context(), "response"), "real-region")
	before := scope.Identity(outer, "", "element", key.Value{})
	source := render.WithIDNamespace(outer, "holder-content-body")
	first := scope.Identity(source, "", "element", key.Value{})
	second := scope.Identity(render.WithIDNamespace(outer, "holder-content-body"), "", "element", key.Value{})
	if first != second || first == before || render.RegionID(source) != "real-region" || render.FragmentID(source) != "response" {
		t.Fatal("source identity depends on outer order or changes ownership")
	}
	owner := &struct{}{}
	if err := scope.RegisterModel(source, owner, protocol.Model{Name: "draft", Codec: protocol.Codec{Kind: "boolean"}, Initial: []byte("true")}); err != nil {
		t.Fatal(err)
	}
	if len(scope.RegionModels("real-region")) != 1 || len(scope.RegionModels("holder-content-body")) != 0 {
		t.Fatal("identity-only namespace manufactured a model Region")
	}
	nested := scope.Identity(render.WithRegion(source, "nested"), "", "element", key.Value{})
	expected := scope.Identity(render.WithRegion(outer, "nested"), "", "element", key.Value{})
	if nested != expected {
		t.Fatal("a real nested Region retained the content identity namespace")
	}
	forwarded := scope.Identity(render.WithIdentityFrom(source, outer), "", "element", key.Value{})
	if forwarded == first || forwarded == before {
		t.Fatal("presentation context replaced the callsite identity")
	}
}
