package selecteval

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"strings"
	"sync"
	"testing"
)

func tree(t *testing.T, expression expr.Expression) *protocol.Expression {
	t.Helper()
	raw, err := expression.JSON(false)
	if err != nil {
		t.Fatal(err)
	}
	var result protocol.Expression
	if err = json.Unmarshal(raw, &result); err != nil {
		t.Fatal(err)
	}
	return &result
}

func field(object expr.Expression, name string) expr.Expression {
	return expr.Get(object, expr.Literal(name))
}

func input(name string) expr.Expression { return field(expr.Value(), name) }

func sameJSON(t *testing.T, actual json.RawMessage, expected string) {
	t.Helper()
	var a, b any
	if err := json.Unmarshal(actual, &a); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(expected), &b); err != nil {
		t.Fatal(err)
	}
	aa, _ := json.Marshal(a)
	bb, _ := json.Marshal(b)
	if string(aa) != string(bb) {
		t.Fatalf("actual %s\nexpected %s", aa, bb)
	}
}

func filter(t *testing.T, options, search string, enabled bool, props []string, predicate, sorter *protocol.Expression) json.RawMessage {
	t.Helper()
	result, err := filterRaw(context.Background(), json.RawMessage(options), search, enabled, props, predicate, sorter)
	if err != nil {
		t.Fatal(err)
	}
	return result
}

func TestGroupFirstFilteringAndDataPreservation(t *testing.T) {
	options := `[{"label":"Whole","data":{"owner":7},"options":[{"value":"a","label":"Alpha","content":"a-content","disabled":true},{"value":"b","label":"Beta","style":{},"styleKey":"0"}]},{"value":"z","label":"Zebra","data":{"__proto__":"literal"}}]`
	label := expr.Lower(field(input("option"), "label"))
	predicate := tree(t, expr.Call("includes", label, expr.Lower(input("inputValue"))))
	sameJSON(t, filter(t, options, "whole", true, nil, predicate, nil), `[{"label":"Whole","data":{"owner":7},"options":[{"value":"a","label":"Alpha","content":"a-content","disabled":true},{"value":"b","label":"Beta","style":{},"styleKey":"0"}]}]`)
	sameJSON(t, filter(t, options, "beta", true, nil, predicate, nil), `[{"label":"Whole","data":{"owner":7},"options":[{"value":"b","label":"Beta","style":{},"styleKey":"0"}]}]`)
	sameJSON(t, filter(t, options, "zebra", true, nil, predicate, nil), `[{"value":"z","label":"Zebra","data":{"__proto__":"literal"}}]`)
	sameJSON(t, filter(t, options, "no-match", false, nil, nil, nil), options)
	sameJSON(t, filter(t, options, "beta", true, []string{"value", "label"}, nil, nil), `[{"label":"Whole","data":{"owner":7},"options":[{"value":"b","label":"Beta","style":{},"styleKey":"0"}]}]`)
}

func TestSharedJSSemanticsRemainInsideTheVM(t *testing.T) {
	options := `[{"value":"keep","label":"😀","data":{"nil":null,"__proto__":4}},{"value":"drop","label":"A","data":{}}]`
	option := input("option")
	data := field(option, "data")
	label := field(option, "label")
	checks := []struct {
		name string
		expr expr.Expression
		want string
	}{
		{"own undefined differs from null", expr.Call("equal", field(data, "nil"), expr.Literal(nil)), `[{"value":"keep","label":"😀","data":{"nil":null,"__proto__":4}}]`},
		{"missing property is undefined", expr.Call("equal", field(data, "missing"), expr.Undefined()), options},
		{"native injected props retains reference identity", expr.Call("equal", field(option, "props"), option), options},
		{"separate literal objects have separate identities", expr.Call("equal", expr.Literal(map[string]any{}), expr.Literal(map[string]any{})), `[]`},
		{"own proto is ordinary data", expr.Call("equal", field(data, "__proto__"), expr.Literal(4)), `[{"value":"keep","label":"😀","data":{"nil":null,"__proto__":4}}]`},
		{"UTF16 astral length", expr.Call("equal", expr.Call("length", label), expr.Literal(2)), `[{"value":"keep","label":"😀","data":{"nil":null,"__proto__":4}}]`},
		{"UTF16 isolated surrogate survives intermediate slice", expr.Call("equal", expr.Call("codepoint", expr.Call("slice", label, expr.Literal(0), expr.Literal(1))), expr.Literal(55357)), `[{"value":"keep","label":"😀","data":{"nil":null,"__proto__":4}}]`},
		{"NaN remains false rather than null", expr.Call("divide", expr.Literal(0), expr.Literal(0)), `[]`},
		{"negative zero is false", expr.Call("multiply", expr.Literal(0), expr.Literal(-1)), `[]`},
		{"infinity is true", expr.Call("divide", expr.Literal(1), expr.Literal(0)), options},
		{"empty array is true", expr.Array(), options},
		{"short circuit excludes invalid branch", expr.If(expr.Literal(true), expr.Literal(true), expr.Call("subtract", expr.Literal("bad"), expr.Literal(1))), options},
		{"array coercion uses JS join", expr.Call("equal", expr.String(expr.Array(expr.Literal(nil), expr.Undefined(), expr.Array(expr.Literal(2), expr.Literal(3)))), expr.Literal(",,2,3")), options},
	}
	for _, check := range checks {
		t.Run(check.name, func(t *testing.T) {
			sameJSON(t, filter(t, options, "present", true, nil, tree(t, check.expr), nil), check.want)
		})
	}
}

