package selectbox_test

import (
	"bytes"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func tokenSeparatorTree(t *testing.T, expression expr.Expression) any {
	t.Helper()
	raw, err := expression.JSON(false)
	if err != nil {
		t.Fatal(err)
	}
	var tree any
	if err = json.Unmarshal(raw, &tree); err != nil {
		t.Fatal(err)
	}
	return tree
}

func TestTokenSeparatorsLegacyWirePreservesItemsAndNewSnapshot(t *testing.T) {
	separators := []string{"", ",", ",", "\r\n", "😀", " "}
	node := selectbox.New(selectbox.Props[[]string]{
		ID: "tokens-snapshot", Mode: selectbox.Tags, TokenSeparators: separators,
	})
	separators[0] = "mutated"
	separators[1] = "!"
	for i := 0; i < 2; i++ {
		_, body, err := renderSelect(t, node)
		if err != nil {
			t.Fatal(err)
		}
		wire := selectConfig(t, body)
		want := []any{"", ",", ",", "\r\n", "😀", " "}
		if !reflect.DeepEqual(wire["tokenSeparators"], want) || wire["tokenSeparatorExpr"] != nil {
			t.Fatalf("legacy items changed or gained an expression: %#v", wire)
		}
	}
}

func TestTokenSeparatorsUnspecifiedAndEmptyLegacyRemainCompatible(t *testing.T) {
	for _, tc := range []struct {
		name string
		raw  any
	}{
		{"unset", nil},
		{"typed-nil-slice", []string(nil)},
		{"empty-slice", []string{}},
		{"unset-expression", expr.Expression{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{
				ID: "tokens-empty", Mode: selectbox.Tags, TokenSeparators: tc.raw,
			}))
			if err != nil {
				t.Fatal(err)
			}
			wire := selectConfig(t, body)
			if !reflect.DeepEqual(wire["tokenSeparators"], []any{}) || wire["tokenSeparatorExpr"] != nil {
				t.Fatalf("unspecified declaration changed the legacy wire: %#v", wire)
			}
		})
	}
}

func TestTokenSeparatorsExpressionHasOneValueScopedWireTree(t *testing.T) {
	for _, tc := range []struct {
		name       string
		expression expr.Expression
	}{
		{"split", expr.Call("split", expr.Value(), expr.Literal(","))},
		{"scoped-map", expr.Map(expr.Call("split", expr.Value(), expr.Literal(",")), expr.Trim(expr.Item()))},
		{"empty-result", expr.Array()},
		{"retains-empty-and-duplicates", expr.Array(expr.Literal(""), expr.Literal("a"), expr.Literal("a"))},
		{"non-array-is-a-runtime-no-split", expr.Literal(false)},
		{"value-is-not-normalize-scope", expr.Value()},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{
				ID: "tokens-expression", Mode: selectbox.Tags, TokenSeparators: tc.expression,
			}))
			if err != nil {
				t.Fatal(err)
			}
			wire := selectConfig(t, body)
			if !reflect.DeepEqual(wire["tokenSeparatorExpr"], tokenSeparatorTree(t, tc.expression)) {
				t.Fatalf("token expression was omitted or altered: %#v", wire)
			}
			if !reflect.DeepEqual(wire["tokenSeparators"], []any{}) || wire["filterExpr"] != nil || wire["filterSort"] != nil {
				t.Fatalf("expression leaked into another rule or legacy separators: %#v", wire)
			}
		})
	}
}

func TestTokenSeparatorsSSRDoesNotExecuteTheInputExpression(t *testing.T) {
	// join requires an array. With an actual input string it throws at runtime;
	// SSR must only encode the rule and must not invent an input invocation.
	expression := expr.Call("join", expr.Value(), expr.Literal(","))
	_, body, err := renderSelect(t, selectbox.New(selectbox.Props[[]string]{
		ID: "tokens-no-ssr-call", Mode: selectbox.Tags,
		SearchValue: option.Some("a,b"), DefaultValue: option.Some([]string{"kept"}),
		TokenSeparators: expression,
	}))
	if err != nil {
		t.Fatal(err)
	}
	wire := selectConfig(t, body)
	if !reflect.DeepEqual(wire["value"], []any{"kept"}) || wire["searchValue"] != "a,b" || !reflect.DeepEqual(wire["tokenSeparatorExpr"], tokenSeparatorTree(t, expression)) {
		t.Fatal("SSR executed the input splitter or lost the declaration", wire)
	}
}

func TestTokenSeparatorsInvalidDeclarationsFailAtSSRWithoutExecutingFunctions(t *testing.T) {
	called := false
	callback := func(string) []string {
		called = true
		return []string{"never"}
	}
	expression := expr.Call("split", expr.Value(), expr.Literal(","))
	for _, tc := range []struct {
		name string
		raw  any
	}{
		{"function", callback},
		{"nil-function", (func(string) []string)(nil)},
		{"expression-pointer", &expression},
		{"nil-expression-pointer", (*expr.Expression)(nil)},
		{"string", ","},
		{"bool", false},
		{"json-like-array", []any{","}},
		{"json-like-object", map[string]any{"op": "value"}},
		{"previous", expr.Previous()},
		{"values", expr.Values()},
		{"root-item", expr.Item()},
		{"root-index", expr.Index()},
		{"root-accumulator", expr.Accumulator()},
		{"count-only-graphemes", expr.Graphemes(expr.Value())},
		{"bad-arity", expr.Call("split", expr.Value())},
		{"unknown-operation", expr.Call("tokenize", expr.Value())},
		{"invalid-literal", expr.Literal(callback)},
		{"unset-argument", expr.Call("split", expr.Expression{}, expr.Literal(","))},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// New snapshots the declaration; errors belong to the render result.
			node := selectbox.New(selectbox.Props[[]string]{
				ID: "tokens-invalid", Mode: selectbox.Tags, TokenSeparators: tc.raw,
			})
			if _, _, err := renderSelect(t, node); err == nil || !strings.Contains(err.Error(), "tokenSeparators") {
				t.Fatalf("invalid token declaration did not propagate its render error: %v", err)
			}
		})
	}
	if called {
		t.Fatal("a Go function ran while normalizing tokenSeparators")
	}
}

func TestTokenSeparatorsExpressionUsesTheExistingSelectResource(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Nonce: "tokens-expression-nonce"}, selectbox.New(selectbox.Props[[]string]{
		ID: "tokens-resources", Mode: selectbox.Tags,
		TokenSeparators: expr.Call("split", expr.Value(), expr.Literal(",")),
	}))
	if err != nil {
		t.Fatal(err)
	}
	var scripts bytes.Buffer
	if err = page.Scripts().Render(t.Context(), &scripts); err != nil {
		t.Fatal(err)
	}
	// Use the public emitted PageConfig, rather than infer resource names from
	// declarations or require an additional evaluator bundle for this rule.
	text := scripts.String()
	match := regexp.MustCompile(`(?s)<script[^>]*id="antgo-config"[^>]*>(.*?)</script>`).FindStringSubmatch(text)
	if len(match) != 2 {
		t.Fatal("missing public PageConfig")
	}
	var cfg struct {
		Resources []string `json:"resources"`
	}
	if err = json.Unmarshal([]byte(match[1]), &cfg); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(cfg.Resources, []string{"base", "empty", "selectbox"}) {
		t.Fatal("token rule changed the Select resource contract", cfg.Resources)
	}
	if !strings.Contains(text, `nonce="tokens-expression-nonce"`) {
		t.Fatal("Select resources lost the supplied nonce")
	}
}
