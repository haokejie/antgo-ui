package button

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"testing"
)

func TestParentDisabledPreparesBothStatesWithoutChangingOrdinaryDisabledButtons(t *testing.T) {
	for _, transient := range []bool{false, true} {
		calls := []bool{}
		props := Props{Disabled: option.Some(true)}
		props.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			disabled := info.Props.(Props).Disabled.Or(false)
			calls = append(calls, disabled)
			name := "enabled"
			if disabled {
				name = "disabled"
			}
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": name}}
		}
		states, selected, err := resolveSemantics(context.Background(), props, props, nil, true, true, nil, nil, &buttonfamily.Frame{Component: "button", TransientDisabled: transient})
		if err != nil {
			t.Fatal(err)
		}
		if selected.ClassNames["root"] != "disabled" {
			t.Fatal("initial disabled presentation changed", selected)
		}
		if transient {
			if len(states) != 2 || len(calls) != 2 || calls[0] || !calls[1] {
				t.Fatal("parent needs both real disabled states", calls, states)
			}
		} else if len(states) != 1 || len(calls) != 1 || !calls[0] {
			t.Fatal("ordinary fixed disabled Button changed", calls, states)
		}
	}
}

func TestResolvedAppearanceUsesPinnedColorVariantPriority(t *testing.T) {
	for _, tc := range []struct {
		name    string
		props   Props
		color   string
		variant Variant
	}{
		{"default", Props{}, "default", Outlined},
		{"type", Props{Type: Primary}, "primary", Solid},
		{"explicit pair wins sugar", Props{Type: Primary, Color: "danger", Variant: Outlined}, "danger", Outlined},
		{"explicit pair wins danger", Props{Color: "primary", Variant: Solid, Danger: true}, "primary", Solid},
		{"type wins incomplete pair", Props{Type: Primary, Color: "danger"}, "primary", Solid},
		{"explicit default type wins lone solid", Props{Type: Default, Variant: Solid}, "default", Outlined},
		{"lone solid", Props{Variant: Solid}, "primary", Solid},
		{"lone color does not create pair", Props{Color: "danger"}, "default", Outlined},
		{"ghost explicit solid", Props{Color: "danger", Variant: Solid, Ghost: true}, "danger", Outlined},
		{"link sugar", Props{Type: Link}, "link", LinkVariant},
		{"danger link", Props{Type: Link, Danger: true}, "danger", LinkVariant},
	} {
		t.Run(tc.name, func(t *testing.T) {
			color, variant := resolveAppearance(tc.props)
			if color != tc.color || variant != tc.variant {
				t.Fatalf("got %s/%s want %s/%s", color, variant, tc.color, tc.variant)
			}
		})
	}
}
