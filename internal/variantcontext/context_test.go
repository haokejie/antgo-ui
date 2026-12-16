package variantcontext

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"testing"
)

func TestPrecedenceAndRawFormClearing(t *testing.T) {
	base := context.Background()
	form := With(base, &protocol.FormVariantContext{Owner: "f", Variant: "filled"})
	for _, tc := range []struct {
		name                   string
		ctx                    context.Context
		explicit, comp, global Variant
		bordered               option.Value[bool]
		want                   Variant
	}{
		{"default", base, "", "", "", option.Value[bool]{}, Outlined},
		{"global", base, "", "", Underlined, option.Value[bool]{}, Underlined},
		{"component", base, "", Borderless, Underlined, option.Value[bool]{}, Borderless},
		{"form-before-component", form, "", Borderless, Underlined, option.Value[bool]{}, Filled},
		{"true-does-not-force-outlined", form, "", Borderless, Underlined, option.Some(true), Filled},
		{"legacy-false-before-form", form, "", Outlined, Underlined, option.Some(false), Borderless},
		{"explicit-before-legacy", form, Underlined, Outlined, Filled, option.Some(false), Underlined},
		{"inner-undefined-clears-outer", With(form, &protocol.FormVariantContext{Owner: "inner"}), "", Borderless, Underlined, option.Value[bool]{}, Borderless},
		{"restore-nil-clears-outer", With(form, nil), "", "", Underlined, option.Value[bool]{}, Underlined},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := Resolve(tc.ctx, tc.explicit, tc.bordered, tc.comp, tc.global); got != tc.want {
				t.Fatalf("got %q, want %q", got, tc.want)
			}
		})
	}
}

func TestFormContextIsAnImmutableDeclaration(t *testing.T) {
	v := &protocol.FormVariantContext{Owner: "f", Variant: "filled"}
	ctx := With(context.Background(), v)
	v.Variant = "underlined"
	copy := Current(ctx)
	copy.Variant = "outlined"
	if got := Current(ctx); got.Variant != "filled" || got.Owner != "f" {
		t.Fatalf("context aliased caller or reader: %+v", got)
	}
	for _, v := range []*protocol.FormVariantContext{{Variant: "filled"}, {Owner: "f", Variant: "bad"}} {
		if Validate(v) == nil {
			t.Fatalf("accepted invalid context %+v", v)
		}
	}
	if Validate(nil) != nil || Validate(&protocol.FormVariantContext{Owner: "f"}) != nil {
		t.Fatal("undefined Form variant must remain a valid declaration")
	}
}
