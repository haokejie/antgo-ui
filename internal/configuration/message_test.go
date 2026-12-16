package configuration

import (
	"testing"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

func TestMessageDefaultsReplaceWholeObject(t *testing.T) {
	parent, err := resolveSettings(protocol.ConfigSpec{Message: semanticstyles.Encode(&MessageConfig{Class: "parent", ClassNames: semantic.ClassNames{"title": "parent-title"}})}, nil)
	if err != nil {
		t.Fatal(err)
	}
	inherited, err := resolveSettings(protocol.ConfigSpec{}, &parent)
	if err != nil || inherited.Message == nil || inherited.Message.Class != "parent" {
		t.Fatalf("message defaults did not inherit: %+v, %v", inherited.Message, err)
	}
	child, err := resolveSettings(protocol.ConfigSpec{Message: semanticstyles.Encode(&MessageConfig{})}, &parent)
	if err != nil {
		t.Fatal(err)
	}
	if child.Message == nil || child.Message.Class != "" || len(child.Message.ClassNames) != 0 {
		t.Fatal("explicit empty Message defaults retained inherited fields")
	}
}

func TestMessageDefaultsHaveSixSemanticParts(t *testing.T) {
	for _, part := range MessageSemanticParts() {
		_, err := resolveSettings(protocol.ConfigSpec{Message: semanticstyles.Encode(&MessageConfig{ClassNames: semantic.ClassNames{part: "valid"}})}, nil)
		if err != nil {
			t.Fatalf("Message %s: %v", part, err)
		}
	}
	_, err := resolveSettings(protocol.ConfigSpec{Message: semanticstyles.Encode(&MessageConfig{ClassNames: semantic.ClassNames{"description": "invalid"}})}, nil)
	if err == nil {
		t.Fatal("Message accepted a Notification-only semantic part")
	}
}
