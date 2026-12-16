package selectbox_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"math"
	"reflect"
	"testing"
)

func TestRefIdentifiesNativeInputAndRoot(t *testing.T) {
	r := selectbox.NewRef("choice:城市")
	if r.ID() != "choice:城市" || r.InputID() != r.ID() || r.RootID() != "choice:城市-root" {
		t.Fatalf("incorrect native identities: %#v, %q", r, r.RootID())
	}
	var zero selectbox.Ref
	if zero.ID() != "" || zero.InputID() != "" || zero.RootID() != "" {
		t.Fatal("zero Ref manufactured an element identity")
	}
}

func TestRefCommandsPreserveNativeArguments(t *testing.T) {
	r := selectbox.NewRef("choice")
	for _, tc := range []struct {
		name   string
		action event.Action
		data   string
	}{
		{"focus absent options", r.Focus(), `{"action":"focus"}`},
		{"focus false", r.Focus(selectbox.FocusOptions{}), `{"action":"focus","focus":{"preventScroll":false}}`},
		{"focus true", r.Focus(selectbox.FocusOptions{PreventScroll: true}), `{"action":"focus","focus":{"preventScroll":true}}`},
		{"focus visible true", r.Focus(selectbox.FocusOptions{FocusVisible: option.Some(true)}), `{"action":"focus","focus":{"preventScroll":false,"focusVisible":true}}`},
		{"focus visible false", r.Focus(selectbox.FocusOptions{FocusVisible: option.Some(false)}), `{"action":"focus","focus":{"preventScroll":false,"focusVisible":false}}`},
		{"blur", r.Blur(), `{"action":"blur"}`},
		{"scroll undefined", r.ScrollTo(), `{"action":"scroll"}`},
		{"scroll null", r.ScrollTo(nil), `{"action":"scroll","scroll":null}`},
		{"empty position", r.ScrollTo(selectbox.ScrollConfig{}), `{"action":"scroll","scroll":{}}`},
		// OptionList interprets numbers as indices; keep the argument as a
		// number so the client follows that path instead of a pixel position.
		{"numeric index", r.ScrollTo(3), `{"action":"scroll","scroll":3}`},
		{"fractional numeric index", r.ScrollTo(-0.5), `{"action":"scroll","scroll":-0.5}`},
		{"float32", r.ScrollTo(float32(0.1)), `{"action":"scroll","scroll":0.1}`},
		{"index zero", r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(0.0)}), `{"action":"scroll","scroll":{"index":0}}`},
		{"index negative fractional", r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(-1.5), Align: selectbox.ScrollAuto, Offset: option.Some(0.0)}), `{"action":"scroll","scroll":{"index":-1.5,"align":"auto","offset":0}}`},
		{"string key", r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any]("0"), Align: selectbox.ScrollTop, Offset: option.Some(-0.25)}), `{"action":"scroll","scroll":{"key":"0","align":"top","offset":-0.25}}`},
		{"numeric key", r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](0), Align: selectbox.ScrollBottom}), `{"action":"scroll","scroll":{"key":0,"align":"bottom"}}`},
		{"empty string key", r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any]("")}), `{"action":"scroll","scroll":{"key":""}}`},
		{"fractional key", r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](-1.25)}), `{"action":"scroll","scroll":{"key":-1.25}}`},
		{"safe key boundary", r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](int64(9007199254740991))}), `{"action":"scroll","scroll":{"key":9007199254740991}}`},
		{"top zero", r.ScrollTo(selectbox.ScrollConfig{Top: option.Some(0.0)}), `{"action":"scroll","scroll":{"top":0}}`},
		{"left only", r.ScrollTo(selectbox.ScrollConfig{Left: option.Some(-2.5)}), `{"action":"scroll","scroll":{"left":-2.5}}`},
		{"two positions", r.ScrollTo(selectbox.ScrollConfig{Top: option.Some(123.03125), Left: option.Some(0.0)}), `{"action":"scroll","scroll":{"top":123.03125,"left":0}}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			raw, err := tc.action.JSON(t.Context())
			if err != nil {
				t.Fatal(err)
			}
			var actual, expected any
			if err := json.Unmarshal(raw, &actual); err != nil {
				t.Fatal(err)
			}
			if err := json.Unmarshal([]byte(`{"type":"select.control","target":"choice","data":`+tc.data+`}`), &expected); err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(actual, expected) {
				t.Fatalf("command %s, want data %s", raw, tc.data)
			}
		})
	}
}

func TestRefRejectsInvalidArguments(t *testing.T) {
	r := selectbox.NewRef("choice")
	var zero selectbox.Ref
	for name, action := range map[string]event.Action{
		"null focusVisible":              r.Focus(selectbox.FocusOptions{FocusVisible: option.Null[bool]()}),
		"zero focus":                     zero.Focus(),
		"zero blur":                      zero.Blur(),
		"zero scroll":                    zero.ScrollTo(),
		"empty ref":                      selectbox.NewRef("").Focus(),
		"multiple focus options":         r.Focus(selectbox.FocusOptions{}, selectbox.FocusOptions{}),
		"multiple scroll arguments":      r.ScrollTo(1, 2),
		"string argument":                r.ScrollTo("1"),
		"boolean argument":               r.ScrollTo(true),
		"raw map":                        r.ScrollTo(map[string]any{"index": 1}),
		"config pointer":                 r.ScrollTo(&selectbox.ScrollConfig{}),
		"typed nil":                      r.ScrollTo((*selectbox.ScrollConfig)(nil)),
		"nan index argument":             r.ScrollTo(math.NaN()),
		"infinite index argument":        r.ScrollTo(math.Inf(1)),
		"unsafe signed index argument":   r.ScrollTo(int64(9007199254740992)),
		"unsafe unsigned index argument": r.ScrollTo(uint64(9007199254740992)),
		"null index":                     r.ScrollTo(selectbox.ScrollConfig{Index: option.Null[float64]()}),
		"null key":                       r.ScrollTo(selectbox.ScrollConfig{Key: option.Null[any]()}),
		"nil key":                        r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](nil)}),
		"boolean key":                    r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](true)}),
		"object key":                     r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](map[string]int{"x": 1})}),
		"nan key":                        r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](math.NaN())}),
		"infinite key":                   r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](math.Inf(-1))}),
		"unsafe key":                     r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any](uint64(9007199254740992))}),
		"both index and key":             r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(0.0), Key: option.Some[any]("a")}),
		"index and position":             r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(0.0), Top: option.Some(0.0)}),
		"key and position":               r.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any]("a"), Left: option.Some(0.0)}),
		"align without target":           r.ScrollTo(selectbox.ScrollConfig{Align: selectbox.ScrollTop}),
		"offset without target":          r.ScrollTo(selectbox.ScrollConfig{Offset: option.Some(0.0)}),
		"position with align":            r.ScrollTo(selectbox.ScrollConfig{Top: option.Some(0.0), Align: selectbox.ScrollAuto}),
		"invalid align":                  r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(0.0), Align: "middle"}),
		"null offset":                    r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(0.0), Offset: option.Null[float64]()}),
		"null top":                       r.ScrollTo(selectbox.ScrollConfig{Top: option.Null[float64]()}),
		"null left":                      r.ScrollTo(selectbox.ScrollConfig{Left: option.Null[float64]()}),
		"nan index":                      r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(math.NaN())}),
		"unsafe index":                   r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(9007199254740992.0)}),
		"infinite offset":                r.ScrollTo(selectbox.ScrollConfig{Index: option.Some(0.0), Offset: option.Some(math.Inf(1))}),
		"infinite top":                   r.ScrollTo(selectbox.ScrollConfig{Top: option.Some(math.Inf(-1))}),
		"nan left":                       r.ScrollTo(selectbox.ScrollConfig{Left: option.Some(math.NaN())}),
	} {
		t.Run(name, func(t *testing.T) {
			if raw, err := action.JSON(t.Context()); err == nil {
				t.Fatalf("invalid Ref action accepted: %s", raw)
			}
		})
	}
}

func TestRefActionSnapshotsArguments(t *testing.T) {
	r := selectbox.NewRef("choice")
	options := selectbox.FocusOptions{PreventScroll: true}
	focus := r.Focus(options)
	options.PreventScroll = false
	config := selectbox.ScrollConfig{Key: option.Some[any]("before"), Offset: option.Some(0.0)}
	scroll := r.ScrollTo(config)
	config.Key = option.Some[any]("after")
	for _, tc := range []struct {
		action event.Action
		field  string
		want   string
	}{{focus, "focus", `{"preventScroll":true}`}, {scroll, "scroll", `{"key":"before","offset":0}`}} {
		raw, err := tc.action.JSON(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		var command struct {
			Data map[string]json.RawMessage `json:"data"`
		}
		if err := json.Unmarshal(raw, &command); err != nil {
			t.Fatal(err)
		}
		var actual, expected any
		if err := json.Unmarshal(command.Data[tc.field], &actual); err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal([]byte(tc.want), &expected); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(actual, expected) {
			t.Fatalf("action retained mutable argument: %s", raw)
		}
	}
}

func TestRendererRefreshUsesTheExistingSelectControlChannel(t *testing.T) {
	renderer, err := selectbox.NewRenderer("/select/refresh", selectbox.Props[*string]{Ref: selectbox.NewRef("refresh")}, selectbox.RendererConfig{Version: "source-v1"})
	if err != nil {
		t.Fatal(err)
	}
	raw, err := renderer.Refresh().JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	var command struct {
		Type, Target string
		Data         map[string]json.RawMessage
	}
	if err = json.Unmarshal(raw, &command); err != nil {
		t.Fatal(err)
	}
	if command.Type != "select.control" || command.Target != "refresh" || len(command.Data) != 1 || string(command.Data["action"]) != `"refresh"` {
		t.Fatal(string(raw))
	}
}
