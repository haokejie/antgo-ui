package container_test

import (
	"github.com/haokejie/antgo-ui/container"
	"testing"
)

func TestExplicitContainersRetainIdentity(t *testing.T) {
	if (container.Ref{}).IsSet() {
		t.Fatal("zero value must inherit")
	}
	for _, ref := range []container.Ref{container.Window(), container.None(), container.Element("数字:scroll")} {
		if !ref.IsSet() || ref.Validate() != nil {
			t.Fatal(ref)
		}
	}
	if container.Window().Kind() != "window" || container.None().Kind() != "null" || container.Element("scroll").ID() != "scroll" {
		t.Fatal("container identity lost")
	}
	if container.Element("").Validate() == nil || container.Element("bad id").Validate() == nil {
		t.Fatal("invalid ID accepted")
	}
}

func TestFrameDocumentIdentity(t *testing.T) {
	target := container.FrameDocument("preview")
	if target.Validate() != nil || target.ID() != "preview" || target.Kind() != "frame-document" {
		t.Fatal(target)
	}
	for _, id := range []string{"", "bad id"} {
		if container.FrameDocument(id).Validate() == nil {
			t.Fatalf("invalid frame id %q", id)
		}
	}
}
