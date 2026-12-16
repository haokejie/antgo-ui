package jsjson

import (
	"math"
	"slices"
	"strings"
	"testing"

	"github.com/dop251/goja"
)

func jsonCodeUnits(t *testing.T, v goja.Value) []uint16 {
	t.Helper()
	text, ok := v.(goja.String)
	if !ok {
		t.Fatalf("expected native JS string, got %T", v)
	}
	units := make([]uint16, text.Length())
	for i := range units {
		units[i] = text.CharAt(i)
	}
	return units
}

func stringifyJSON(t *testing.T, vm *goja.Runtime, v goja.Value) string {
	t.Helper()
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		t.Fatal("native JSON.stringify unavailable")
	}
	encoded, err := stringify(goja.Undefined(), v)
	if err != nil {
		t.Fatal(err)
	}
	return encoded.String()
}

func TestJSONStringsPreserveUTF16ThroughNativeStringify(t *testing.T) {
	for _, tc := range []struct {
		name, raw string
		units     []uint16
		encoded   string
	}{
		{"lone-high", `"\ud800"`, []uint16{0xd800}, `"\ud800"`},
		{"lone-low", `"\udc00"`, []uint16{0xdc00}, `"\udc00"`},
		{"replacement", `"\ufffd"`, []uint16{0xfffd}, `"�"`},
		{"literal-replacement", `"�"`, []uint16{0xfffd}, `"�"`},
		{"paired", `"\ud83d\ude00"`, []uint16{0xd83d, 0xde00}, `"😀"`},
		{"supplementary", `"😀"`, []uint16{0xd83d, 0xde00}, `"😀"`},
		{"mixed", `"\ud800�😀\udc00"`, []uint16{0xd800, 0xfffd, 0xd83d, 0xde00, 0xdc00}, `"\ud800�😀\udc00"`},
		{"escapes", `"\"\\\/\b\f\n\r\t\u0000\u0041"`, []uint16{'"', '\\', '/', '\b', '\f', '\n', '\r', '\t', 0, 'A'}, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			vm := goja.New()
			v, err := Decode(vm, []byte(tc.raw))
			if err != nil {
				t.Fatal(err)
			}
			if got := jsonCodeUnits(t, v); !slices.Equal(got, tc.units) {
				t.Fatalf("input changed UTF16: %x want %x", got, tc.units)
			}
			encoded := stringifyJSON(t, vm, v)
			if tc.encoded != "" && encoded != tc.encoded {
				t.Fatalf("native stringify changed UTF16: %s want %s", encoded, tc.encoded)
			}
			again, err := Decode(vm, []byte(encoded))
			if err != nil || !slices.Equal(jsonCodeUnits(t, again), tc.units) {
				t.Fatal("JSON output roundtrip lost code units", encoded, err)
			}
		})
	}
}

func TestJSONObjectPropertiesRemainNativeOwnData(t *testing.T) {
	vm := goja.New()
	raw := `{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"dup":1,"dup":2,"\ud800":"high","\ufffd":"replacement","😀":1,"\ud83d\ude00":2,"nested":[{"label":"\udc00"}],"9":"nine","2":"two"}`
	v, err := Decode(vm, []byte(raw))
	if err != nil {
		t.Fatal(err)
	}
	if err = vm.Set("input", v); err != nil {
		t.Fatal(err)
	}
	// This is a fixed assertion program, not caller-supplied JavaScript.
	checks, err := vm.RunString(`
    const own = Object.getOwnPropertyDescriptor(input, '__proto__');
    Object.getPrototypeOf(input) === Object.prototype &&
    Object.getPrototypeOf(input.nested) === Array.prototype &&
    Object.getPrototypeOf(input.nested[0]) === Object.prototype &&
    Array.isArray(input.nested) && !Object.prototype.polluted &&
    own.writable && own.configurable && own.enumerable && own.value.polluted === true &&
    Object.hasOwn(input, 'constructor') && input.constructor.prototype.polluted === true &&
    input.dup === 2 && input['\ud800'] === 'high' && input['\ufffd'] === 'replacement' &&
    input['😀'] === 2 &&
    JSON.stringify(Object.keys(input)) === JSON.stringify(['2','9','__proto__','constructor','dup','\ud800','�','😀','nested'])
  `)
	if err != nil || !checks.ToBoolean() {
		t.Fatal("JSON properties changed JS data semantics", checks, err)
	}
	encoded := stringifyJSON(t, vm, v)
	if !strings.Contains(encoded, `"\ud800":"high"`) || !strings.Contains(encoded, `"label":"\udc00"`) || !strings.Contains(encoded, `"dup":2`) {
		t.Fatal("object/array stringify lost exact data", encoded)
	}
}

func TestJSONNumbersFollowECMAScriptNumberSemantics(t *testing.T) {
	for _, tc := range []struct {
		raw, encoded string
		want         float64
		negativeZero bool
	}{
		{"0", "0", 0, false},
		{"-0", "0", 0, true},
		{"-0.0", "0", 0, true},
		{"9007199254740993", "9007199254740992", 9007199254740992, false},
		{"1.25e2", "125", 125, false},
		{"1e400", "null", math.Inf(1), false},
		{"-1e400", "null", math.Inf(-1), false},
		{"1e-400", "0", 0, false},
		{"-1e-400", "0", 0, true},
	} {
		t.Run(tc.raw, func(t *testing.T) {
			vm := goja.New()
			v, err := Decode(vm, []byte(tc.raw))
			if err != nil {
				t.Fatal(err)
			}
			got := v.ToFloat()
			if got != tc.want || got == 0 && math.Signbit(got) != tc.negativeZero {
				t.Fatalf("JSON Number changed: %g, negative=%v", got, math.Signbit(got))
			}
			if encoded := stringifyJSON(t, vm, v); encoded != tc.encoded {
				t.Fatal(encoded, tc.encoded)
			}
		})
	}
	vm := goja.New()
	v, err := Decode(vm, []byte(` [ null, true, false, 1, "x" ] `))
	if err != nil || stringifyJSON(t, vm, v) != `[null,true,false,1,"x"]` {
		t.Fatal(v, err)
	}
}

func TestJSONDecoderRejectsEverythingOutsideJSONData(t *testing.T) {
	for _, raw := range []string{"", " ", "undefined", "NaN", "Infinity", "'x'", "01", "true false", "{};throw Error('input executed')", "//comment\n{}", "[1,]", `{"x":1,}`, `"unterminated`, `"\u123"`} {
		if _, err := Decode(goja.New(), []byte(raw)); err == nil {
			t.Fatalf("non-JSON input accepted: %q", raw)
		}
	}
}
