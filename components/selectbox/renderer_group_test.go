package selectbox

import (
	"context"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"reflect"
	"strconv"
	"strings"
	"testing"
)

func TestRendererOptionGroupMetadataPreservesNativeLeafAndRawData(t *testing.T) {
	for _, fields := range []FieldNames{{}, {Value: "id", Label: "text", Options: "items", GroupLabel: "heading"}} {
		t.Run(fields.Value, func(t *testing.T) {
			resolved, err := fields.resolved()
			if err != nil {
				t.Fatal(err)
			}
			type observation struct {
				Value       string
				Index       int
				GroupOption bool
			}
			var observed []observation
			r, err := NewRenderer("/select/group-metadata", Props[*string]{
				Ref: NewRef("group-metadata"), FieldNames: fields,
				Options: []Option{
					{Data: map[string]any{resolved.Value: "top", resolved.Label: "Top", "groupOption": true}},
					{Label: content.Text("Group"), Options: []Option{
						{Data: map[string]any{resolved.Value: "raw-child", resolved.Label: "Raw child", resolved.Options: map[string]any{"business": true}, "groupOption": false}},
						{Value: "typed-child", Label: content.Text("Typed child"), Options: []Option{{Value: "grandchild", Label: content.Text("Undisplayed grandchild")}}},
					}},
					{Data: map[string]any{resolved.GroupLabel: "Empty group", resolved.Options: []any{}}},
					{Data: map[string]any{resolved.GroupLabel: "Null group", resolved.Options: nil, resolved.Value: "null-group"}},
					{Value: "last", Label: content.Text("Last")},
				},
			}, RendererConfig{Version: "v1", Option: func(_ context.Context, info OptionRenderInfo) (content.Node, error) {
				var v string
				if err := info.Value.Decode(&v); err != nil {
					t.Fatal(err)
				}
				observed = append(observed, observation{v, info.Index, info.GroupOption})
				business, own, err := info.Option.Lookup("groupOption")
				if err != nil {
					t.Fatal(err)
				}
				switch v {
				case "top", "raw-child":
					var raw bool
					if !own || business.Decode(&raw) != nil || raw != (v == "top") {
						t.Fatal("flatten metadata overwrote raw business groupOption", v, own, business)
					}
				default:
					if own {
						t.Fatal("flatten metadata leaked into the raw option", v)
					}
				}
				if v == "raw-child" || v == "typed-child" {
					children, own, err := info.Option.Lookup(resolved.Options)
					if err != nil || !own {
						t.Fatal("a grouped leaf lost its raw options metadata", v, own, err)
					}
					if v == "raw-child" {
						raw, err := children.JSON()
						if err != nil || string(raw) != `{"business":true}` {
							t.Fatal("raw child options changed", string(raw), err)
						}
					} else if length, err := children.Len(); err != nil || length != 1 {
						t.Fatal("typed child options changed", length, err)
					}
				}
				return info.DefaultLabel, nil
			}})
			if err != nil {
				t.Fatal(err)
			}
			if len(observed) != 0 {
				t.Fatal("constructing the source executed option callbacks")
			}
			// Native flat indexes include every group header. A child remains a
			// selectable leaf even when it owns another mapped options property.
			request := rendererRequest{Version: "v1", Role: "window", Slots: []rendererSlot{
				{Key: "option:0:0", Kind: "option", Index: pointer(0), Path: []int{0}, Value: rendererValue(t, `"top"`), Omitted: []rendererSlot{}},
				{Key: "option:1:1", Kind: "option", Index: pointer(1), Path: []int{1}, Omitted: []rendererSlot{}},
				{Key: "option:1.0:2", Kind: "option", Index: pointer(2), Path: []int{1, 0}, Value: rendererValue(t, `"raw-child"`), Omitted: []rendererSlot{}},
				{Key: "option:1.1:3", Kind: "option", Index: pointer(3), Path: []int{1, 1}, Value: rendererValue(t, `"typed-child"`), Omitted: []rendererSlot{}},
				{Key: "option:2:4", Kind: "option", Index: pointer(4), Path: []int{2}, Omitted: []rendererSlot{}},
				{Key: "option:3:5", Kind: "option", Index: pointer(5), Path: []int{3}, Omitted: []rendererSlot{}},
				{Key: "option:4:6", Kind: "option", Index: pointer(6), Path: []int{4}, Value: rendererValue(t, `"last"`), Omitted: []rendererSlot{}},
			}}
			response := rendererHTTP(t, r, request)
			if response.Code != 200 {
				t.Fatal(response.Code, response.Body.String())
			}
			want := []observation{{"top", 0, false}, {"raw-child", 2, true}, {"typed-child", 3, true}, {"last", 6, false}}
			if !reflect.DeepEqual(observed, want) {
				t.Fatal("native flattened callback arguments changed", observed, want)
			}
			wire, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
			if err != nil || len(wire.Fragments) != 1 {
				t.Fatal(err, wire)
			}
			for _, label := range []string{"Top", "Group", "Raw child", "Typed child", "Empty group", "Null group", "Last"} {
				if !strings.Contains(wire.Fragments[0].Html, label) {
					t.Fatal("requested group/leaf content was not rendered", label)
				}
			}
		})
	}
}

func TestRendererOptionGroupMetadataSyntheticSearchTagsAreUngrouped(t *testing.T) {
	for _, fields := range []FieldNames{{}, {Value: "id", Label: "text", Options: "items", GroupLabel: "heading"}} {
		for _, captured := range []bool{false, true} {
			t.Run(fields.Value+"/captured="+strconv.FormatBool(captured), func(t *testing.T) {
				var options []Option
				if captured {
					options = []Option{{Label: content.Text("Captured group"), Options: []Option{{Value: "new", Label: content.Text("Captured label")}}}}
				}
				calls := 0
				r, err := NewRenderer("/select/group-tag", Props[[]string]{Ref: NewRef("group-tag"), Mode: Tags, FieldNames: fields, Options: options}, RendererConfig{Version: "v1", Option: func(_ context.Context, info OptionRenderInfo) (content.Node, error) {
					calls++
					if info.GroupOption || info.Index != 7 {
						t.Fatal("synthetic tag inherited grouped metadata", info)
					}
					if _, own, err := info.Option.Lookup("groupOption"); err != nil || own {
						t.Fatal("synthetic raw option contains flatten metadata", own, err)
					}
					if info.DefaultLabel.TextValue() != "new" {
						t.Fatal("synthetic tag reused a captured group label")
					}
					return info.DefaultLabel, nil
				}})
				if err != nil {
					t.Fatal(err)
				}
				response := rendererHTTP(t, r, rendererRequest{Version: "v1", Role: "window", Search: "new", Slots: []rendererSlot{{Key: "option:tag:7", Kind: "option", Index: pointer(7), Value: rendererValue(t, `"new"`), Label: rendererValue(t, `"new"`), Omitted: []rendererSlot{}}}})
				if response.Code != 200 || calls != 1 {
					t.Fatal(response.Code, calls, response.Body.String())
				}
			})
		}
	}
}
