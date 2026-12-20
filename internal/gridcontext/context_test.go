package gridcontext

import (
	"testing"
)

func TestRowContextIsolatesGutterInputsAndReaders(t *testing.T) {
	wrap := false
	row, err := Row("field", &wrap, []any{map[string]any{"xs": 8, "md": "1rem"}, 4})
	if err != nil {
		t.Fatal(err)
	}
	ctx := With(t.Context(), row)
	*row.Horizontal.Responsive.Values["xs"].Number = 16
	*row.Vertical.Scalar.Number = 20
	first := Current(ctx)
	*first.Wrap = true
	*first.Horizontal.Responsive.Values["md"].Text = "99px"
	delete(first.Horizontal.Responsive.Values, "xs")
	*first.Vertical.Scalar.Number = 42
	next := Current(ctx)
	if *next.Wrap || *next.Horizontal.Responsive.Values["xs"].Number != 8 || *next.Horizontal.Responsive.Values["md"].Text != "1rem" || *next.Vertical.Scalar.Number != 4 {
		t.Fatal("row state was shared across readers")
	}
}