func TestSortingUsesSearchAndStableRecursiveOrder(t *testing.T) {
	options := `[{"label":"Group","data":{"rank":2},"options":[{"value":"b","data":{"rank":2}},{"value":"a","data":{"rank":1}},{"value":"same","data":{"rank":1}}]},{"value":"last","data":{"rank":3}},{"value":"first","data":{"rank":0}}]`
	rank := func(name string) expr.Expression { return field(field(input(name), "data"), "rank") }
	compare := expr.Call("subtract", rank("optionA"), rank("optionB"))
	bySearch := tree(t, expr.If(expr.Call("equal", input("searchValue"), expr.Literal("reverse")), expr.Call("multiply", compare, expr.Literal(-1)), compare))
	sameJSON(t, filter(t, options, "", false, nil, nil, bySearch), `[{"value":"first","data":{"rank":0}},{"label":"Group","data":{"rank":2},"options":[{"value":"a","data":{"rank":1}},{"value":"same","data":{"rank":1}},{"value":"b","data":{"rank":2}}]},{"value":"last","data":{"rank":3}}]`)
	sameJSON(t, filter(t, options, "reverse", false, nil, nil, bySearch), `[{"value":"last","data":{"rank":3}},{"label":"Group","data":{"rank":2},"options":[{"value":"b","data":{"rank":2}},{"value":"a","data":{"rank":1}},{"value":"same","data":{"rank":1}}]},{"value":"first","data":{"rank":0}}]`)
	for _, comparator := range []expr.Expression{expr.Call("divide", expr.Literal(0), expr.Literal(0)), expr.Call("multiply", expr.Literal(0), expr.Literal(-1))} {
		sameJSON(t, filter(t, options, "", false, nil, nil, tree(t, comparator)), options)
	}
}

func TestSearchValidationErrorsAndBudgets(t *testing.T) {
	options := json.RawMessage(`[{"value":"a"},{"value":"b"}]`)
	badType := tree(t, expr.Call("subtract", expr.Literal("bad"), expr.Literal(1)))
	if _, err := filterRaw(context.Background(), options, "", true, nil, badType, nil); err != nil {
		t.Fatalf("empty search must not evaluate filter: %v", err)
	}
	cases := []struct {
		name, message string
		filter, sort  *protocol.Expression
	}{
		{"type error", "expected number", badType, nil},
		{"wrong sorter type", "must return a number", nil, tree(t, expr.Literal("wrong"))},
		{"invalid operator", "invalid operator or arity", &protocol.Expression{Op: "missing"}, nil},
		{"unavailable previous", "unavailable in this scope", &protocol.Expression{Op: "previous"}, nil},
		{"count capability", "requires input-count capability", &protocol.Expression{Op: "graphemes", Args: []protocol.Expression{{Op: "value"}}}, nil},
		{"string budget", "string size limit", tree(t, expr.Literal(strings.Repeat("x", 1000001))), nil},
	}
	large := make([]int, 60000)
	cases = append(cases, struct {
		name, message string
		filter, sort  *protocol.Expression
	}{"evaluation budget", "evaluation limit", tree(t, expr.Map(expr.Literal(large), expr.Item())), nil})
	for _, check := range cases {
		t.Run(check.name, func(t *testing.T) {
			_, err := filterRaw(context.Background(), options, "search", check.sort == nil, nil, check.filter, check.sort)
			if err == nil || !strings.Contains(err.Error(), check.message) {
				t.Fatalf("expected %q, got %v", check.message, err)
			}
		})
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := filterRaw(ctx, options, "", true, nil, nil, nil); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected cancellation, got %v", err)
	}
	if _, err := filterRaw(context.Background(), json.RawMessage("invalid"), "", true, nil, nil, nil); err == nil {
		t.Fatal("invalid option JSON accepted")
	}
}

func TestConcurrentSearchesOwnTheirVM(t *testing.T) {
	options := json.RawMessage(`[{"value":"a"},{"value":"b"}]`)
	var wg sync.WaitGroup
	errs := make(chan error, 12)
	for range 12 {
		wg.Go(func() {
			for i := range 3 {
				search := "a"
				if i%2 != 0 {
					search = "b"
				}
				got, err := filterRaw(context.Background(), options, search, true, nil, nil, nil)
				if err == nil && string(got) != fmt.Sprintf(`[{"value":%q}]`, search) {
					err = fmt.Errorf("unexpected isolated result %s", got)
				}
				if err != nil {
					errs <- err
					return
				}
			}
		})
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Error(err)
	}
}

// The raw search entry remains a test surface for the same bundled module;
// production SSR has a single Prepare entry, not a second option producer.
func filterRaw(ctx context.Context, options json.RawMessage, search string, filter bool, props []string, filterExpr, sortExpr *protocol.Expression) (json.RawMessage, error) {
	if props == nil {
		props = []string{}
	}
	input, err := json.Marshal(struct {
		Options    json.RawMessage      `json:"options"`
		Search     string               `json:"search"`
		Filter     bool                 `json:"filter"`
		Props      []string             `json:"props"`
		FilterExpr *protocol.Expression `json:"filterExpr,omitempty"`
		SortExpr   *protocol.Expression `json:"sortExpr,omitempty"`
	}{options, search, filter, props, filterExpr, sortExpr})
	if err != nil {
		return nil, err
	}
	return run(ctx, "searchSSR", input)
}
