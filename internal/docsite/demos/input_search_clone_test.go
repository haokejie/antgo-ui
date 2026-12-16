package demos

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestSearchCloneAuditPatchReplacesOriginalElementWithoutMutatingEarlierEndpoints(t *testing.T) {
	var initial search70Profile
	if err := json.Unmarshal([]byte(`{"customButton":{"kind":"antd","props":{"loading":{"delay":150},"className":"own"},"children":["Original"]}}`), &initial); err != nil {
		t.Fatal(err)
	}
	before := append([]byte(nil), initial.CustomButton...)
	next, err := search71Patch(initial, json.RawMessage(`{"customButton":{"kind":"native","props":{},"children":["Native"]}}`))
	if err != nil {
		t.Fatal(err)
	}
	retained := append([]byte(nil), next.CustomButton...)
	_, err = search71Patch(next, json.RawMessage(`{"customButton":{"kind":"antd","props":{"loading":false},"children":["Final"]}}`))
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(initial.CustomButton, before) || !bytes.Equal(next.CustomButton, retained) {
		t.Fatal("later patch changed an earlier endpoint's original element")
	}
	var element search71Element
	if err := json.Unmarshal(next.CustomButton, &element); err != nil {
		t.Fatal(err)
	}
	if element.Kind != "native" || len(element.Props) != 0 || len(element.Children) != 1 || element.Children[0] != "Native" {
		t.Fatalf("element object was merged instead of replaced: %+v", element)
	}
}
